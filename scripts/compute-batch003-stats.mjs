#!/usr/bin/env node
/**
 * compute-batch003-stats.mjs
 *
 * Statistical analysis pipeline for Model Theory Batch 003.
 *
 * Batch 003 design: 3 models (Claude, GPT, Gemini) x 2 conditions
 * (Control-Sterile, Forced-Iteration) x ~60/cell = 353 exhibits.
 *
 * Outputs:
 *   .batch/analysis/_batch003_statistics.json
 *   stdout (formatted report)
 *
 * Notes:
 * - Permutation tests use 10,000 seeded shuffles with an add-one correction,
 *   so the minimum reportable Monte Carlo p-value is 1 / 10001 ~= 0.0001.
 * - Background classification parses hex/named colors from the summary data
 *   and classifies by luminance: dark (<50), light (>200), mid (50-200).
 * - Two-way ANOVA uses Type I sums of squares (sequential).
 */

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT = resolve(__dirname, '..');

const SUMMARY_PATH = resolve(ROOT, '.batch/analysis/_batch003_summary.json');
const TITLES_PATH = resolve(ROOT, 'scripts/_batch003_titles.json');
const JSON_OUTPUT = resolve(ROOT, '.batch/analysis/_batch003_statistics.json');

const MODELS = ['Claude', 'GPT', 'Gemini'];
const CONDITIONS = ['Control-Sterile', 'Forced-Iteration'];
const TECHS = ['canvas2d', 'webgl', 'svg', 'webAudio', 'threeJs'];
const INTERACTIONS = ['mouse', 'keyboard', 'click', 'touch', 'scroll'];
const SEED = 42;
const PERMUTATION_ITERATIONS = 10000;
const PERMUTATION_RESOLUTION = 1 / (PERMUTATION_ITERATIONS + 1);

// ---------------------------------------------------------------------------
// Load data
// ---------------------------------------------------------------------------

const summary = JSON.parse(readFileSync(SUMMARY_PATH, 'utf8'));
const titlesData = JSON.parse(readFileSync(TITLES_PATH, 'utf8'));
const byMC = summary.byModelAndCondition;

// Build per-cell arrays from the summary
function cellKey(model, condition) {
  return `${model}|${condition}`;
}

function getCell(model, condition) {
  return byMC[cellKey(model, condition)];
}

// ---------------------------------------------------------------------------
// Numeric helpers
// ---------------------------------------------------------------------------

function sum(values) {
  return values.reduce((total, v) => total + v, 0);
}

function mean(values) {
  return values.length ? sum(values) / values.length : 0;
}

function median(values) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function sd(values) {
  if (values.length <= 1) return 0;
  const mu = mean(values);
  const ss = sum(values.map((v) => (v - mu) ** 2));
  return Math.sqrt(ss / (values.length - 1));
}

function rate(count, total) {
  return total > 0 ? count / total : 0;
}

