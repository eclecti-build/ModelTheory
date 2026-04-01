#!/usr/bin/env node
/**
 * compute-batch002-stats.mjs
 *
 * Canonical statistical pipeline for the Model Theory manuscript.
 *
 * Outputs:
 *   .batch/analysis/_statistics_batch002.json
 *   docs/arxiv/statistical-tests.md
 *
 * Notes:
 * - Permutation tests use 10,000 seeded shuffles with an add-one correction,
 *   so the minimum reportable Monte Carlo p-value is 1 / 10001 ~= 0.0001.
 * - Background classification is source-aware: the script re-reads exhibit
 *   files, resolves CSS custom properties when possible, and classifies the
 *   last explicit non-transparent color token in the background expression as
 *   dark / mid / light.
 * - The model-condition interaction is tested with a likelihood-ratio test
 *   comparing an additive logistic model to a saturated model.
 */

import {
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT = resolve(__dirname, '..');
const DATASET_PATH = resolve(ROOT, 'dataset/exhibits.json');
const EXHIBITS_DIR = resolve(ROOT, 'public/exhibits');
const JSON_OUTPUT = resolve(ROOT, '.batch/analysis/_statistics_batch002.json');
const MD_OUTPUT = resolve(ROOT, 'docs/arxiv/statistical-tests.md');

const CONDITIONS = ['A', 'B', 'C', 'D', 'E'];
const MODELS = ['Claude', 'GPT', 'Gemini'];
const BATCH001_MODELS = ['Claude', 'GPT', 'Gemini', 'Kimi', 'Grok'];
const TECHS = ['canvas2d', 'webgl', 'svg', 'webAudio', 'threeJs'];
const INTERACTIONS = ['mouse', 'touch', 'keyboard', 'click', 'scroll'];
const TEXT_EXTENSIONS = new Set([
  '.html',
  '.htm',
  '.js',
  '.mjs',
  '.css',
  '.json',
  '.svg',
  '.txt',
  '.md',
  '.ts',
]);
const SEED = 42;
const PERMUTATION_ITERATIONS = 10000;
const PERMUTATION_RESOLUTION = 1 / (PERMUTATION_ITERATIONS + 1);

const allData = JSON.parse(readFileSync(DATASET_PATH, 'utf8'));
const batch001 = allData.filter((record) => record.batchGroup === 'batch-001');
const batch002 = allData.filter((record) => record.batchGroup === 'batch-002');

if (batch002.length !== 750) {
  console.warn(`WARNING: Expected 750 batch-002 records, got ${batch002.length}`);
}

// ---------------------------------------------------------------------------
// Numeric helpers
// ---------------------------------------------------------------------------

function sum(values) {
  return values.reduce((total, value) => total + value, 0);
}

function mean(values) {
  return values.length ? sum(values) / values.length : 0;
}

function sd(values) {
  if (values.length <= 1) return 0;
  const mu = mean(values);
  const ss = sum(values.map((value) => (value - mu) ** 2));
  return Math.sqrt(ss / (values.length - 1));
}

function rate(count, total) {
  return total > 0 ? count / total : 0;
}

function percent(count, total, digits = 1) {
  return `${(rate(count, total) * 100).toFixed(digits)}%`;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function fmt(value, digits = 4) {
  if (typeof value !== 'number' || Number.isNaN(value)) return 'N/A';
  if (Math.abs(value) >= 1000) return value.toFixed(2);
  if (Math.abs(value) >= 1) return value.toFixed(digits);
  if (value === 0) return '0';
  if (Math.abs(value) < 0.001) return value.toExponential(2);
  return value.toFixed(digits);
}

function formatAnalyticP(p) {
  if (typeof p !== 'number' || Number.isNaN(p)) return 'N/A';
  if (p < 0.0001) return '< 0.0001';
  return p.toFixed(4);
}

function pClause(p) {
  const formatted = formatAnalyticP(p);
  if (formatted === 'N/A') return 'p = N/A';
  if (formatted.startsWith('<')) return `p ${formatted}`;
  return `p = ${formatted}`;
}

function formatPermutationP(result) {
  if (!result) return 'N/A';
  if (result.extremeCount === 0) return `<= ${PERMUTATION_RESOLUTION.toFixed(4)}`;
  return result.p.toFixed(4);
}

function permPClause(result) {
  const formatted = formatPermutationP(result);
  if (formatted === 'N/A') return 'p = N/A';
  if (formatted.startsWith('<')) return `p ${formatted}`;
  return `p = ${formatted}`;
}

function normalCDF(x) {
  if (x < -8) return 0;
  if (x > 8) return 1;
  const a1 = 0.254829592;
  const a2 = -0.284496736;
  const a3 = 1.421413741;
  const a4 = -1.453152027;
  const a5 = 1.061405429;
  const p = 0.3275911;
  const sign = x < 0 ? -1 : 1;
  const z = Math.abs(x) / Math.sqrt(2);
  const t = 1 / (1 + p * z);
  const y =
    1 -
    (((((a5 * t + a4) * t + a3) * t + a2) * t + a1) *
      t *
      Math.exp(-z * z));
  return 0.5 * (1 + sign * y);
}

function zToPValue(z) {
  return 2 * (1 - normalCDF(Math.abs(z)));
}

function lnGamma(z) {
  const g = 7;
  const coefficients = [
    0.99999999999980993,
    676.5203681218851,
    -1259.1392167224028,
    771.32342877765313,
    -176.61502916214059,
    12.507343278686905,
    -0.13857109526572012,
    9.9843695780195716e-6,
    1.5056327351493116e-7,
  ];

  if (z < 0.5) {
    return Math.log(Math.PI / Math.sin(Math.PI * z)) - lnGamma(1 - z);
  }

  let x = coefficients[0];
  const zz = z - 1;
  for (let i = 1; i < g + 2; i += 1) {
    x += coefficients[i] / (zz + i);
  }
  const t = zz + g + 0.5;
  return (
    0.5 * Math.log(2 * Math.PI) +
    (zz + 0.5) * Math.log(t) -
    t +
    Math.log(x)
  );
}

function gammaLowerRegularized(a, x) {
  if (x <= 0) return 0;
  if (x > a + 1) return 1 - gammaUpperRegularized(a, x);

  let sumTerm = 1 / a;
  let delta = sumTerm;
  let ap = a;

  for (let n = 1; n <= 1000; n += 1) {
    ap += 1;
    delta *= x / ap;
    sumTerm += delta;
    if (Math.abs(delta) < Math.abs(sumTerm) * 1e-14) break;
  }

  return sumTerm * Math.exp(-x + a * Math.log(x) - lnGamma(a));
}

function gammaUpperRegularized(a, x) {
  if (x <= 0) return 1;
  if (x < a + 1) return 1 - gammaLowerRegularized(a, x);

  const eps = 1e-14;
  const fpMin = 1e-300;

  let b = x + 1 - a;
  let c = 1 / fpMin;
  let d = 1 / b;
  let h = d;

  for (let i = 1; i <= 1000; i += 1) {
    const an = -i * (i - a);
    b += 2;
    d = an * d + b;
    if (Math.abs(d) < fpMin) d = fpMin;
    c = b + an / c;
    if (Math.abs(c) < fpMin) c = fpMin;
    d = 1 / d;
    const delta = d * c;
    h *= delta;
    if (Math.abs(delta - 1) < eps) break;
  }

  return Math.exp(-x + a * Math.log(x) - lnGamma(a)) * h;
}

function chi2pValue(chi2, df) {
  if (chi2 <= 0 || df <= 0) return 1;
  return gammaUpperRegularized(df / 2, chi2 / 2);
}

function betaIncomplete(a, b, x) {
  if (x <= 0) return 0;
  if (x >= 1) return 1;

  const lnBeta = lnGamma(a) + lnGamma(b) - lnGamma(a + b);
  const front = Math.exp(
    a * Math.log(x) + b * Math.log(1 - x) - lnBeta,
  );

  if (x < (a + 1) / (a + b + 2)) {
    return (front * betaCF(a, b, x)) / a;
  }
  return 1 - (front * betaCF(b, a, 1 - x)) / b;
}

function betaCF(a, b, x) {
  const maxIter = 200;
  const eps = 1e-14;
  const fpMin = 1e-300;

  const qab = a + b;
  const qap = a + 1;
  const qam = a - 1;

  let c = 1;
  let d = 1 - (qab * x) / qap;
  if (Math.abs(d) < fpMin) d = fpMin;
  d = 1 / d;
  let h = d;

  for (let m = 1; m <= maxIter; m += 1) {
    const m2 = 2 * m;
    let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < fpMin) d = fpMin;
    c = 1 + aa / c;
    if (Math.abs(c) < fpMin) c = fpMin;
    d = 1 / d;
    h *= d * c;

    aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < fpMin) d = fpMin;
    c = 1 + aa / c;
    if (Math.abs(c) < fpMin) c = fpMin;
    d = 1 / d;
    const delta = d * c;
    h *= delta;
    if (Math.abs(delta - 1) < eps) break;
  }

  return h;
}

function fDistPValue(F, df1, df2) {
  if (F <= 0 || df1 <= 0 || df2 <= 0) return 1;
  const x = df2 / (df2 + df1 * F);
  return betaIncomplete(df2 / 2, df1 / 2, x);
}

// ---------------------------------------------------------------------------
// Statistical primitives
// ---------------------------------------------------------------------------