function percent(count, total, digits = 1) {
  return `${(rate(count, total) * 100).toFixed(digits)}%`;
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

// ---------------------------------------------------------------------------
// Statistical distribution functions
// ---------------------------------------------------------------------------

function lnGamma(z) {
  const g = 7;
  const coefficients = [
    0.99999999999980993, 676.5203681218851, -1259.1392167224028,
    771.32342877765313, -176.61502916214059, 12.507343278686905,
    -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7,
  ];
  if (z < 0.5) {
    return Math.log(Math.PI / Math.sin(Math.PI * z)) - lnGamma(1 - z);
  }
  let x = coefficients[0];
  const zz = z - 1;
  for (let i = 1; i < g + 2; i++) {
    x += coefficients[i] / (zz + i);
  }
  const t = zz + g + 0.5;
  return 0.5 * Math.log(2 * Math.PI) + (zz + 0.5) * Math.log(t) - t + Math.log(x);
}

function gammaLowerRegularized(a, x) {
  if (x <= 0) return 0;
  if (x > a + 1) return 1 - gammaUpperRegularized(a, x);
  let sumTerm = 1 / a;
  let delta = sumTerm;
  let ap = a;
  for (let n = 1; n <= 1000; n++) {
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
  for (let i = 1; i <= 1000; i++) {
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
  const front = Math.exp(a * Math.log(x) + b * Math.log(1 - x) - lnBeta);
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
  for (let m = 1; m <= maxIter; m++) {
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
  const y = 1 - (((((a5 * t + a4) * t + a3) * t + a2) * t + a1) * t * Math.exp(-z * z));
  return 0.5 * (1 + sign * y);
}

function zToPValue(z) {
  return 2 * (1 - normalCDF(Math.abs(z)));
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
  for (let i = 0; i < nRows; i++) {
    for (let j = 0; j < nCols; j++) {
      colSums[j] += table[i][j];
      total += table[i][j];
    }
  }
  const expected = [];
  let chi2 = 0;
  for (let i = 0; i < nRows; i++) {
    expected.push([]);
    for (let j = 0; j < nCols; j++) {
      const e = (rowSums[i] * colSums[j]) / total;
      expected[i].push(e);
      if (e > 0) chi2 += ((table[i][j] - e) ** 2) / e;
    }
  }
  const df = (nRows - 1) * (nCols - 1);
  const p = chi2pValue(chi2, df);
  const cramersV = Math.sqrt(chi2 / (total * Math.min(nRows - 1, nCols - 1)));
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

/** One-tailed z-test: H_a: p1 < p2 (rate is lower in group 1) */
function oneProportionZTestOneTailed(x1, n1, x2, n2) {
  const p1 = rate(x1, n1);
  const p2 = rate(x2, n2);
  const pooledP = rate(x1 + x2, n1 + n2);
  const se = Math.sqrt(pooledP * (1 - pooledP) * (1 / n1 + 1 / n2));
  const z = se > 0 ? (p1 - p2) / se : 0;
  // One-tailed: p1 < p2 means z < 0
  const pOneTailed = normalCDF(z);
  return { z, pOneTailed, p1, p2 };
}

function oneWayANOVA(groups) {
  const k = groups.length;
  const ns = groups.map((g) => g.length);
  const N = sum(ns);
  const means = groups.map((g) => mean(g));
  const grandMean = mean(groups.flat());
  let ssBetween = 0;
  let ssWithin = 0;
  for (let i = 0; i < k; i++) {
    ssBetween += ns[i] * (means[i] - grandMean) ** 2;
    for (const v of groups[i]) {
      ssWithin += (v - means[i]) ** 2;
    }
  }
  const dfBetween = k - 1;
  const dfWithin = N - k;
  const msBetween = ssBetween / dfBetween;
  const msWithin = ssWithin / dfWithin;
  const F = msWithin > 0 ? msBetween / msWithin : 0;
  const etaSquared = (ssBetween + ssWithin) > 0 ? ssBetween / (ssBetween + ssWithin) : 0;
  return { F, dfBetween, dfWithin, p: fDistPValue(F, dfBetween, dfWithin), etaSquared, grandMean, groupMeans: means, groupNs: ns };
}

/**
 * Two-way ANOVA (Type I sequential sums of squares)
 * factor1: array of level labels per observation (e.g., model)
 * factor2: array of level labels per observation (e.g., condition)
 * values: array of numeric values
 */
function twoWayANOVA(factor1, factor2, values) {
  const N = values.length;
  const grandMean = mean(values);

  const levels1 = [...new Set(factor1)];
  const levels2 = [...new Set(factor2)];
  const a = levels1.length;
  const b = levels2.length;

  // Cell means and counts
  const cells = {};
  for (let i = 0; i < N; i++) {
    const key = `${factor1[i]}|${factor2[i]}`;
    if (!cells[key]) cells[key] = [];
    cells[key].push(values[i]);
  }

  // Main effect factor1
  const f1groups = {};
  for (const l of levels1) f1groups[l] = [];
  for (let i = 0; i < N; i++) f1groups[factor1[i]].push(values[i]);
  let ssF1 = 0;
  for (const l of levels1) {
    ssF1 += f1groups[l].length * (mean(f1groups[l]) - grandMean) ** 2;
  }

  // Main effect factor2
  const f2groups = {};
  for (const l of levels2) f2groups[l] = [];
  for (let i = 0; i < N; i++) f2groups[factor2[i]].push(values[i]);
  let ssF2 = 0;
  for (const l of levels2) {
    ssF2 += f2groups[l].length * (mean(f2groups[l]) - grandMean) ** 2;
  }

  // Total SS
  let ssTotal = 0;
  for (const v of values) ssTotal += (v - grandMean) ** 2;

  // Interaction SS = SS_cells - SS_F1 - SS_F2
  let ssCells = 0;
  for (const key of Object.keys(cells)) {
    const cellVals = cells[key];
    ssCells += cellVals.length * (mean(cellVals) - grandMean) ** 2;
  }
  const ssInteraction = ssCells - ssF1 - ssF2;

  // Within (error) SS
  let ssWithin = 0;
  for (const key of Object.keys(cells)) {
    const cellVals = cells[key];
    const cellMean = mean(cellVals);
    for (const v of cellVals) ssWithin += (v - cellMean) ** 2;
  }

  const dfF1 = a - 1;
  const dfF2 = b - 1;
  const dfInteraction = (a - 1) * (b - 1);
  const dfWithin = N - a * b;

  const msF1 = dfF1 > 0 ? ssF1 / dfF1 : 0;
  const msF2 = dfF2 > 0 ? ssF2 / dfF2 : 0;
  const msInteraction = dfInteraction > 0 ? ssInteraction / dfInteraction : 0;
  const msWithin = dfWithin > 0 ? ssWithin / dfWithin : 0;

  const fF1 = msWithin > 0 ? msF1 / msWithin : 0;
  const fF2 = msWithin > 0 ? msF2 / msWithin : 0;
  const fInteraction = msWithin > 0 ? msInteraction / msWithin : 0;

  return {
    factor1: {
      levels: levels1,
      df: dfF1,
      ss: ssF1,
      ms: msF1,
      F: fF1,
      p: fDistPValue(fF1, dfF1, dfWithin),
      etaSquared: ssTotal > 0 ? ssF1 / ssTotal : 0,
    },
    factor2: {
      levels: levels2,
      df: dfF2,
      ss: ssF2,
      ms: msF2,
      F: fF2,
      p: fDistPValue(fF2, dfF2, dfWithin),
      etaSquared: ssTotal > 0 ? ssF2 / ssTotal : 0,
    },
    interaction: {
      df: dfInteraction,
      ss: ssInteraction,
      ms: msInteraction,
      F: fInteraction,
      p: fDistPValue(fInteraction, dfInteraction, dfWithin),
      etaSquared: ssTotal > 0 ? ssInteraction / ssTotal : 0,
    },
    error: { df: dfWithin, ss: ssWithin, ms: msWithin },
    total: { df: N - 1, ss: ssTotal },
    grandMean,
    cellMeans: Object.fromEntries(
      Object.entries(cells).map(([k, v]) => [k, { n: v.length, mean: mean(v), median: median(v), sd: sd(v) }]),
    ),
  };
}

function shannonEntropy(strings) {
  const frequencies = new Map();
  for (const s of strings) {
    frequencies.set(s, (frequencies.get(s) || 0) + 1);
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
  return { H, Hnorm, maxH, n, uniqueCount: frequencies.size, topTitles };
}

function wilsonCI(successes, n, z = 1.96) {
  const phat = successes / n;
  const denom = 1 + z * z / n;
  const center = (phat + z * z / (2 * n)) / denom;
  const margin = (z * Math.sqrt(phat * (1 - phat) / n + z * z / (4 * n * n))) / denom;
  return { lower: Math.max(0, center - margin), upper: Math.min(1, center + margin) };
}

// ---------------------------------------------------------------------------
// Seeded RNG and permutation tests
// ---------------------------------------------------------------------------

function hashStringToSeed(input) {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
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
  for (let perm = 0; perm < nPerm; perm++) {
    const shuffled = pooled.slice();
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    const diff = Math.abs(
      shannonEntropy(shuffled.slice(0, n1)).Hnorm - shannonEntropy(shuffled.slice(n1)).Hnorm,
    );
    if (diff >= observedDiff) extremeCount++;
  }
  return {
    label, entropy1, entropy2, observedDiff, extremeCount, nPerm,
    p: (extremeCount + 1) / (nPerm + 1),
    resolution: 1 / (nPerm + 1), seed: testSeed,
  };
}

// ---------------------------------------------------------------------------
// Background color classification
// ---------------------------------------------------------------------------

function parseColorToken(token) {
  const normalized = token.trim().toLowerCase();
  if (normalized === 'transparent') return null;
  if (normalized === 'black') return [0, 0, 0];
  if (normalized === 'white') return [255, 255, 255];
  let match = normalized.match(/^#([0-9a-f]{3})$/i);
  if (match) return match[1].split('').map((d) => parseInt(d + d, 16));
  match = normalized.match(/^#([0-9a-f]{6})$/i);
  if (match) return [0, 2, 4].map((i) => parseInt(match[1].slice(i, i + 2), 16));
  match = normalized.match(/^rgba?\(([^)]+)\)$/i);
  if (match) {
    const parts = match[1].split(',').map((p) => p.trim());
    if (parts.length >= 3) {
      if (parts.length >= 4 && parseFloat(parts[3]) <= 0) return null;
      return parts.slice(0, 3).map((p) => p.endsWith('%') ? Math.round(parseFloat(p) * 2.55) : parseFloat(p));
    }
  }
  return null;
}

function luminance(rgb) {
  return 0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2];
}

function classifyColorString(colorStr) {
  if (!colorStr || typeof colorStr !== 'string') return 'unknown';
  // Try to extract a hex or named color from the string
  const hexMatch = colorStr.match(/#(?:[0-9a-f]{3}|[0-9a-f]{6})\b/i);
  if (hexMatch) {
    const rgb = parseColorToken(hexMatch[0]);
    if (rgb) {
      const lum = luminance(rgb);
      return lum < 50 ? 'dark' : lum > 200 ? 'light' : 'mid';
    }
  }
  // Check for named colors
  if (/^black$/i.test(colorStr.trim())) return 'dark';
  if (/^white$/i.test(colorStr.trim())) return 'light';
  // CSS variable or gradient - can't resolve without source
  if (colorStr.startsWith('var(') || colorStr.includes('gradient')) return 'unknown';
  return 'unknown';
}

function classifyBackgroundColors(bgColorArray) {
  // bgColorArray is [[colorStr, count], ...] from summary
  const counts = { dark: 0, light: 0, mid: 0, unknown: 0 };
  let total = 0;
  const topColors = [];
  for (const [colorStr, count] of bgColorArray) {
    const cls = classifyColorString(colorStr);
    counts[cls] += count;
    total += count;
    topColors.push({ color: colorStr, count, class: cls });
  }
  return { ...counts, total, topColors: topColors.slice(0, 5) };
}

// ---------------------------------------------------------------------------
// Data access helpers
// ---------------------------------------------------------------------------

function getTitlesForCell(model, condition) {
  const cell = getCell(model, condition);
  return cell ? cell.titles : [];
}

function getTitlesForModel(model) {
  return CONDITIONS.flatMap((c) => getTitlesForCell(model, c));
}

function getTitlesForCondition(condition) {
  return MODELS.flatMap((m) => getTitlesForCell(m, condition));
}

function getAllTitles() {
  return MODELS.flatMap((m) => CONDITIONS.flatMap((c) => getTitlesForCell(m, c)));
}

// Build flat per-exhibit arrays for LOC from titlesData (which has slug, model, condition)
// We need per-exhibit LOC. The summary has cell-level averages but we need individual values.
// Let's check if per-exhibit analysis files exist.
function loadPerExhibitLOC() {
  // Read individual analysis JSON files to get per-exhibit LOC
  const analysisDir = resolve(ROOT, '.batch/analysis');
  const locBySlug = new Map();
  for (const item of titlesData) {
    try {
      const analysisFile = resolve(analysisDir, `${item.slug}.json`);
      const analysis = JSON.parse(readFileSync(analysisFile, 'utf8'));
      locBySlug.set(item.slug, analysis.linesOfCode || 0);
    } catch {
      // Fall back: estimate from cell averages
      locBySlug.set(item.slug, null);
    }
  }
  return locBySlug;
}

const locBySlug = loadPerExhibitLOC();

function getExhibitLOC(slug) {
  return locBySlug.get(slug) || 0;
}

function getLOCArrayForCell(model, condition) {
  return titlesData
    .filter((e) => e.model === model && e.condition === condition)
    .map((e) => getExhibitLOC(e.slug));
}

function getLOCArrayForModel(model) {
  return CONDITIONS.flatMap((c) => getLOCArrayForCell(model, c));
}

function getLOCArrayForCondition(condition) {
  return MODELS.flatMap((m) => getLOCArrayForCell(m, condition));
}

// Also load per-exhibit tech data
function loadPerExhibitTech() {
  const analysisDir = resolve(ROOT, '.batch/analysis');
  const techBySlug = new Map();
  for (const item of titlesData) {
    try {
      const analysisFile = resolve(analysisDir, `${item.slug}.json`);
      const analysis = JSON.parse(readFileSync(analysisFile, 'utf8'));
      techBySlug.set(item.slug, {
        technology: analysis.technology || {},
        interaction: analysis.interaction || {},
      });
    } catch {
      techBySlug.set(item.slug, { technology: {}, interaction: {} });
    }
  }
  return techBySlug;
}

const techBySlug = loadPerExhibitTech();

// =========================================================================
// H1: Canvas 2D adoption rate differs by model
// =========================================================================

function testH1_ModelXCanvas2D() {
  const table = MODELS.map((model) => {
    let canvas = 0;
    let total = 0;
    for (const cond of CONDITIONS) {
      const cell = getCell(model, cond);
      canvas += cell.technology.canvas2d;
      total += cell.count;
    }
    return [canvas, total - canvas];
  });

  const result = chiSquaredTest(table);
  const perModel = {};
  for (let i = 0; i < MODELS.length; i++) {
    const canvas = table[i][0];
    const total = table[i][0] + table[i][1];
    const ci = wilsonCI(canvas, total);
    perModel[MODELS[i]] = {
      canvas2d: canvas, total, rate: percent(canvas, total),
      ci95Lower: (ci.lower * 100).toFixed(1) + '%',
      ci95Upper: (ci.upper * 100).toFixed(1) + '%',
    };
  }
  return {
    test: 'Chi-squared: model (3) x canvas2d (binary)',
    chi2: result.chi2, df: result.df, p: result.p, cramersV: result.cramersV,
    perModel,
  };
}

// =========================================================================
// H2: Canvas 2D adoption rate differs by condition
// =========================================================================

function testH2_ConditionXCanvas2D() {
  // Pooled across models
  const table = CONDITIONS.map((cond) => {
    let canvas = 0;
    let total = 0;
    for (const model of MODELS) {
      const cell = getCell(model, cond);
      canvas += cell.technology.canvas2d;
      total += cell.count;
    }
    return [canvas, total - canvas];
  });
  const pooledResult = chiSquaredTest(table);
  const pooledTable = {};
  for (let i = 0; i < CONDITIONS.length; i++) {
    const c = table[i][0];
    const t = c + table[i][1];
    pooledTable[CONDITIONS[i]] = { canvas2d: c, total: t, rate: percent(c, t) };
  }

  // Stratified by model
  const stratified = {};
  for (const model of MODELS) {
    const modelTable = CONDITIONS.map((cond) => {
      const cell = getCell(model, cond);
      return [cell.technology.canvas2d, cell.count - cell.technology.canvas2d];
    });
    const res = chiSquaredTest(modelTable);
    stratified[model] = {
      chi2: res.chi2, df: res.df, p: res.p, cramersV: res.cramersV,
      perCondition: Object.fromEntries(CONDITIONS.map((cond, i) => [
        cond,
        { canvas2d: modelTable[i][0], total: modelTable[i][0] + modelTable[i][1], rate: percent(modelTable[i][0], modelTable[i][0] + modelTable[i][1]) },
      ])),
    };
  }

  return {
    pooled: {
      test: 'Chi-squared: condition (2) x canvas2d (binary), pooled across models',
      chi2: pooledResult.chi2, df: pooledResult.df, p: pooledResult.p, cramersV: pooledResult.cramersV,
      table: pooledTable,
    },
    stratified,
  };
}

// =========================================================================
// H3: Forced-Iteration reduces Canvas 2D (directional)
// =========================================================================

function testH3_DirectionalCanvas2D() {
  const results = {};

  // Per model
  for (const model of MODELS) {
    const cs = getCell(model, 'Control-Sterile');
    const fi = getCell(model, 'Forced-Iteration');
    const res = oneProportionZTestOneTailed(
      fi.technology.canvas2d, fi.count,
      cs.technology.canvas2d, cs.count,
    );
    results[model] = {
      controlRate: percent(cs.technology.canvas2d, cs.count),
      iterationRate: percent(fi.technology.canvas2d, fi.count),
      difference: `${((res.p2 - res.p1) * 100).toFixed(1)}pp`,
      z: res.z, pOneTailed: res.pOneTailed,
    };
  }

  // Pooled
  let csCanvas = 0, csTotal = 0, fiCanvas = 0, fiTotal = 0;
  for (const model of MODELS) {
    const cs = getCell(model, 'Control-Sterile');
    const fi = getCell(model, 'Forced-Iteration');
    csCanvas += cs.technology.canvas2d;
    csTotal += cs.count;
    fiCanvas += fi.technology.canvas2d;
    fiTotal += fi.count;
  }
  const pooled = oneProportionZTestOneTailed(fiCanvas, fiTotal, csCanvas, csTotal);
  results.pooled = {
    controlRate: percent(csCanvas, csTotal),
    iterationRate: percent(fiCanvas, fiTotal),
    difference: `${((pooled.p2 - pooled.p1) * 100).toFixed(1)}pp`,
    z: pooled.z, pOneTailed: pooled.pOneTailed,
  };

  return { test: 'One-tailed z-test: Forced-Iteration canvas2d < Control-Sterile canvas2d', results };
}

// =========================================================================
// H4: Title entropy differs by model
// =========================================================================

function testH4_TitleEntropyByModel() {
  // Per cell entropy
  const cellEntropies = {};
  for (const model of MODELS) {
    cellEntropies[model] = {};
    for (const cond of CONDITIONS) {
      const titles = getTitlesForCell(model, cond);
      cellEntropies[model][cond] = shannonEntropy(titles);
    }
  }

  // Pairwise permutation tests within each condition
  const pairwiseWithinCondition = {};
  for (const cond of CONDITIONS) {
    pairwiseWithinCondition[cond] = [];
    for (let i = 0; i < MODELS.length; i++) {
      for (let j = i + 1; j < MODELS.length; j++) {
        const m1 = MODELS[i];
        const m2 = MODELS[j];
        const res = permutationEntropyTest(
          `H4:${cond}:${m1}_vs_${m2}`,
          getTitlesForCell(m1, cond),
          getTitlesForCell(m2, cond),
        );
        pairwiseWithinCondition[cond].push({
          pair: `${m1}_vs_${m2}`,
          entropy1: res.entropy1, entropy2: res.entropy2,
          observedDiff: res.observedDiff, p: res.p,
          extremeCount: res.extremeCount, nPerm: res.nPerm,
        });
      }
    }
  }

  // Overall pairwise (pooled across conditions)
  const pairwiseOverall = [];
  for (let i = 0; i < MODELS.length; i++) {
    for (let j = i + 1; j < MODELS.length; j++) {
      const m1 = MODELS[i];
      const m2 = MODELS[j];
      const res = permutationEntropyTest(
        `H4:overall:${m1}_vs_${m2}`,
        getTitlesForModel(m1),
        getTitlesForModel(m2),
      );
      pairwiseOverall.push({
        pair: `${m1}_vs_${m2}`,
        entropy1: res.entropy1, entropy2: res.entropy2,
        observedDiff: res.observedDiff, p: res.p,
        extremeCount: res.extremeCount, nPerm: res.nPerm,
      });
    }
  }

  return { cellEntropies, pairwiseWithinCondition, pairwiseOverall };
}

// =========================================================================
// H5: Forced-Iteration increases title entropy
// =========================================================================

function testH5_IterationEntropy() {
  const results = {};
  for (const model of MODELS) {
    const csTitles = getTitlesForCell(model, 'Control-Sterile');
    const fiTitles = getTitlesForCell(model, 'Forced-Iteration');
    const res = permutationEntropyTest(
      `H5:${model}:FI_vs_CS`,
      fiTitles,
      csTitles,
    );
    results[model] = {
      controlEntropy: res.entropy2,
      iterationEntropy: res.entropy1,
      observedDiff: res.observedDiff,
      direction: res.entropy1 > res.entropy2 ? 'iteration > control' : 'control >= iteration',
      p: res.p,
      extremeCount: res.extremeCount,
      nPerm: res.nPerm,
    };
  }

  // Pooled
  const csAll = CONDITIONS[0]; // Control-Sterile
  const fiAll = CONDITIONS[1]; // Forced-Iteration
  const pooledRes = permutationEntropyTest(
    'H5:pooled:FI_vs_CS',
    getTitlesForCondition(fiAll),
    getTitlesForCondition(csAll),
  );
  results.pooled = {
    controlEntropy: pooledRes.entropy2,
    iterationEntropy: pooledRes.entropy1,
    observedDiff: pooledRes.observedDiff,
    direction: pooledRes.entropy1 > pooledRes.entropy2 ? 'iteration > control' : 'control >= iteration',
    p: pooledRes.p,
    extremeCount: pooledRes.extremeCount,
    nPerm: pooledRes.nPerm,
  };

  return { test: 'Permutation test: title entropy Forced-Iteration vs Control-Sterile', results };
}

// =========================================================================
// Secondary: LOC by model x condition (two-way ANOVA)
// =========================================================================

function testLOC_TwoWayANOVA() {
  const factor1 = []; // model
  const factor2 = []; // condition
  const values = [];

  for (const item of titlesData) {
    factor1.push(item.model);
    factor2.push(item.condition);
    values.push(getExhibitLOC(item.slug));
  }

  return twoWayANOVA(factor1, factor2, values);
}

// =========================================================================
// Secondary: Technology adoption chi-squared by model and condition
// =========================================================================

function testTechAdoption() {
  const techTests = {};
  const techKeys = ['webgl', 'svg', 'webAudio', 'threeJs'];
  const interactionKeys = ['keyboard', 'mouse'];

  for (const tech of techKeys) {
    // By model
    const modelTable = MODELS.map((model) => {
      let yes = 0;
      let total = 0;
      for (const cond of CONDITIONS) {
        const cell = getCell(model, cond);
        yes += cell.technology[tech] || 0;
        total += cell.count;
      }
      return [yes, total - yes];
    });
    const modelRes = chiSquaredTest(modelTable);

    // By condition
    const condTable = CONDITIONS.map((cond) => {
      let yes = 0;
      let total = 0;
      for (const model of MODELS) {
        const cell = getCell(model, cond);
        yes += cell.technology[tech] || 0;
        total += cell.count;
      }
      return [yes, total - yes];
    });
    const condRes = chiSquaredTest(condTable);

    techTests[tech] = {
      byModel: {
        chi2: modelRes.chi2, df: modelRes.df, p: modelRes.p, cramersV: modelRes.cramersV,
        rates: Object.fromEntries(MODELS.map((m, i) => [m, percent(modelTable[i][0], modelTable[i][0] + modelTable[i][1])])),
      },
      byCondition: {
        chi2: condRes.chi2, df: condRes.df, p: condRes.p, cramersV: condRes.cramersV,
        rates: Object.fromEntries(CONDITIONS.map((c, i) => [c, percent(condTable[i][0], condTable[i][0] + condTable[i][1])])),
      },
    };
  }

  // Interaction modes
  for (const iact of interactionKeys) {
    const modelTable = MODELS.map((model) => {
      let yes = 0;
      let total = 0;
      for (const cond of CONDITIONS) {
        const cell = getCell(model, cond);
        yes += cell.interaction[iact] || 0;
        total += cell.count;
      }
      return [yes, total - yes];
    });
    const modelRes = chiSquaredTest(modelTable);

    const condTable = CONDITIONS.map((cond) => {
      let yes = 0;
      let total = 0;
      for (const model of MODELS) {
        const cell = getCell(model, cond);
        yes += cell.interaction[iact] || 0;
        total += cell.count;
      }
      return [yes, total - yes];
    });
    const condRes = chiSquaredTest(condTable);

    techTests[`interaction_${iact}`] = {
      byModel: {
        chi2: modelRes.chi2, df: modelRes.df, p: modelRes.p, cramersV: modelRes.cramersV,
        rates: Object.fromEntries(MODELS.map((m, i) => [m, percent(modelTable[i][0], modelTable[i][0] + modelTable[i][1])])),
      },
      byCondition: {
        chi2: condRes.chi2, df: condRes.df, p: condRes.p, cramersV: condRes.cramersV,
        rates: Object.fromEntries(CONDITIONS.map((c, i) => [c, percent(condTable[i][0], condTable[i][0] + condTable[i][1])])),
      },
    };
  }

  return techTests;
}

// =========================================================================
// Secondary: Background color analysis
// =========================================================================

function testBackgroundColors() {
  const perCell = {};
  for (const model of MODELS) {
    for (const cond of CONDITIONS) {
      const cell = getCell(model, cond);
      perCell[cellKey(model, cond)] = classifyBackgroundColors(cell.backgroundColors);
    }
  }

  // By model
  const modelBg = {};
  for (const model of MODELS) {
    const counts = { dark: 0, light: 0, mid: 0, unknown: 0, total: 0 };
    for (const cond of CONDITIONS) {
      const c = perCell[cellKey(model, cond)];
      counts.dark += c.dark;
      counts.light += c.light;
      counts.mid += c.mid;
      counts.unknown += c.unknown;
      counts.total += c.total;
    }
    modelBg[model] = counts;
  }

  // Chi-squared by model (dark vs not-dark, excluding unknown)
  const modelDarkTable = MODELS.map((m) => [modelBg[m].dark, modelBg[m].total - modelBg[m].dark - modelBg[m].unknown]);
  // Actually use dark vs (light + mid) to avoid unknown
  const modelDarkTable2 = MODELS.map((m) => [modelBg[m].dark, modelBg[m].light + modelBg[m].mid]);
  let modelDarkChi2 = null;
  const totalClassified = sum(modelDarkTable2.flat());
  if (totalClassified > 0) {
    modelDarkChi2 = chiSquaredTest(modelDarkTable2);
  }

  // By condition
  const condBg = {};
  for (const cond of CONDITIONS) {
    const counts = { dark: 0, light: 0, mid: 0, unknown: 0, total: 0 };
    for (const model of MODELS) {
      const c = perCell[cellKey(model, cond)];
      counts.dark += c.dark;
      counts.light += c.light;
      counts.mid += c.mid;
      counts.unknown += c.unknown;
      counts.total += c.total;
    }
    condBg[cond] = counts;
  }

  const condDarkTable = CONDITIONS.map((c) => [condBg[c].dark, condBg[c].light + condBg[c].mid]);
  let condDarkChi2 = null;
  if (sum(condDarkTable.flat()) > 0) {
    condDarkChi2 = chiSquaredTest(condDarkTable);
  }

  // Most common per cell
  const topPerCell = {};
  for (const model of MODELS) {
    for (const cond of CONDITIONS) {
      const cell = getCell(model, cond);
      topPerCell[cellKey(model, cond)] = cell.backgroundColors.slice(0, 3).map(([c, n]) => `${c} (${n})`);
    }
  }

  return {
    perCell, modelBg, condBg,
    modelDarkChi2: modelDarkChi2 ? { chi2: modelDarkChi2.chi2, df: modelDarkChi2.df, p: modelDarkChi2.p, cramersV: modelDarkChi2.cramersV } : null,
    condDarkChi2: condDarkChi2 ? { chi2: condDarkChi2.chi2, df: condDarkChi2.df, p: condDarkChi2.p, cramersV: condDarkChi2.cramersV } : null,
    topPerCell,
  };
}

// =========================================================================
// Cross-Batch Comparison
// =========================================================================

function crossBatchComparison() {
  // Batch 2 baselines from paper/paper.tex
  const batch2 = {
    condA_canvas2d: 0.507,
    condE_canvas2d: 0.413,
    batch1_canvas2d: 0.789,
    claude_titleEntropy: 0.646,
    gpt_titleEntropy: 0.907,
    gemini_titleEntropy: 0.953,
  };

  // Try to load batch 002 stats for more precise numbers
  let batch2Stats = null;
  try {
    batch2Stats = JSON.parse(readFileSync(resolve(ROOT, '.batch/analysis/_statistics_batch002.json'), 'utf8'));
  } catch { /* use paper values */ }

  // Batch 3 Control-Sterile rates
  let b3csCanvas = 0, b3csTotal = 0;
  for (const model of MODELS) {
    const cell = getCell(model, 'Control-Sterile');
    b3csCanvas += cell.technology.canvas2d;
    b3csTotal += cell.count;
  }
  const b3csRate = b3csCanvas / b3csTotal;

  // Batch 3 Forced-Iteration rates
  let b3fiCanvas = 0, b3fiTotal = 0;
  for (const model of MODELS) {
    const cell = getCell(model, 'Forced-Iteration');
    b3fiCanvas += cell.technology.canvas2d;
    b3fiTotal += cell.count;
  }
  const b3fiRate = b3fiCanvas / b3fiTotal;

  // Compare B3 Control-Sterile vs B2 Condition A (both controls)
  // Use two-proportion z-test. For batch 2 we use known n=150 for condition A (3 models x 50)
  const b2condA_n = 150;
  const b2condA_canvas = Math.round(batch2.condA_canvas2d * b2condA_n);
  const csVsA = twoProportionZTest(b3csCanvas, b3csTotal, b2condA_canvas, b2condA_n);

  // Compare B3 Forced-Iteration vs B2 Condition E
  const b2condE_n = 150;
  const b2condE_canvas = Math.round(batch2.condE_canvas2d * b2condE_n);
  const fiVsE = twoProportionZTest(b3fiCanvas, b3fiTotal, b2condE_canvas, b2condE_n);

  // Title entropy comparisons per model
  const b3TitleEntropy = {};
  for (const model of MODELS) {
    const allTitles = getTitlesForModel(model);
    b3TitleEntropy[model] = shannonEntropy(allTitles);
  }

  const b2Entropies = {
    Claude: batch2.claude_titleEntropy,
    GPT: batch2.gpt_titleEntropy,
    Gemini: batch2.gemini_titleEntropy,
  };

  return {
    canvas2d: {
      batch1: { rate: `${(batch2.batch1_canvas2d * 100).toFixed(1)}%`, n: 407 },
      batch2_condA: { rate: `${(batch2.condA_canvas2d * 100).toFixed(1)}%`, n: b2condA_n },
      batch2_condE: { rate: `${(batch2.condE_canvas2d * 100).toFixed(1)}%`, n: b2condE_n },
      batch3_controlSterile: { rate: percent(b3csCanvas, b3csTotal), n: b3csTotal },
      batch3_forcedIteration: { rate: percent(b3fiCanvas, b3fiTotal), n: b3fiTotal },
      comparison_B3CS_vs_B2A: {
        test: 'Two-proportion z-test',
        b3rate: (b3csRate * 100).toFixed(1) + '%',
        b2rate: (batch2.condA_canvas2d * 100).toFixed(1) + '%',
        z: csVsA.z, p: csVsA.p,
        interpretation: b3csRate > batch2.condA_canvas2d
          ? 'Batch 3 sterile control has HIGHER canvas2d rate than Batch 2 condition A'
          : 'Batch 3 sterile control has LOWER or equal canvas2d rate than Batch 2 condition A',
      },
      comparison_B3FI_vs_B2E: {
        test: 'Two-proportion z-test',
        b3rate: (b3fiRate * 100).toFixed(1) + '%',
        b2rate: (batch2.condE_canvas2d * 100).toFixed(1) + '%',
        z: fiVsE.z, p: fiVsE.p,
        interpretation: b3fiRate < batch2.condE_canvas2d
          ? 'Batch 3 forced-iteration has LOWER canvas2d rate than Batch 2 condition E'
          : 'Batch 3 forced-iteration has HIGHER or equal canvas2d rate than Batch 2 condition E',
      },
    },
    titleEntropy: {
      batch2: b2Entropies,
      batch3: Object.fromEntries(MODELS.map((m) => [m, b3TitleEntropy[m].Hnorm])),
      deltas: Object.fromEntries(MODELS.map((m) => [m, {
        b2: b2Entropies[m],
        b3: b3TitleEntropy[m].Hnorm,
        delta: b3TitleEntropy[m].Hnorm - b2Entropies[m],
        direction: b3TitleEntropy[m].Hnorm > b2Entropies[m] ? 'increased' : 'decreased',
      }])),
    },
  };
}

// =========================================================================
// Run all analyses
// =========================================================================

console.log('='.repeat(80));
console.log('  BATCH 003 STATISTICAL ANALYSIS');
console.log('  Model Theory - modeltheory.co');
console.log('='.repeat(80));
console.log();
console.log(`Total exhibits: ${summary.totalExhibits}`);
console.log(`Models: ${MODELS.join(', ')}`);
console.log(`Conditions: ${CONDITIONS.join(', ')}`);
console.log(`PRNG seed: ${SEED}`);
console.log(`Permutation iterations: ${PERMUTATION_ITERATIONS.toLocaleString()}`);
console.log();

// Cell counts
console.log('--- Cell Counts ---');
for (const model of MODELS) {
  for (const cond of CONDITIONS) {
    const cell = getCell(model, cond);
    console.log(`  ${model} | ${cond}: n=${cell.count}`);
  }
}
console.log();

// H1
console.log('='.repeat(80));
console.log('  H1: Canvas 2D adoption rate differs by model');
console.log('='.repeat(80));
const h1 = testH1_ModelXCanvas2D();
console.log(`  chi2(${h1.df}) = ${fmt(h1.chi2, 2)}, ${pClause(h1.p)}, Cramer's V = ${fmt(h1.cramersV, 3)}`);
for (const model of MODELS) {
  const m = h1.perModel[model];
  console.log(`  ${model}: ${m.rate} (${m.canvas2d}/${m.total}), 95% CI [${m.ci95Lower}, ${m.ci95Upper}]`);
}
console.log();

// H2
console.log('='.repeat(80));
console.log('  H2: Canvas 2D adoption rate differs by condition');
console.log('='.repeat(80));
const h2 = testH2_ConditionXCanvas2D();
console.log('  Pooled:');
console.log(`    chi2(${h2.pooled.df}) = ${fmt(h2.pooled.chi2, 2)}, ${pClause(h2.pooled.p)}, V = ${fmt(h2.pooled.cramersV, 3)}`);
for (const cond of CONDITIONS) {
  const c = h2.pooled.table[cond];
  console.log(`    ${cond}: ${c.rate} (${c.canvas2d}/${c.total})`);
}
console.log('  Stratified by model:');
for (const model of MODELS) {
  const s = h2.stratified[model];
  console.log(`    ${model}: chi2(${s.df}) = ${fmt(s.chi2, 2)}, ${pClause(s.p)}, V = ${fmt(s.cramersV, 3)}`);
  for (const cond of CONDITIONS) {
    const c = s.perCondition[cond];
    console.log(`      ${cond}: ${c.rate} (${c.canvas2d}/${c.total})`);
  }
}
console.log();

// H3
console.log('='.repeat(80));
console.log('  H3: Forced-Iteration reduces Canvas 2D adoption (directional)');
console.log('='.repeat(80));
const h3 = testH3_DirectionalCanvas2D();
for (const key of [...MODELS, 'pooled']) {
  const r = h3.results[key];
  console.log(`  ${key}: Control=${r.controlRate}, Iteration=${r.iterationRate}, diff=${r.difference}, z=${fmt(r.z, 3)}, p(one-tailed)=${formatAnalyticP(r.pOneTailed)}`);
}
console.log();

// H4
console.log('='.repeat(80));
console.log('  H4: Title entropy differs by model');
console.log('='.repeat(80));
const h4 = testH4_TitleEntropyByModel();
console.log('  Cell entropies (Hnorm):');
for (const model of MODELS) {
  for (const cond of CONDITIONS) {
    const e = h4.cellEntropies[model][cond];
    console.log(`    ${model} | ${cond}: Hnorm=${fmt(e.Hnorm, 4)}, unique=${e.uniqueCount}/${e.n}, top="${e.topTitles[0]?.title}" (${e.topTitles[0]?.count})`);
  }
}
console.log('  Pairwise within condition:');
for (const cond of CONDITIONS) {
  console.log(`    ${cond}:`);
  for (const res of h4.pairwiseWithinCondition[cond]) {
    console.log(`      ${res.pair}: diff=${fmt(res.observedDiff, 4)}, ${permPClause(res)}`);
  }
}
console.log('  Pairwise overall (pooled):');
for (const res of h4.pairwiseOverall) {
  console.log(`    ${res.pair}: diff=${fmt(res.observedDiff, 4)}, ${permPClause(res)}`);
}
console.log();

// H5
console.log('='.repeat(80));
console.log('  H5: Forced-Iteration increases title entropy');
console.log('='.repeat(80));
const h5 = testH5_IterationEntropy();
for (const key of [...MODELS, 'pooled']) {
  const r = h5.results[key];
  console.log(`  ${key}: Control=${fmt(r.controlEntropy, 4)}, Iteration=${fmt(r.iterationEntropy, 4)}, diff=${fmt(r.observedDiff, 4)}, direction=${r.direction}, ${permPClause(r)}`);
}
console.log();

// LOC Two-way ANOVA
console.log('='.repeat(80));
console.log('  LOC by Model x Condition (Two-way ANOVA)');
console.log('='.repeat(80));
const locAnova = testLOC_TwoWayANOVA();
console.log(`  Model effect: F(${locAnova.factor1.df},${locAnova.error.df}) = ${fmt(locAnova.factor1.F, 2)}, ${pClause(locAnova.factor1.p)}, eta2 = ${fmt(locAnova.factor1.etaSquared, 4)}`);
console.log(`  Condition effect: F(${locAnova.factor2.df},${locAnova.error.df}) = ${fmt(locAnova.factor2.F, 2)}, ${pClause(locAnova.factor2.p)}, eta2 = ${fmt(locAnova.factor2.etaSquared, 4)}`);
console.log(`  Interaction: F(${locAnova.interaction.df},${locAnova.error.df}) = ${fmt(locAnova.interaction.F, 2)}, ${pClause(locAnova.interaction.p)}, eta2 = ${fmt(locAnova.interaction.etaSquared, 4)}`);
console.log(`  Grand mean: ${fmt(locAnova.grandMean, 1)}`);
console.log('  Cell means:');
for (const model of MODELS) {
  for (const cond of CONDITIONS) {
    const c = locAnova.cellMeans[cellKey(model, cond)];
    if (c) {
      console.log(`    ${model} | ${cond}: n=${c.n}, mean=${fmt(c.mean, 1)}, median=${fmt(c.median, 1)}, sd=${fmt(c.sd, 1)}`);
    }
  }
}
console.log();

// Technology adoption
console.log('='.repeat(80));
console.log('  Technology & Interaction Adoption (Chi-squared)');
console.log('='.repeat(80));
const techResults = testTechAdoption();
for (const [tech, res] of Object.entries(techResults)) {
  const sigModel = res.byModel.p < 0.05 ? '*' : '';
  const sigCond = res.byCondition.p < 0.05 ? '*' : '';
  console.log(`  ${tech}:`);
  console.log(`    By model: chi2(${res.byModel.df}) = ${fmt(res.byModel.chi2, 2)}, ${pClause(res.byModel.p)}${sigModel}, V = ${fmt(res.byModel.cramersV, 3)} | ${Object.entries(res.byModel.rates).map(([k, v]) => `${k}=${v}`).join(', ')}`);
  console.log(`    By condition: chi2(${res.byCondition.df}) = ${fmt(res.byCondition.chi2, 2)}, ${pClause(res.byCondition.p)}${sigCond}, V = ${fmt(res.byCondition.cramersV, 3)} | ${Object.entries(res.byCondition.rates).map(([k, v]) => `${k}=${v}`).join(', ')}`);
}
console.log();

// Background colors
console.log('='.repeat(80));
console.log('  Background Color Analysis');
console.log('='.repeat(80));
const bgResults = testBackgroundColors();
console.log('  Per cell:');
for (const model of MODELS) {
  for (const cond of CONDITIONS) {
    const c = bgResults.perCell[cellKey(model, cond)];
    console.log(`    ${model} | ${cond}: dark=${c.dark}, light=${c.light}, mid=${c.mid}, unknown=${c.unknown}`);
  }
}
if (bgResults.modelDarkChi2) {
  console.log(`  Dark by model: chi2(${bgResults.modelDarkChi2.df}) = ${fmt(bgResults.modelDarkChi2.chi2, 2)}, ${pClause(bgResults.modelDarkChi2.p)}, V = ${fmt(bgResults.modelDarkChi2.cramersV, 3)}`);
}
if (bgResults.condDarkChi2) {
  console.log(`  Dark by condition: chi2(${bgResults.condDarkChi2.df}) = ${fmt(bgResults.condDarkChi2.chi2, 2)}, ${pClause(bgResults.condDarkChi2.p)}, V = ${fmt(bgResults.condDarkChi2.cramersV, 3)}`);
}
console.log('  Top backgrounds per cell:');
for (const model of MODELS) {
  for (const cond of CONDITIONS) {
    console.log(`    ${model} | ${cond}: ${bgResults.topPerCell[cellKey(model, cond)].join('; ')}`);
  }
}
console.log();

// Cross-batch comparison
console.log('='.repeat(80));
console.log('  Cross-Batch Comparison');
console.log('='.repeat(80));
const crossBatch = crossBatchComparison();
console.log('  Canvas 2D rates across batches:');
console.log(`    Batch 1: ${crossBatch.canvas2d.batch1.rate} (n=${crossBatch.canvas2d.batch1.n})`);
console.log(`    Batch 2 Cond A (control): ${crossBatch.canvas2d.batch2_condA.rate} (n=${crossBatch.canvas2d.batch2_condA.n})`);
console.log(`    Batch 2 Cond E (iteration): ${crossBatch.canvas2d.batch2_condE.rate} (n=${crossBatch.canvas2d.batch2_condE.n})`);
console.log(`    Batch 3 Control-Sterile: ${crossBatch.canvas2d.batch3_controlSterile.rate} (n=${crossBatch.canvas2d.batch3_controlSterile.n})`);
console.log(`    Batch 3 Forced-Iteration: ${crossBatch.canvas2d.batch3_forcedIteration.rate} (n=${crossBatch.canvas2d.batch3_forcedIteration.n})`);
console.log();
const cmpCS = crossBatch.canvas2d.comparison_B3CS_vs_B2A;
console.log(`  B3 Control-Sterile vs B2 Cond A: z=${fmt(cmpCS.z, 3)}, ${pClause(cmpCS.p)}`);
console.log(`    ${cmpCS.interpretation}`);
const cmpFI = crossBatch.canvas2d.comparison_B3FI_vs_B2E;
console.log(`  B3 Forced-Iteration vs B2 Cond E: z=${fmt(cmpFI.z, 3)}, ${pClause(cmpFI.p)}`);
console.log(`    ${cmpFI.interpretation}`);
console.log();
console.log('  Title entropy across batches:');
for (const model of MODELS) {
  const d = crossBatch.titleEntropy.deltas[model];
  console.log(`    ${model}: B2=${fmt(d.b2, 3)}, B3=${fmt(d.b3, 3)}, delta=${fmt(d.delta, 3)} (${d.direction})`);
}
console.log();

// =========================================================================
// Build JSON output
// =========================================================================

const jsonOutput = {
  generated: new Date().toISOString(),
  scope: 'batch-003-statistics',
  batchVersion: 3,
  prngSeed: SEED,
  permutationIterations: PERMUTATION_ITERATIONS,
  permutationResolution: PERMUTATION_RESOLUTION,
  design: {
    models: MODELS,
    conditions: CONDITIONS,
    cellCounts: Object.fromEntries(
      MODELS.flatMap((m) => CONDITIONS.map((c) => [cellKey(m, c), getCell(m, c).count])),
    ),
    totalExhibits: summary.totalExhibits,
  },
  primaryHypotheses: {
    H1_modelXCanvas2D: h1,
    H2_conditionXCanvas2D: h2,
    H3_directionalCanvas2D: h3,
    H4_titleEntropyByModel: h4,
    H5_iterationEntropy: h5,
  },
  secondaryOutcomes: {
    loc_twoWayANOVA: locAnova,
    technologyAdoption: techResults,
    backgroundColors: bgResults,
  },
  crossBatchComparison: crossBatch,
  methods: {
    backgroundClassification: {
      darkThresholdLuminance: 50,
      lightThresholdLuminance: 200,
      rule: 'Parse hex colors from summary, classify by weighted luminance (0.299R + 0.587G + 0.114B). CSS variables and gradients classified as unknown.',
    },
    permutationTests: {
      iterations: PERMUTATION_ITERATIONS,
      addOneCorrection: true,
      independentSeedPerTest: true,
      minimumReportablePValue: PERMUTATION_RESOLUTION,
    },
    confidenceIntervals: {
      method: 'Wilson score interval',
      level: 0.95,
    },
    anova: {
      method: 'Type I sequential sums of squares',
      sdCorrection: 'Bessel-corrected (n-1)',
    },
  },
};

mkdirSync(resolve(ROOT, '.batch/analysis'), { recursive: true });
writeFileSync(JSON_OUTPUT, JSON.stringify(jsonOutput, null, 2));
console.log('='.repeat(80));
console.log(`Wrote ${JSON_OUTPUT}`);
console.log('Done.');