function chiSquaredTest(table) {
  const nRows = table.length;
  const nCols = table[0].length;
  const rowSums = table.map((row) => sum(row));
  const colSums = Array(nCols).fill(0);
  let total = 0;

  for (let i = 0; i < nRows; i += 1) {
    for (let j = 0; j < nCols; j += 1) {
      colSums[j] += table[i][j];
      total += table[i][j];
    }
  }

  const expected = [];
  let chi2 = 0;
  for (let i = 0; i < nRows; i += 1) {
    expected.push([]);
    for (let j = 0; j < nCols; j += 1) {
      const e = (rowSums[i] * colSums[j]) / total;
      expected[i].push(e);
      if (e > 0) chi2 += ((table[i][j] - e) ** 2) / e;
    }
  }

  const df = (nRows - 1) * (nCols - 1);
  const p = chi2pValue(chi2, df);
  const cramersV = Math.sqrt(
    chi2 / (total * Math.min(nRows - 1, nCols - 1)),
  );

  return { chi2, df, p, cramersV, expected, rowSums, colSums, total };
}

function twoProportionZTest(x1, n1, x2, n2) {
  const p1 = rate(x1, n1);
  const p2 = rate(x2, n2);
  const pooledP = rate(x1 + x2, n1 + n2);
  const se = Math.sqrt(pooledP * (1 - pooledP) * (1 / n1 + 1 / n2));
  const z = se > 0 ? (p1 - p2) / se : 0;
  return { z, p: zToPValue(z), p1, p2, pooledP };
}

function oneWayANOVA(groups) {
  const k = groups.length;
  const ns = groups.map((group) => group.length);
  const N = sum(ns);
  const means = groups.map((group) => mean(group));
  const grandMean = mean(groups.flat());

  let ssBetween = 0;
  let ssWithin = 0;
  for (let i = 0; i < k; i += 1) {
    ssBetween += ns[i] * (means[i] - grandMean) ** 2;
    for (const value of groups[i]) {
      ssWithin += (value - means[i]) ** 2;
    }
  }

  const dfBetween = k - 1;
  const dfWithin = N - k;
  const msBetween = ssBetween / dfBetween;
  const msWithin = ssWithin / dfWithin;
  const F = msWithin > 0 ? msBetween / msWithin : 0;
  const etaSquared = (ssBetween + ssWithin) > 0
    ? ssBetween / (ssBetween + ssWithin)
    : 0;

  return {
    F,
    dfBetween,
    dfWithin,
    p: fDistPValue(F, dfBetween, dfWithin),
    etaSquared,
    grandMean,
    groupMeans: means,
    groupNs: ns,
  };
}

function lnFactorial(n) {
  if (n <= 1) return 0;
  return lnGamma(n + 1);
}

function fisherExact2x2(a, b, c, d) {
  const n = a + b + c + d;
  const r1 = a + b;
  const r2 = c + d;
  const c1 = a + c;

  function logHypergeom(x) {
    return (
      lnFactorial(r1) +
      lnFactorial(r2) +
      lnFactorial(c1) +
      lnFactorial(n - c1) -
      lnFactorial(n) -
      lnFactorial(x) -
      lnFactorial(r1 - x) -
      lnFactorial(c1 - x) -
      lnFactorial(r2 - c1 + x)
    );
  }

  const observedP = Math.exp(logHypergeom(a));
  const minX = Math.max(0, c1 - r2);
  const maxX = Math.min(r1, c1);
  let pTwoTailed = 0;

  for (let x = minX; x <= maxX; x += 1) {
    const px = Math.exp(logHypergeom(x));
    if (px <= observedP + 1e-12) pTwoTailed += px;
  }

  return { pObserved: observedP, pTwoTailed: Math.min(pTwoTailed, 1) };
}

function shannonEntropy(strings) {
  const frequencies = new Map();
  for (const value of strings) {
    frequencies.set(value, (frequencies.get(value) || 0) + 1);
  }

  const n = strings.length;
  let H = 0;
  for (const count of frequencies.values()) {
    const p = count / n;
    if (p > 0) H -= p * Math.log2(p);
  }

  const maxH = Math.log2(n);
  const Hnorm = maxH > 0 ? H / maxH : 0;
  const topTitles = [...frequencies.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 5)
    .map(([title, count]) => ({ title, count }));

  return {
    H,
    Hnorm,
    maxH,
    n,
    uniqueCount: frequencies.size,
    frequencies: Object.fromEntries([...frequencies.entries()].sort((a, b) => a[0].localeCompare(b[0]))),
    topTitles,
  };
}

// ---------------------------------------------------------------------------
// Seeded RNG and permutation tests
// ---------------------------------------------------------------------------

function hashStringToSeed(input) {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function mulberry32(seed) {
  let state = seed >>> 0;
  return function nextRandom() {
    state = (state + 0x6D2B79F5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function permutationEntropyTest(label, titles1, titles2, nPerm = PERMUTATION_ITERATIONS) {
  const entropy1 = shannonEntropy(titles1).Hnorm;
  const entropy2 = shannonEntropy(titles2).Hnorm;
  const observedDiff = Math.abs(entropy1 - entropy2);

  const pooled = [...titles1, ...titles2];
  const n1 = titles1.length;
  const testSeed = hashStringToSeed(`${SEED}:${label}`);
  const random = mulberry32(testSeed);

  let extremeCount = 0;
  for (let perm = 0; perm < nPerm; perm += 1) {
    const shuffled = pooled.slice();
    for (let i = shuffled.length - 1; i > 0; i -= 1) {
      const j = Math.floor(random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }

    const group1 = shuffled.slice(0, n1);
    const group2 = shuffled.slice(n1);
    const diff = Math.abs(
      shannonEntropy(group1).Hnorm - shannonEntropy(group2).Hnorm,
    );
    if (diff >= observedDiff) extremeCount += 1;
  }

  return {
    label,
    entropy1,
    entropy2,
    observedDiff,
    extremeCount,
    nPerm,
    p: (extremeCount + 1) / (nPerm + 1),
    resolution: 1 / (nPerm + 1),
    seed: testSeed,
  };
}

// ---------------------------------------------------------------------------
// Source-aware background classification
// ---------------------------------------------------------------------------

const exhibitContentCache = new Map();
const backgroundClassificationCache = new Map();

function readExhibitText(slug) {
  if (exhibitContentCache.has(slug)) {
    return exhibitContentCache.get(slug);
  }

  const exhibitDir = join(EXHIBITS_DIR, slug);
  let content = '';
  try {
    const files = readdirSync(exhibitDir)
      .filter((name) => {
        const filePath = join(exhibitDir, name);
        return statSync(filePath).isFile() && TEXT_EXTENSIONS.has(extname(name).toLowerCase());
      })
      .sort();
    content = files
      .map((name) => readFileSync(join(exhibitDir, name), 'utf8'))
      .join('\n');
  } catch {
    content = '';
  }

  exhibitContentCache.set(slug, content);
  return content;
}

function lastRegexCapture(content, regex) {
  let match;
  let last = null;
  while ((match = regex.exec(content)) !== null) {
    last = match[1].trim();
  }
  return last;
}

function extractBackgroundExpressionFromSource(content) {
  return (
    lastRegexCapture(
      content,
      /<(?:html|body)[^>]*style\s*=\s*["'][^"']*background(?:-color)?\s*:\s*([^"']+)/gis,
    ) ||
    lastRegexCapture(
      content,
      /(?:html|body)\s*\{[\s\S]*?background(?:-color)?\s*:\s*([^;]+);/gis,
    ) ||
    lastRegexCapture(
      content,
      /document\.(?:body|documentElement)\.style\.background(?:Color)?\s*=\s*[`'"]([\s\S]*?)[`'"]/gis,
    ) ||
    null
  );
}

function extractCssVariables(content) {
  const variables = new Map();
  for (const match of content.matchAll(/--([\w-]+)\s*:\s*([^;}{\n]+)/g)) {
    variables.set(`--${match[1]}`, match[2].trim());
  }
  return variables;
}

function resolveCssVariables(value, variables) {
  let resolved = value;
  for (let depth = 0; depth < 10; depth += 1) {
    const next = resolved.replace(
      /var\((--[\w-]+)(?:,\s*([^)]+))?\)/g,
      (_, variableName, fallback) => variables.get(variableName) || fallback || `var(${variableName})`,
    );
    if (next === resolved) break;
    resolved = next;
  }
  return resolved;
}

function hslToRgb(h, s, l) {
  const ss = s / 100;
  const ll = l / 100;
  const c = (1 - Math.abs(2 * ll - 1)) * ss;
  const hp = (((h % 360) + 360) % 360) / 60;
  const x = c * (1 - Math.abs((hp % 2) - 1));

  let [r1, g1, b1] = [0, 0, 0];
  if (hp < 1) [r1, g1, b1] = [c, x, 0];
  else if (hp < 2) [r1, g1, b1] = [x, c, 0];
  else if (hp < 3) [r1, g1, b1] = [0, c, x];
  else if (hp < 4) [r1, g1, b1] = [0, x, c];
  else if (hp < 5) [r1, g1, b1] = [x, 0, c];
  else [r1, g1, b1] = [c, 0, x];

  const m = ll - c / 2;
  return [r1, g1, b1].map((value) => Math.round((value + m) * 255));
}

function parseColorToken(token) {
  const normalized = token.trim().toLowerCase();
  if (normalized === 'transparent') return null;
  if (normalized === 'black') return [0, 0, 0];
  if (normalized === 'white') return [255, 255, 255];

  let match = normalized.match(/^#([0-9a-f]{3})$/i);
  if (match) {
    return match[1].split('').map((digit) => parseInt(digit + digit, 16));
  }

  match = normalized.match(/^#([0-9a-f]{6})$/i);
  if (match) {
    return [0, 2, 4].map((index) => parseInt(match[1].slice(index, index + 2), 16));
  }

  match = normalized.match(/^rgba?\(([^)]+)\)$/i);
  if (match) {
    const parts = match[1].split(',').map((part) => part.trim());
    if (parts.length >= 3) {
      if (parts.length >= 4) {
        const alpha = parseFloat(parts[3]);
        if (alpha <= 0) return null;
      }
      return parts.slice(0, 3).map((part) => (
        part.endsWith('%')
          ? Math.round(parseFloat(part) * 2.55)
          : parseFloat(part)
      ));
    }
  }

  match = normalized.match(/^hsla?\(([^)]+)\)$/i);
  if (match) {
    const parts = match[1].split(',').map((part) => part.trim().replace(/%$/, ''));
    if (parts.length >= 3) {
      if (parts.length >= 4) {
        const alpha = parseFloat(parts[3]);
        if (alpha <= 0) return null;
      }
      return hslToRgb(
        Number(parts[0]),
        Number(parts[1]),
        Number(parts[2]),
      );
    }
  }

  return null;
}

function luminance(rgb) {
  return 0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2];
}

function extractColorTokens(expression) {
  const indexed = [];
  const patterns = [
    /#(?:[0-9a-f]{3}|[0-9a-f]{6})\b/gi,
    /rgba?\([^)]*\)/gi,
    /hsla?\([^)]*\)/gi,
    /\b(?:black|white|transparent)\b/gi,
  ];
  for (const pattern of patterns) {
    for (const match of expression.matchAll(pattern)) {
      indexed.push({ token: match[0], index: match.index });
    }
  }
  indexed.sort((a, b) => a.index - b.index);
  return indexed.map((entry) => entry.token);
}

function classifyBackground(record) {
  if (backgroundClassificationCache.has(record.slug)) {
    return backgroundClassificationCache.get(record.slug);
  }

  const content = readExhibitText(record.slug);
  const rawExpression =
    extractBackgroundExpressionFromSource(content) ??
    record.analysis?.backgroundColor ??
    null;

  if (!rawExpression) {
    const classification = {
      slug: record.slug,
      class: 'unknown',
      rawExpression: null,
      resolvedExpression: null,
      baseToken: null,
      luminance: null,
      source: 'none',
    };
    backgroundClassificationCache.set(record.slug, classification);
    return classification;
  }

  const variables = extractCssVariables(content);
  const resolvedExpression = resolveCssVariables(String(rawExpression), variables);
  const colorTokens = extractColorTokens(resolvedExpression);
  const parsedTokens = colorTokens
    .map((token) => ({ token, rgb: parseColorToken(token) }))
    .filter((entry) => entry.rgb !== null);

  if (!parsedTokens.length) {
    const classification = {
      slug: record.slug,
      class: 'unknown',
      rawExpression,
      resolvedExpression,
      baseToken: null,
      luminance: null,
      source: rawExpression === record.analysis?.backgroundColor ? 'dataset' : 'source',
    };
    backgroundClassificationCache.set(record.slug, classification);
    return classification;
  }

  const base = parsedTokens[parsedTokens.length - 1];
  const lum = luminance(base.rgb);
  const classification = {
    slug: record.slug,
    class: lum < 50 ? 'dark' : lum > 200 ? 'light' : 'mid',
    rawExpression,
    resolvedExpression,
    baseToken: base.token,
    luminance: lum,
    source: rawExpression === record.analysis?.backgroundColor ? 'dataset' : 'source',
  };

  backgroundClassificationCache.set(record.slug, classification);
  return classification;
}

// ---------------------------------------------------------------------------
// Record helpers
// ---------------------------------------------------------------------------

function getTitle(record) {
  return record.title || '';
}

function getLOC(record) {
  return record.analysis?.linesOfCode || 0;
}

function getTech(record, tech) {
  return record.analysis?.technology?.[tech] === true;
}

function getInteraction(record, interaction) {
  return record.analysis?.interaction?.[interaction] === true;
}

function getBackgroundClass(record) {
  return classifyBackground(record).class;
}

function groupCounts(values) {
  const counts = new Map();
  for (const value of values) {
    counts.set(value, (counts.get(value) || 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])));
}

function makeRateEntry(count, total) {
  return {
    count,
    total,
    rate: percent(count, total),
  };
}

function computeBackgroundSummary(rows) {
  const counts = { dark: 0, light: 0, mid: 0, unknown: 0 };
  for (const record of rows) {
    counts[getBackgroundClass(record)] += 1;
  }

  return {
    ...counts,
    total: rows.length,
    darkRate: percent(counts.dark, rows.length),
    lightRate: percent(counts.light, rows.length),
    midRate: percent(counts.mid, rows.length),
    unknownRate: percent(counts.unknown, rows.length),
  };
}

function computeTechSummary(rows) {
  const out = {};
  for (const tech of TECHS) {
    const count = rows.filter((record) => getTech(record, tech)).length;
    out[tech] = makeRateEntry(count, rows.length);
  }
  return out;
}

function computeInteractionSummary(rows) {
  const out = {};
  for (const interaction of INTERACTIONS) {
    const count = rows.filter((record) => getInteraction(record, interaction)).length;
    out[interaction] = makeRateEntry(count, rows.length);
  }
  return out;
}

function computeLOCSummary(rows) {
  const values = rows.map(getLOC);
  return {
    n: values.length,
    mean: mean(values),
    sd: sd(values),
    min: Math.min(...values),
    max: Math.max(...values),
  };
}

function computeTitleSummary(rows) {
  return shannonEntropy(rows.map(getTitle));
}

// ---------------------------------------------------------------------------
// Batch summaries
// ---------------------------------------------------------------------------

function buildBatch001Summary() {
  const modelCounts = Object.fromEntries(
    BATCH001_MODELS.map((model) => [model, batch001.filter((record) => record.model === model).length]),
  );

  const topBackgroundTokens = groupCounts(
    batch001.map((record) => record.analysis?.backgroundColor ?? 'null'),
  )
    .slice(0, 10)
    .map(([token, count]) => ({ token, count }));

  const grokRows = batch001.filter((record) => record.model === 'Grok');
  const grokTruthTitles = grokRows.filter((record) => /truth/i.test(getTitle(record))).length;

  const claudeOpusRows = batch001.filter(
    (record) => record.model === 'Claude' && record.modelVersion === 'Opus 4.6',
  );
  const claudeOpusTidalMemory = claudeOpusRows.filter((record) => getTitle(record) === 'Tidal Memory').length;

  const perModelTopTitles = Object.fromEntries(
    BATCH001_MODELS.map((model) => {
      const titles = computeTitleSummary(batch001.filter((record) => record.model === model));
      return [model, titles.topTitles];
    }),
  );

  return {
    n: batch001.length,
    modelCounts,
    tech: computeTechSummary(batch001),
    background: {
      classification: computeBackgroundSummary(batch001),
      rawTopTokens: topBackgroundTokens,
    },
    grokTruthTitles: {
      count: grokTruthTitles,
      total: grokRows.length,
      rate: percent(grokTruthTitles, grokRows.length),
    },
    claudeOpusTidalMemory: {
      count: claudeOpusTidalMemory,
      total: claudeOpusRows.length,
      rate: percent(claudeOpusTidalMemory, claudeOpusRows.length),
    },
    topTitlesByModel: perModelTopTitles,
  };
}

function buildBatch002ConditionSummary() {
  return Object.fromEntries(
    CONDITIONS.map((condition) => {
      const rows = batch002.filter((record) => record.condition === condition);
      return [condition, {
        n: rows.length,
        tech: computeTechSummary(rows),
        background: computeBackgroundSummary(rows),
        loc: computeLOCSummary(rows),
      }];
    }),
  );
}

function buildBatch002ModelSummary() {
  return Object.fromEntries(
    MODELS.map((model) => {
      const rows = batch002.filter((record) => record.model === model);
      return [model, {
        n: rows.length,
        tech: computeTechSummary(rows),
        interaction: computeInteractionSummary(rows),
        background: computeBackgroundSummary(rows),
        loc: computeLOCSummary(rows),
        titles: computeTitleSummary(rows),
      }];
    }),
  );
}

function buildBatch002TitleEntropyByModelCondition() {
  const nested = {};
  for (const condition of CONDITIONS) {
    nested[condition] = {};
    for (const model of MODELS) {
      nested[condition][model] = computeTitleSummary(
        batch002.filter(
          (record) => record.condition === condition && record.model === model,
        ),
      );
    }
  }
  return nested;
}

// ---------------------------------------------------------------------------
// Hypothesis tests
// ---------------------------------------------------------------------------

function testConditionXCanvas2D() {
  const table = CONDITIONS.map((condition) => {
    const rows = batch002.filter((record) => record.condition === condition);
    const canvas = rows.filter((record) => getTech(record, 'canvas2d')).length;
    return [canvas, rows.length - canvas];
  });

  const result = chiSquaredTest(table);
  const labeledTable = Object.fromEntries(
    CONDITIONS.map((condition, index) => {
      const canvas = table[index][0];
      const other = table[index][1];
      const total = canvas + other;
      return [condition, {
        canvas2d: canvas,
        other,
        total,
        rate: percent(canvas, total),
      }];
    }),
  );

  return {
    chi2: result.chi2,
    df: result.df,
    p: result.p,
    cramersV: result.cramersV,
    table: labeledTable,
  };
}

function testModelXCanvas2D() {
  const table = MODELS.map((model) => {
    const rows = batch002.filter((record) => record.model === model);
    const canvas = rows.filter((record) => getTech(record, 'canvas2d')).length;
    return [canvas, rows.length - canvas];
  });

  const result = chiSquaredTest(table);
  const labeledTable = Object.fromEntries(
    MODELS.map((model, index) => {
      const canvas = table[index][0];
      const other = table[index][1];
      const total = canvas + other;
      return [model, {
        canvas2d: canvas,
        other,
        total,
        rate: percent(canvas, total),
      }];
    }),
  );

  return {
    chi2: result.chi2,
    df: result.df,
    p: result.p,
    cramersV: result.cramersV,
    table: labeledTable,
  };
}

function testPerTechModelAssociation() {
  const perTech = TECHS.map((tech) => {
    const table = MODELS.map((model) => {
      const rows = batch002.filter((record) => record.model === model);
      const uses = rows.filter((record) => getTech(record, tech)).length;
      return [uses, rows.length - uses];
    });

    const result = chiSquaredTest(table);
    const modelRates = Object.fromEntries(
      MODELS.map((model, index) => [
        model,
        makeRateEntry(table[index][0], table[index][0] + table[index][1]),
      ]),
    );

    return {
      tech,
      chi2: result.chi2,
      df: result.df,
      pRaw: result.p,
      cramersV: result.cramersV,
      modelRates,
    };
  });

  const sorted = perTech
    .map((result, index) => ({ index, pRaw: result.pRaw }))
    .sort((a, b) => a.pRaw - b.pRaw);

  const adjusted = new Array(perTech.length);
  let runningMax = 0;
  for (let rank = 0; rank < sorted.length; rank += 1) {
    const holm = Math.min(sorted[rank].pRaw * (sorted.length - rank), 1);
    runningMax = Math.max(runningMax, holm);
    adjusted[sorted[rank].index] = runningMax;
  }

  let stopped = false;
  for (let rank = 0; rank < sorted.length; rank += 1) {
    const index = sorted[rank].index;
    const threshold = 0.05 / (sorted.length - rank);
    perTech[index].pHolm = adjusted[index];
    perTech[index].holmAlpha = threshold;
    if (stopped || perTech[index].pRaw >= threshold) {
      perTech[index].significant = false;
      stopped = true;
    } else {
      perTech[index].significant = true;
    }
  }

  return { nTests: perTech.length, perTech };
}

function testPairwiseConditionCanvas2D() {
  const conditionCounts = Object.fromEntries(
    CONDITIONS.map((condition) => {
      const rows = batch002.filter((record) => record.condition === condition);
      return [condition, {
        n: rows.length,
        yes: rows.filter((record) => getTech(record, 'canvas2d')).length,
      }];
    }),
  );

  const comparisons = [];
  const alpha = 0.05 / 10;
  for (let i = 0; i < CONDITIONS.length; i += 1) {
    for (let j = i + 1; j < CONDITIONS.length; j += 1) {
      const condition1 = CONDITIONS[i];
      const condition2 = CONDITIONS[j];
      const result = twoProportionZTest(
        conditionCounts[condition1].yes,
        conditionCounts[condition1].n,
        conditionCounts[condition2].yes,
        conditionCounts[condition2].n,
      );
      comparisons.push({
        pair: `${condition1}_vs_${condition2}`,
        z: result.z,
        p: result.p,
        p1: result.p1,
        p2: result.p2,
        significant: result.p < alpha,
      });
    }
  }

  return { bonferroniAlpha: alpha, nComparisons: comparisons.length, pairs: comparisons };
}

function testPairwiseModelCanvas2D() {
  const modelCounts = Object.fromEntries(
    MODELS.map((model) => {
      const rows = batch002.filter((record) => record.model === model);
      return [model, {
        n: rows.length,
        yes: rows.filter((record) => getTech(record, 'canvas2d')).length,
      }];
    }),
  );

  const comparisons = [];
  const alpha = 0.05 / 3;
  for (let i = 0; i < MODELS.length; i += 1) {
    for (let j = i + 1; j < MODELS.length; j += 1) {
      const model1 = MODELS[i];
      const model2 = MODELS[j];
      const result = twoProportionZTest(
        modelCounts[model1].yes,
        modelCounts[model1].n,
        modelCounts[model2].yes,
        modelCounts[model2].n,
      );
      comparisons.push({
        pair: `${model1}_vs_${model2}`,
        z: result.z,
        p: result.p,
        p1: result.p1,
        p2: result.p2,
        significant: result.p < alpha,
      });
    }
  }

  return { bonferroniAlpha: alpha, nComparisons: comparisons.length, pairs: comparisons };
}

function testBackgroundByCondition() {
  const backgroundClasses = ['dark', 'light', 'mid', 'unknown'];
  const table = CONDITIONS.map((condition) => {
    const rows = batch002.filter((record) => record.condition === condition);
    const summary = computeBackgroundSummary(rows);
    return backgroundClasses.map((klass) => summary[klass]);
  });

  const omnibus = chiSquaredTest(table);
  const conditionBreakdown = Object.fromEntries(
    CONDITIONS.map((condition) => [
      condition,
      computeBackgroundSummary(batch002.filter((record) => record.condition === condition)),
    ]),
  );

  const darkPairs = [];
  const alpha = 0.05 / 10;
  for (let i = 0; i < CONDITIONS.length; i += 1) {
    for (let j = i + 1; j < CONDITIONS.length; j += 1) {
      const condition1 = CONDITIONS[i];
      const condition2 = CONDITIONS[j];
      const result = twoProportionZTest(
        conditionBreakdown[condition1].dark,
        conditionBreakdown[condition1].total,
        conditionBreakdown[condition2].dark,
        conditionBreakdown[condition2].total,
      );
      darkPairs.push({
        pair: `${condition1}_vs_${condition2}`,
        z: result.z,
        p: result.p,
        p1: result.p1,
        p2: result.p2,
        significant: result.p < alpha,
      });
    }
  }

  return {
    omnibus: {
      chi2: omnibus.chi2,
      df: omnibus.df,
      p: omnibus.p,
      cramersV: omnibus.cramersV,
      classes: backgroundClasses,
    },
    byCondition: conditionBreakdown,
    darkPairwise: {
      bonferroniAlpha: alpha,
      nComparisons: darkPairs.length,
      pairs: darkPairs,
    },
  };
}

function testANOVALOCByCondition() {
  const groups = CONDITIONS.map((condition) => batch002
    .filter((record) => record.condition === condition)
    .map(getLOC));
  const result = oneWayANOVA(groups);

  return {
    F: result.F,
    dfBetween: result.dfBetween,
    dfWithin: result.dfWithin,
    p: result.p,
    etaSquared: result.etaSquared,
    grandMean: result.grandMean,
    groups: Object.fromEntries(
      CONDITIONS.map((condition, index) => [
        condition,
        {
          n: groups[index].length,
          mean: mean(groups[index]),
          sd: sd(groups[index]),
        },
      ]),
    ),
  };
}

function testANOVALOCByModel() {
  const groups = MODELS.map((model) => batch002
    .filter((record) => record.model === model)
    .map(getLOC));
  const result = oneWayANOVA(groups);

  return {
    F: result.F,
    dfBetween: result.dfBetween,
    dfWithin: result.dfWithin,
    p: result.p,
    etaSquared: result.etaSquared,
    grandMean: result.grandMean,
    groups: Object.fromEntries(
      MODELS.map((model, index) => [
        model,
        {
          n: groups[index].length,
          mean: mean(groups[index]),
          sd: sd(groups[index]),
        },
      ]),
    ),
  };
}

function testTitleEntropyByModel() {
  return Object.fromEntries(
    MODELS.map((model) => [
      model,
      computeTitleSummary(batch002.filter((record) => record.model === model)),
    ]),
  );
}

function testPairwiseEntropyOverall() {
  return [
    {
      pair: 'Claude_vs_GPT',
      ...permutationEntropyTest(
        'overall:Claude_vs_GPT',
        batch002.filter((record) => record.model === 'Claude').map(getTitle),
        batch002.filter((record) => record.model === 'GPT').map(getTitle),
      ),
    },
    {
      pair: 'Claude_vs_Gemini',
      ...permutationEntropyTest(
        'overall:Claude_vs_Gemini',
        batch002.filter((record) => record.model === 'Claude').map(getTitle),
        batch002.filter((record) => record.model === 'Gemini').map(getTitle),
      ),
    },
    {
      pair: 'GPT_vs_Gemini',
      ...permutationEntropyTest(
        'overall:GPT_vs_Gemini',
        batch002.filter((record) => record.model === 'GPT').map(getTitle),
        batch002.filter((record) => record.model === 'Gemini').map(getTitle),
      ),
    },
  ].map((result) => ({
    pair: result.pair,
    entropy1: result.entropy1,
    entropy2: result.entropy2,
    observedDiff: result.observedDiff,
    p: result.p,
    extremeCount: result.extremeCount,
    nPerm: result.nPerm,
    resolution: result.resolution,
    seed: result.seed,
  }));
}

function testClaudeEntropyByCondition() {
  const claudeByCondition = Object.fromEntries(
    CONDITIONS.map((condition) => [
      condition,
      computeTitleSummary(
        batch002.filter(
          (record) => record.model === 'Claude' && record.condition === condition,
        ),
      ),
    ]),
  );

  const DvsA = permutationEntropyTest(
    'claude:D_vs_A',
    batch002.filter((record) => record.model === 'Claude' && record.condition === 'D').map(getTitle),
    batch002.filter((record) => record.model === 'Claude' && record.condition === 'A').map(getTitle),
  );
  const EvsA = permutationEntropyTest(
    'claude:E_vs_A',
    batch002.filter((record) => record.model === 'Claude' && record.condition === 'E').map(getTitle),
    batch002.filter((record) => record.model === 'Claude' && record.condition === 'A').map(getTitle),
  );

  return {
    conditions: claudeByCondition,
    permutationTests: {
      D_vs_A: {
        entropy_D: DvsA.entropy1,
        entropy_A: DvsA.entropy2,
        observedDiff: DvsA.observedDiff,
        p: DvsA.p,
        extremeCount: DvsA.extremeCount,
        nPerm: DvsA.nPerm,
        resolution: DvsA.resolution,
        seed: DvsA.seed,
      },
      E_vs_A: {
        entropy_E: EvsA.entropy1,
        entropy_A: EvsA.entropy2,
        observedDiff: EvsA.observedDiff,
        p: EvsA.p,
        extremeCount: EvsA.extremeCount,
        nPerm: EvsA.nPerm,
        resolution: EvsA.resolution,
        seed: EvsA.seed,
      },
    },
  };
}

function testTidalMemoryByCondition() {
  const claudeRows = batch002.filter((record) => record.model === 'Claude');
  const table = CONDITIONS.map((condition) => {
    const rows = claudeRows.filter((record) => record.condition === condition);
    const tidalMemory = rows.filter((record) => getTitle(record) === 'Tidal Memory').length;
    return [tidalMemory, rows.length - tidalMemory];
  });
  const result = chiSquaredTest(table);

  const labeledTable = Object.fromEntries(
    CONDITIONS.map((condition, index) => {
      const count = table[index][0];
      const other = table[index][1];
      const total = count + other;
      return [condition, {
        tidalMemory: count,
        other,
        total,
        rate: percent(count, total),
      }];
    }),
  );

  const conditionA = labeledTable.A;
  const conditionD = labeledTable.D;
  const conditionE = labeledTable.E;

  return {
    chiSquared: {
      chi2: result.chi2,
      df: result.df,
      p: result.p,
      cramersV: result.cramersV,
    },
    table: labeledTable,
    fisherExact: {
      D_vs_A: {
        p: fisherExact2x2(
          conditionD.tidalMemory,
          conditionD.other,
          conditionA.tidalMemory,
          conditionA.other,
        ).pTwoTailed,
      },
      E_vs_A: {
        p: fisherExact2x2(
          conditionE.tidalMemory,
          conditionE.other,
          conditionA.tidalMemory,
          conditionA.other,
        ).pTwoTailed,
      },
      E_vs_D: {
        p: fisherExact2x2(
          conditionE.tidalMemory,
          conditionE.other,
          conditionD.tidalMemory,
          conditionD.other,
        ).pTwoTailed,
      },
    },
  };
}

function solveLinearSystem(matrix, vector) {
  const n = matrix.length;
  const augmented = matrix.map((row, index) => [...row, vector[index]]);

  for (let column = 0; column < n; column += 1) {
    let pivot = column;
    for (let row = column + 1; row < n; row += 1) {
      if (Math.abs(augmented[row][column]) > Math.abs(augmented[pivot][column])) {
        pivot = row;
      }
    }

    if (Math.abs(augmented[pivot][column]) < 1e-12) {
      throw new Error('Singular matrix in logistic regression fit');
    }

    if (pivot !== column) {
      [augmented[pivot], augmented[column]] = [augmented[column], augmented[pivot]];
    }

    const pivotValue = augmented[column][column];
    for (let j = column; j <= n; j += 1) {
      augmented[column][j] /= pivotValue;
    }

    for (let row = 0; row < n; row += 1) {
      if (row === column) continue;
      const factor = augmented[row][column];
      if (factor === 0) continue;
      for (let j = column; j <= n; j += 1) {
        augmented[row][j] -= factor * augmented[column][j];
      }
    }
  }

  return augmented.map((row) => row[n]);
}

function sigmoid(x) {
  if (x >= 0) {
    const z = Math.exp(-x);
    return 1 / (1 + z);
  }
  const z = Math.exp(x);
  return z / (1 + z);
}

function fitGroupedBinomialLogistic(cells, designMatrix) {
  const nObs = cells.length;
  const nParams = designMatrix[0].length;
  let beta = Array(nParams).fill(0);
  let previousLogLik = -Infinity;

  for (let iteration = 0; iteration < 100; iteration += 1) {
    const eta = designMatrix.map((row) => sum(row.map((value, index) => value * beta[index])));
    const mu = eta.map((value) => clamp(sigmoid(value), 1e-9, 1 - 1e-9));
    const xtwx = Array.from({ length: nParams }, () => Array(nParams).fill(0));
    const xtwz = Array(nParams).fill(0);

    for (let i = 0; i < nObs; i += 1) {
      const trials = cells[i].trials;
      const proportion = cells[i].successes / trials;
      const weight = trials * mu[i] * (1 - mu[i]);
      const z = eta[i] + (proportion - mu[i]) / (mu[i] * (1 - mu[i]));

      for (let a = 0; a < nParams; a += 1) {
        xtwz[a] += designMatrix[i][a] * weight * z;
        for (let b = 0; b < nParams; b += 1) {
          xtwx[a][b] += designMatrix[i][a] * weight * designMatrix[i][b];
        }
      }
    }

    beta = solveLinearSystem(xtwx, xtwz);

    const logLik = cells.reduce((acc, cell, index) => {
      const etaValue = sum(designMatrix[index].map((value, column) => value * beta[column]));
      const p = clamp(sigmoid(etaValue), 1e-12, 1 - 1e-12);
      return acc + cell.successes * Math.log(p) + (cell.trials - cell.successes) * Math.log(1 - p);
    }, 0);

    if (Math.abs(logLik - previousLogLik) < 1e-12) {
      previousLogLik = logLik;
      break;
    }
    previousLogLik = logLik;
  }

  return { beta, logLik: previousLogLik };
}

function testModelConditionInteraction() {
  const cells = [];
  const rateTable = {};

  for (const model of MODELS) {
    rateTable[model] = {};
    for (const condition of CONDITIONS) {
      const rows = batch002.filter(
        (record) => record.model === model && record.condition === condition,
      );
      const successes = rows.filter((record) => getTech(record, 'canvas2d')).length;
      cells.push({ model, condition, successes, trials: rows.length });
      rateTable[model][condition] = {
        canvas2d: successes,
        total: rows.length,
        rate: percent(successes, rows.length),
      };
    }
  }

  const additiveDesign = cells.map((cell) => [
    1,
    cell.model === 'GPT' ? 1 : 0,
    cell.model === 'Gemini' ? 1 : 0,
    cell.condition === 'B' ? 1 : 0,
    cell.condition === 'C' ? 1 : 0,
    cell.condition === 'D' ? 1 : 0,
    cell.condition === 'E' ? 1 : 0,
  ]);

  const additiveFit = fitGroupedBinomialLogistic(cells, additiveDesign);
  const saturatedLogLik = cells.reduce((acc, cell) => {
    if (cell.successes === 0 || cell.successes === cell.trials) {
      return acc;
    }
    const observed = cell.successes / cell.trials;
    return (
      acc +
      cell.successes * Math.log(observed) +
      (cell.trials - cell.successes) * Math.log(1 - observed)
    );
  }, 0);

  const lrChi2 = 2 * (saturatedLogLik - additiveFit.logLik);
  const df = cells.length - additiveDesign[0].length;

  return {
    method: 'Likelihood-ratio test: additive logistic model vs saturated model',
    chi2: lrChi2,
    df,
    p: chi2pValue(lrChi2, df),
    rateTable,
    additiveModel: {
      logLik: additiveFit.logLik,
      nParameters: additiveDesign[0].length,
    },
    saturatedModel: {
      logLik: saturatedLogLik,
      nCells: cells.length,
    },
  };
}

// ---------------------------------------------------------------------------
// Run analysis
// ---------------------------------------------------------------------------

console.log('Computing canonical Model Theory statistics...');
console.log(`Loaded ${allData.length} total records; batch-001=${batch001.length}, batch-002=${batch002.length}`);

const batch001Summary = buildBatch001Summary();
const batch002ByCondition = buildBatch002ConditionSummary();
const batch002ByModel = buildBatch002ModelSummary();
const titleEntropyByModelCondition = buildBatch002TitleEntropyByModelCondition();

const testResults = {};
testResults.condition_x_canvas2d = testConditionXCanvas2D();
testResults.model_x_canvas2d = testModelXCanvas2D();
testResults.model_x_technology = testPerTechModelAssociation();
testResults.pairwise_condition_canvas2d = testPairwiseConditionCanvas2D();
testResults.pairwise_model_canvas2d = testPairwiseModelCanvas2D();
testResults.background_by_condition = testBackgroundByCondition();
testResults.anova_loc_by_condition = testANOVALOCByCondition();
testResults.anova_loc_by_model = testANOVALOCByModel();
testResults.title_entropy_by_model = testTitleEntropyByModel();
testResults.pairwise_entropy_permutation = testPairwiseEntropyOverall();
testResults.claude_entropy_by_condition = testClaudeEntropyByCondition();
testResults.tidal_memory_by_condition = testTidalMemoryByCondition();
testResults.model_condition_interaction = testModelConditionInteraction();

const jsonOutput = {
  generated: new Date().toISOString(),
  scope: 'canonical-model-theory-stats',
  prngSeed: SEED,
  permutationIterations: PERMUTATION_ITERATIONS,
  permutationResolution: PERMUTATION_RESOLUTION,
  dataset: {
    totalRecords: allData.length,
    batch001: batch001Summary,
    batch002: {
      n: batch002.length,
      byCondition: batch002ByCondition,
      byModel: batch002ByModel,
      titleEntropyByModelCondition,
    },
  },
  tests: testResults,
  methods: {
    backgroundClassification: {
      darkThresholdLuminance: 50,
      lightThresholdLuminance: 200,
      rule: 'Resolve CSS variables from exhibit source when possible, then classify the last explicit non-transparent color token in the background expression as dark / mid / light.',
    },
    interactionTest: testResults.model_condition_interaction.method,
    permutationTests: {
      iterations: PERMUTATION_ITERATIONS,
      addOneCorrection: true,
      independentSeedPerTest: true,
      minimumReportablePValue: PERMUTATION_RESOLUTION,
    },
  },
};

mkdirSync(resolve(ROOT, '.batch/analysis'), { recursive: true });
writeFileSync(JSON_OUTPUT, JSON.stringify(jsonOutput, null, 2));
console.log(`Wrote ${JSON_OUTPUT}`);

// ---------------------------------------------------------------------------
// Markdown report
// ---------------------------------------------------------------------------

function markdownTableRow(values) {
  return `| ${values.join(' | ')} |`;
}

function pushLine(lines, value = '') {
  lines.push(value);
}

const md = [];

pushLine(md, '# Statistical Tests: Model Theory Canonical Analysis');
pushLine(md);
pushLine(md, `Generated: ${jsonOutput.generated}`);
pushLine(md, `Dataset records: ${allData.length} total; batch-001=${batch001.length}, batch-002=${batch002.length}`);
pushLine(md, `PRNG seed: ${SEED}`);
pushLine(md, `Permutation tests: ${PERMUTATION_ITERATIONS.toLocaleString()} shuffles with add-one correction (minimum reportable Monte Carlo p-value ${PERMUTATION_RESOLUTION.toFixed(4)})`);
pushLine(md);
pushLine(md, '---');
pushLine(md);
pushLine(md, '## Methods Notes');
pushLine(md);
pushLine(md, '- **Background classification:** derived from exhibit source, not from a naive binary parse of `analysis.backgroundColor`. CSS variables are resolved when possible. The last explicit non-transparent color token in the background expression is used as the base layer for dark / mid / light classification.');
pushLine(md, '- **Interaction test:** Canvas 2D model-by-condition interaction is tested with a **likelihood-ratio test** comparing an additive logistic model against the saturated cell-means model. Three of 15 cells have boundary proportions (0% or 100%), which can degrade the chi-squared approximation. Because the test is non-significant, any inflation of the LR statistic from boundary cells would only strengthen the null conclusion.');
pushLine(md, '- **Permutation tests:** each test uses an independent deterministic seed derived from the base seed, so results do not change when test order changes. Monte Carlo p-values from 10,000 permutations have finite resolution; values reported as <= 0.0001 correspond to zero extreme permutations (true p somewhere below 1/10001). Non-zero counts (e.g., 4/10000) yield p estimates with Monte Carlo SE on the order of sqrt(p(1-p)/N), so p = 0.0005 has SE ~0.0002.');
pushLine(md, '- **Standard deviations:** all reported SDs use Bessel-corrected (sample) standard deviation, dividing by n-1.');
pushLine(md);
pushLine(md, '## Claim-Traceable Summary');
pushLine(md);
pushLine(md, '### Batch 001 Descriptives');
pushLine(md);
pushLine(md, `- **Canvas 2D usage:** ${batch001Summary.tech.canvas2d.rate} (${batch001Summary.tech.canvas2d.count}/${batch001Summary.tech.canvas2d.total})`);
pushLine(md, `- **Web Audio usage:** ${batch001Summary.tech.webAudio.rate} (${batch001Summary.tech.webAudio.count}/${batch001Summary.tech.webAudio.total})`);
pushLine(md, `- **WebGL usage:** ${batch001Summary.tech.webgl.count}/${batch001Summary.tech.webgl.total} (${batch001Summary.tech.webgl.rate})`);
pushLine(md, `- **SVG usage:** ${batch001Summary.tech.svg.count}/${batch001Summary.tech.svg.total} (${batch001Summary.tech.svg.rate})`);
pushLine(md, `- **Three.js usage:** ${batch001Summary.tech.threeJs.count}/${batch001Summary.tech.threeJs.total} (${batch001Summary.tech.threeJs.rate})`);
pushLine(md, `- **Resolved dark backgrounds:** ${batch001Summary.background.classification.darkRate} (${batch001Summary.background.classification.dark}/${batch001Summary.background.classification.total})`);
pushLine(md, `- **Grok titles containing "truth":** ${batch001Summary.grokTruthTitles.rate} (${batch001Summary.grokTruthTitles.count}/${batch001Summary.grokTruthTitles.total})`);
pushLine(md, `- **Claude Opus 4.6 "Tidal Memory" in Batch 001:** ${batch001Summary.claudeOpusTidalMemory.rate} (${batch001Summary.claudeOpusTidalMemory.count}/${batch001Summary.claudeOpusTidalMemory.total})`);
pushLine(md);
pushLine(md, '### Batch 002 Inferential Results');
pushLine(md);
pushLine(md, `- **Canvas 2D differs by condition:** chi2(${testResults.condition_x_canvas2d.df}) = ${fmt(testResults.condition_x_canvas2d.chi2, 2)}, ${pClause(testResults.condition_x_canvas2d.p)}, V = ${fmt(testResults.condition_x_canvas2d.cramersV, 3)}`);
pushLine(md, `- **Canvas 2D differs by model:** chi2(${testResults.model_x_canvas2d.df}) = ${fmt(testResults.model_x_canvas2d.chi2, 2)}, ${pClause(testResults.model_x_canvas2d.p)}, V = ${fmt(testResults.model_x_canvas2d.cramersV, 3)}`);
pushLine(md, `- **Background class differs by condition:** chi2(${testResults.background_by_condition.omnibus.df}) = ${fmt(testResults.background_by_condition.omnibus.chi2, 2)}, ${pClause(testResults.background_by_condition.omnibus.p)}, V = ${fmt(testResults.background_by_condition.omnibus.cramersV, 3)}`);
pushLine(md, `- **LOC differs by condition:** F(${testResults.anova_loc_by_condition.dfBetween},${testResults.anova_loc_by_condition.dfWithin}) = ${fmt(testResults.anova_loc_by_condition.F, 2)}, ${pClause(testResults.anova_loc_by_condition.p)}, eta2 = ${fmt(testResults.anova_loc_by_condition.etaSquared, 4)}`);
pushLine(md, `- **LOC differs by model:** F(${testResults.anova_loc_by_model.dfBetween},${testResults.anova_loc_by_model.dfWithin}) = ${fmt(testResults.anova_loc_by_model.F, 2)}, ${pClause(testResults.anova_loc_by_model.p)}, eta2 = ${fmt(testResults.anova_loc_by_model.etaSquared, 4)}`);
pushLine(md, `- **Canvas 2D interaction (model x condition):** LR chi2(${testResults.model_condition_interaction.df}) = ${fmt(testResults.model_condition_interaction.chi2, 2)}, ${pClause(testResults.model_condition_interaction.p)}`);
pushLine(md);
pushLine(md, '### Batch 002 Title Entropy');
pushLine(md);
pushLine(md, `- **Claude:** Hnorm=${fmt(testResults.title_entropy_by_model.Claude.Hnorm, 3)}, ${testResults.title_entropy_by_model.Claude.uniqueCount} unique titles from ${testResults.title_entropy_by_model.Claude.n}`);
pushLine(md, `- **GPT:** Hnorm=${fmt(testResults.title_entropy_by_model.GPT.Hnorm, 3)}, ${testResults.title_entropy_by_model.GPT.uniqueCount} unique titles from ${testResults.title_entropy_by_model.GPT.n}`);
pushLine(md, `- **Gemini:** Hnorm=${fmt(testResults.title_entropy_by_model.Gemini.Hnorm, 3)}, ${testResults.title_entropy_by_model.Gemini.uniqueCount} unique titles from ${testResults.title_entropy_by_model.Gemini.n}`);
for (const result of testResults.pairwise_entropy_permutation) {
  pushLine(md, `- **${result.pair.replaceAll('_', ' ')}:** diff = ${fmt(result.observedDiff, 4)}, permutation ${permPClause(result)}`);
}
pushLine(md, `- **Claude D vs A:** permutation ${permPClause(testResults.claude_entropy_by_condition.permutationTests.D_vs_A)}`);
pushLine(md, `- **Claude E vs A:** permutation ${permPClause(testResults.claude_entropy_by_condition.permutationTests.E_vs_A)}`);
pushLine(md);
pushLine(md, '---');
pushLine(md);
pushLine(md, '## 1. Batch 001 Baseline Descriptives');
pushLine(md);
pushLine(md, markdownTableRow(['Metric', 'Value']));
pushLine(md, markdownTableRow(['---', '---']));
pushLine(md, markdownTableRow(['Canvas 2D', `${batch001Summary.tech.canvas2d.count}/${batch001Summary.tech.canvas2d.total} (${batch001Summary.tech.canvas2d.rate})`]));
pushLine(md, markdownTableRow(['Web Audio', `${batch001Summary.tech.webAudio.count}/${batch001Summary.tech.webAudio.total} (${batch001Summary.tech.webAudio.rate})`]));
pushLine(md, markdownTableRow(['WebGL', `${batch001Summary.tech.webgl.count}/${batch001Summary.tech.webgl.total} (${batch001Summary.tech.webgl.rate})`]));
pushLine(md, markdownTableRow(['SVG', `${batch001Summary.tech.svg.count}/${batch001Summary.tech.svg.total} (${batch001Summary.tech.svg.rate})`]));
pushLine(md, markdownTableRow(['Three.js', `${batch001Summary.tech.threeJs.count}/${batch001Summary.tech.threeJs.total} (${batch001Summary.tech.threeJs.rate})`]));
pushLine(md, markdownTableRow(['Dark background', `${batch001Summary.background.classification.dark}/${batch001Summary.background.classification.total} (${batch001Summary.background.classification.darkRate})`]));
pushLine(md, markdownTableRow(['Light background', `${batch001Summary.background.classification.light}/${batch001Summary.background.classification.total} (${batch001Summary.background.classification.lightRate})`]));
pushLine(md, markdownTableRow(['Mid background', `${batch001Summary.background.classification.mid}/${batch001Summary.background.classification.total} (${batch001Summary.background.classification.midRate})`]));
pushLine(md, markdownTableRow(['Unknown background', `${batch001Summary.background.classification.unknown}/${batch001Summary.background.classification.total} (${batch001Summary.background.classification.unknownRate})`]));
pushLine(md, markdownTableRow(['Grok titles with "truth"', `${batch001Summary.grokTruthTitles.count}/${batch001Summary.grokTruthTitles.total} (${batch001Summary.grokTruthTitles.rate})`]));
pushLine(md, markdownTableRow(['Claude Opus 4.6 "Tidal Memory"', `${batch001Summary.claudeOpusTidalMemory.count}/${batch001Summary.claudeOpusTidalMemory.total} (${batch001Summary.claudeOpusTidalMemory.rate})`]));
pushLine(md);
pushLine(md, '### Top Raw Background Tokens (Batch 001)');
pushLine(md);
pushLine(md, markdownTableRow(['Token', 'Count']));
pushLine(md, markdownTableRow(['---', '---']));
for (const entry of batch001Summary.background.rawTopTokens) {
  pushLine(md, markdownTableRow([String(entry.token), String(entry.count)]));
}
pushLine(md);
pushLine(md, '## 2. Batch 002 Descriptive Profiles by Condition');
pushLine(md);
pushLine(md, markdownTableRow(['Condition', 'Canvas 2D', 'SVG', 'WebGL', 'Web Audio', 'Three.js', 'Dark', 'Light', 'Mid', 'Unknown', 'Avg LOC']));
pushLine(md, markdownTableRow(['---', '---', '---', '---', '---', '---', '---', '---', '---', '---', '---']));
for (const condition of CONDITIONS) {
  const profile = batch002ByCondition[condition];
  pushLine(md, markdownTableRow([
    condition,
    profile.tech.canvas2d.rate,
    profile.tech.svg.rate,
    profile.tech.webgl.rate,
    profile.tech.webAudio.rate,
    profile.tech.threeJs.rate,
    profile.background.darkRate,
    profile.background.lightRate,
    profile.background.midRate,
    profile.background.unknownRate,
    fmt(profile.loc.mean, 1),
  ]));
}
pushLine(md);
pushLine(md, '## 3. Batch 002 Descriptive Profiles by Model');
pushLine(md);
pushLine(md, markdownTableRow(['Model', 'Canvas 2D', 'Web Audio', 'Three.js', 'Dark', 'Mouse', 'Touch', 'Keyboard', 'Avg LOC']));
pushLine(md, markdownTableRow(['---', '---', '---', '---', '---', '---', '---', '---', '---']));
for (const model of MODELS) {
  const profile = batch002ByModel[model];
  pushLine(md, markdownTableRow([
    model,
    profile.tech.canvas2d.rate,
    profile.tech.webAudio.rate,
    profile.tech.threeJs.rate,
    profile.background.darkRate,
    profile.interaction.mouse.rate,
    profile.interaction.touch.rate,
    profile.interaction.keyboard.rate,
    fmt(profile.loc.mean, 1),
  ]));
}
pushLine(md);
pushLine(md, '## 4. Chi-Squared: Condition x Canvas 2D');
pushLine(md);
pushLine(md, markdownTableRow(['Condition', 'Canvas 2D', 'Other', 'Total', 'Rate']));
pushLine(md, markdownTableRow(['---', '---', '---', '---', '---']));
for (const condition of CONDITIONS) {
  const row = testResults.condition_x_canvas2d.table[condition];
  pushLine(md, markdownTableRow([
    condition,
    String(row.canvas2d),
    String(row.other),
    String(row.total),
    row.rate,
  ]));
}
pushLine(md);
pushLine(md, `chi2(${testResults.condition_x_canvas2d.df}) = ${fmt(testResults.condition_x_canvas2d.chi2, 2)}, ${pClause(testResults.condition_x_canvas2d.p)}, Cramer's V = ${fmt(testResults.condition_x_canvas2d.cramersV, 3)}`);
pushLine(md);
pushLine(md, '## 5. Chi-Squared: Model x Canvas 2D');
pushLine(md);
pushLine(md, markdownTableRow(['Model', 'Canvas 2D', 'Other', 'Total', 'Rate']));
pushLine(md, markdownTableRow(['---', '---', '---', '---', '---']));
for (const model of MODELS) {
  const row = testResults.model_x_canvas2d.table[model];
  pushLine(md, markdownTableRow([
    model,
    String(row.canvas2d),
    String(row.other),
    String(row.total),
    row.rate,
  ]));
}
pushLine(md);
pushLine(md, `chi2(${testResults.model_x_canvas2d.df}) = ${fmt(testResults.model_x_canvas2d.chi2, 2)}, ${pClause(testResults.model_x_canvas2d.p)}, Cramer's V = ${fmt(testResults.model_x_canvas2d.cramersV, 3)}`);
pushLine(md);
pushLine(md, '## 6. Per-Technology Model Associations (Holm corrected)');
pushLine(md);
pushLine(md, markdownTableRow(['Technology', 'chi2', 'df', 'p raw', 'p Holm', 'V', 'Significant', ...MODELS]));
pushLine(md, markdownTableRow(['---', '---', '---', '---', '---', '---', '---', '---', '---', '---']));
for (const result of testResults.model_x_technology.perTech) {
  pushLine(md, markdownTableRow([
    result.tech,
    fmt(result.chi2, 2),
    String(result.df),
    formatAnalyticP(result.pRaw),
    formatAnalyticP(result.pHolm),
    fmt(result.cramersV, 3),
    result.significant ? 'Yes' : 'No',
    result.modelRates.Claude.rate,
    result.modelRates.GPT.rate,
    result.modelRates.Gemini.rate,
  ]));
}
pushLine(md);
pushLine(md, '## 7. Pairwise z-tests: Canvas 2D by Condition');
pushLine(md);
pushLine(md, `Bonferroni alpha = ${fmt(testResults.pairwise_condition_canvas2d.bonferroniAlpha, 4)}`);
pushLine(md);
pushLine(md, markdownTableRow(['Pair', 'Rate 1', 'Rate 2', 'z', 'p', 'Significant']));
pushLine(md, markdownTableRow(['---', '---', '---', '---', '---', '---']));
for (const result of testResults.pairwise_condition_canvas2d.pairs) {
  pushLine(md, markdownTableRow([
    result.pair,
    `${(result.p1 * 100).toFixed(1)}%`,
    `${(result.p2 * 100).toFixed(1)}%`,
    fmt(result.z, 3),
    formatAnalyticP(result.p),
    result.significant ? 'Yes' : 'No',
  ]));
}
pushLine(md);
pushLine(md, '## 8. Pairwise z-tests: Canvas 2D by Model');
pushLine(md);
pushLine(md, `Bonferroni alpha = ${fmt(testResults.pairwise_model_canvas2d.bonferroniAlpha, 4)}`);
pushLine(md);
pushLine(md, markdownTableRow(['Pair', 'Rate 1', 'Rate 2', 'z', 'p', 'Significant']));
pushLine(md, markdownTableRow(['---', '---', '---', '---', '---', '---']));
for (const result of testResults.pairwise_model_canvas2d.pairs) {
  pushLine(md, markdownTableRow([
    result.pair,
    `${(result.p1 * 100).toFixed(1)}%`,
    `${(result.p2 * 100).toFixed(1)}%`,
    fmt(result.z, 3),
    formatAnalyticP(result.p),
    result.significant ? 'Yes' : 'No',
  ]));
}
pushLine(md);
pushLine(md, '## 9. Background Classification by Condition');
pushLine(md);
pushLine(md, markdownTableRow(['Condition', 'Dark', 'Light', 'Mid', 'Unknown']));
pushLine(md, markdownTableRow(['---', '---', '---', '---', '---']));
for (const condition of CONDITIONS) {
  const profile = testResults.background_by_condition.byCondition[condition];
  pushLine(md, markdownTableRow([
    condition,
    `${profile.dark} (${profile.darkRate})`,
    `${profile.light} (${profile.lightRate})`,
    `${profile.mid} (${profile.midRate})`,
    `${profile.unknown} (${profile.unknownRate})`,
  ]));
}
pushLine(md);
pushLine(md, `chi2(${testResults.background_by_condition.omnibus.df}) = ${fmt(testResults.background_by_condition.omnibus.chi2, 2)}, ${pClause(testResults.background_by_condition.omnibus.p)}, Cramer's V = ${fmt(testResults.background_by_condition.omnibus.cramersV, 3)}`);
pushLine(md);
pushLine(md, '### Pairwise z-tests on Dark Background Share');
pushLine(md);
pushLine(md, `Bonferroni alpha = ${fmt(testResults.background_by_condition.darkPairwise.bonferroniAlpha, 4)}`);
pushLine(md);
pushLine(md, markdownTableRow(['Pair', 'Rate 1', 'Rate 2', 'z', 'p', 'Significant']));
pushLine(md, markdownTableRow(['---', '---', '---', '---', '---', '---']));
for (const result of testResults.background_by_condition.darkPairwise.pairs) {
  pushLine(md, markdownTableRow([
    result.pair,
    `${(result.p1 * 100).toFixed(1)}%`,
    `${(result.p2 * 100).toFixed(1)}%`,
    fmt(result.z, 3),
    formatAnalyticP(result.p),
    result.significant ? 'Yes' : 'No',
  ]));
}
pushLine(md);
pushLine(md, '## 10. One-way ANOVA: LOC by Condition');
pushLine(md);
pushLine(md, markdownTableRow(['Condition', 'n', 'Mean LOC', 'SD']));
pushLine(md, markdownTableRow(['---', '---', '---', '---']));
for (const condition of CONDITIONS) {
  const group = testResults.anova_loc_by_condition.groups[condition];
  pushLine(md, markdownTableRow([
    condition,
    String(group.n),
    fmt(group.mean, 1),
    fmt(group.sd, 1),
  ]));
}
pushLine(md);
pushLine(md, `F(${testResults.anova_loc_by_condition.dfBetween},${testResults.anova_loc_by_condition.dfWithin}) = ${fmt(testResults.anova_loc_by_condition.F, 2)}, ${pClause(testResults.anova_loc_by_condition.p)}, eta-squared = ${fmt(testResults.anova_loc_by_condition.etaSquared, 4)}`);
pushLine(md);
pushLine(md, '## 11. One-way ANOVA: LOC by Model');
pushLine(md);
pushLine(md, markdownTableRow(['Model', 'n', 'Mean LOC', 'SD']));
pushLine(md, markdownTableRow(['---', '---', '---', '---']));
for (const model of MODELS) {
  const group = testResults.anova_loc_by_model.groups[model];
  pushLine(md, markdownTableRow([
    model,
    String(group.n),
    fmt(group.mean, 1),
    fmt(group.sd, 1),
  ]));
}
pushLine(md);
pushLine(md, `F(${testResults.anova_loc_by_model.dfBetween},${testResults.anova_loc_by_model.dfWithin}) = ${fmt(testResults.anova_loc_by_model.F, 2)}, ${pClause(testResults.anova_loc_by_model.p)}, eta-squared = ${fmt(testResults.anova_loc_by_model.etaSquared, 4)}`);
pushLine(md);
pushLine(md, '## 12. Title Entropy by Model');
pushLine(md);
pushLine(md, markdownTableRow(['Model', 'Hnorm', 'Unique Titles', 'Top Title']));
pushLine(md, markdownTableRow(['---', '---', '---', '---']));
for (const model of MODELS) {
  const summary = testResults.title_entropy_by_model[model];
  const topTitle = summary.topTitles[0];
  pushLine(md, markdownTableRow([
    model,
    fmt(summary.Hnorm, 4),
    String(summary.uniqueCount),
    `${topTitle.title} (${topTitle.count})`,
  ]));
}
pushLine(md);
pushLine(md, '## 13. Pairwise Permutation Tests: Overall Title Entropy');
pushLine(md);
pushLine(md, markdownTableRow(['Pair', 'Entropy 1', 'Entropy 2', 'Observed Diff', 'Extreme Count', 'Monte Carlo p']));
pushLine(md, markdownTableRow(['---', '---', '---', '---', '---', '---']));
for (const result of testResults.pairwise_entropy_permutation) {
  pushLine(md, markdownTableRow([
    result.pair,
    fmt(result.entropy1, 4),
    fmt(result.entropy2, 4),
    fmt(result.observedDiff, 4),
    String(result.extremeCount),
    formatPermutationP(result),
  ]));
}
pushLine(md);
pushLine(md, '## 14. Title Entropy by Condition and Model');
pushLine(md);
pushLine(md, markdownTableRow(['Condition', ...MODELS]));
pushLine(md, markdownTableRow(['---', '---', '---', '---']));
for (const condition of CONDITIONS) {
  pushLine(md, markdownTableRow([
    condition,
    fmt(titleEntropyByModelCondition[condition].Claude.Hnorm, 3),
    fmt(titleEntropyByModelCondition[condition].GPT.Hnorm, 3),
    fmt(titleEntropyByModelCondition[condition].Gemini.Hnorm, 3),
  ]));
}
pushLine(md);
pushLine(md, '## 15. Claude Title Entropy by Condition');
pushLine(md);
pushLine(md, markdownTableRow(['Condition', 'Hnorm', 'Unique', 'Top Title']));
pushLine(md, markdownTableRow(['---', '---', '---', '---']));
for (const condition of CONDITIONS) {
  const summary = testResults.claude_entropy_by_condition.conditions[condition];
  const topTitle = summary.topTitles[0];
  pushLine(md, markdownTableRow([
    condition,
    fmt(summary.Hnorm, 4),
    String(summary.uniqueCount),
    `${topTitle.title} (${topTitle.count})`,
  ]));
}
pushLine(md);
pushLine(md, '### Claude Permutation Tests');
pushLine(md);
pushLine(md, markdownTableRow(['Comparison', 'Observed Diff', 'Extreme Count', 'Monte Carlo p']));
pushLine(md, markdownTableRow(['---', '---', '---', '---']));
pushLine(md, markdownTableRow([
  'D vs A',
  fmt(testResults.claude_entropy_by_condition.permutationTests.D_vs_A.observedDiff, 4),
  String(testResults.claude_entropy_by_condition.permutationTests.D_vs_A.extremeCount),
  formatPermutationP(testResults.claude_entropy_by_condition.permutationTests.D_vs_A),
]));
pushLine(md, markdownTableRow([
  'E vs A',
  fmt(testResults.claude_entropy_by_condition.permutationTests.E_vs_A.observedDiff, 4),
  String(testResults.claude_entropy_by_condition.permutationTests.E_vs_A.extremeCount),
  formatPermutationP(testResults.claude_entropy_by_condition.permutationTests.E_vs_A),
]));
pushLine(md);
pushLine(md, '## 16. Tidal Memory by Condition (Claude only)');
pushLine(md);
pushLine(md, markdownTableRow(['Condition', 'Tidal Memory', 'Other', 'Total', 'Rate']));
pushLine(md, markdownTableRow(['---', '---', '---', '---', '---']));
for (const condition of CONDITIONS) {
  const row = testResults.tidal_memory_by_condition.table[condition];
  pushLine(md, markdownTableRow([
    condition,
    String(row.tidalMemory),
    String(row.other),
    String(row.total),
    row.rate,
  ]));
}
pushLine(md);
pushLine(md, `chi2(${testResults.tidal_memory_by_condition.chiSquared.df}) = ${fmt(testResults.tidal_memory_by_condition.chiSquared.chi2, 2)}, ${pClause(testResults.tidal_memory_by_condition.chiSquared.p)}, Cramer's V = ${fmt(testResults.tidal_memory_by_condition.chiSquared.cramersV, 3)}`);
pushLine(md);
pushLine(md, markdownTableRow(['Pair', 'Fisher two-tailed p']));
pushLine(md, markdownTableRow(['---', '---']));
pushLine(md, markdownTableRow(['D vs A', formatAnalyticP(testResults.tidal_memory_by_condition.fisherExact.D_vs_A.p)]));
pushLine(md, markdownTableRow(['E vs A', formatAnalyticP(testResults.tidal_memory_by_condition.fisherExact.E_vs_A.p)]));
pushLine(md, markdownTableRow(['E vs D', formatAnalyticP(testResults.tidal_memory_by_condition.fisherExact.E_vs_D.p)]));
pushLine(md);
pushLine(md, '## 17. Canvas 2D Interaction Test');
pushLine(md);
pushLine(md, `Method: ${testResults.model_condition_interaction.method}`);
pushLine(md);
pushLine(md, markdownTableRow(['Model', 'A', 'B', 'C', 'D', 'E']));
pushLine(md, markdownTableRow(['---', '---', '---', '---', '---', '---']));
for (const model of MODELS) {
  pushLine(md, markdownTableRow([
    model,
    testResults.model_condition_interaction.rateTable[model].A.rate,
    testResults.model_condition_interaction.rateTable[model].B.rate,
    testResults.model_condition_interaction.rateTable[model].C.rate,
    testResults.model_condition_interaction.rateTable[model].D.rate,
    testResults.model_condition_interaction.rateTable[model].E.rate,
  ]));
}
pushLine(md);
pushLine(md, `LR chi2(${testResults.model_condition_interaction.df}) = ${fmt(testResults.model_condition_interaction.chi2, 2)}, ${pClause(testResults.model_condition_interaction.p)}`);
pushLine(md);
pushLine(md, '---');
pushLine(md);
pushLine(md, '*Generated by `scripts/compute-batch002-stats.mjs`.*');

mkdirSync(resolve(ROOT, 'docs/arxiv'), { recursive: true });
writeFileSync(MD_OUTPUT, `${md.join('\n')}\n`);
console.log(`Wrote ${MD_OUTPUT}`);
console.log('Done.');
