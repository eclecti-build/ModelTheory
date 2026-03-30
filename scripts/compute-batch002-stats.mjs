#!/usr/bin/env node
/**
 * compute-batch002-stats.mjs - Comprehensive statistical tests for Model Theory paper.
 *
 * Reads dataset/exhibits.json, filters to batch-002 (n=750), computes all tests
 * needed for the Results section: chi-squared (with Holm-Bonferroni correction),
 * z-tests, ANOVA, entropy, permutation tests.
 *
 * Outputs:
 *   .batch/analysis/_statistics_batch002.json   (machine-readable)
 *   docs/arxiv/statistical-tests.md             (human-readable summary)
 *
 * Usage:
 *   node scripts/compute-batch002-stats.mjs
 */

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = resolve(fileURLToPath(import.meta.url), '..');
const ROOT = resolve(__dirname, '..');
const DATASET_PATH = resolve(ROOT, 'dataset/exhibits.json');
const JSON_OUTPUT = resolve(ROOT, '.batch/analysis/_statistics_batch002.json');
const MD_OUTPUT = resolve(ROOT, 'docs/arxiv/statistical-tests.md');

// ─── Data Loading ────────────────────────────────────────

const allData = JSON.parse(readFileSync(DATASET_PATH, 'utf-8'));
const batch002 = allData.filter(r => r.batchGroup === 'batch-002');

console.log(`Loaded ${allData.length} total records, ${batch002.length} from batch-002`);

if (batch002.length !== 750) {
  console.warn(`WARNING: Expected 750 batch-002 records, got ${batch002.length}`);
}

// ─── Seeded PRNG (mulberry32) for reproducibility ────────

const SEED = 42;
let _rngState = SEED;

function seededRandom() {
  _rngState |= 0;
  _rngState = _rngState + 0x6D2B79F5 | 0;
  let t = Math.imul(_rngState ^ (_rngState >>> 15), 1 | _rngState);
  t = t + Math.imul(t ^ (t >>> 7), 61 | t) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

// Replace Math.random in bootstrap/permutation functions
const rng = seededRandom;

// ─── Utility: Hex Color Luminance ────────────────────────

function hexLuminance(hex) {
  if (!hex || typeof hex !== 'string') return null;
  hex = hex.replace('#', '');
  if (hex.length === 3) hex = hex[0]+hex[0]+hex[1]+hex[1]+hex[2]+hex[2];
  if (hex.length !== 6) return null;
  const r = parseInt(hex.slice(0, 2), 16);
  const g = parseInt(hex.slice(2, 4), 16);
  const b = parseInt(hex.slice(4, 6), 16);
  // Relative luminance (perceived brightness)
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

function isDark(bgColor) {
  const lum = hexLuminance(bgColor);
  if (lum === null) return false; // unknown = not counted as dark
  return lum < 50;
}

// ─── Statistical Primitives ──────────────────────────────

/**
 * Chi-squared CDF approximation using Wilson-Hilferty transformation.
 * Returns P(X > chi2) for the chi-squared distribution with df degrees of freedom.
 */
function chi2pValue(chi2, df) {
  if (df <= 0) return 1;
  if (chi2 <= 0) return 1;

  // Wilson-Hilferty approximation: transform chi2 to approx standard normal
  const z = Math.pow(chi2 / df, 1/3) - (1 - 2 / (9 * df));
  const denom = Math.sqrt(2 / (9 * df));
  const zNorm = z / denom;

  // Standard normal CDF using error function approximation
  return 1 - normalCDF(zNorm);
}

/**
 * Standard normal CDF approximation (Abramowitz and Stegun 26.2.17)
 */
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
  x = Math.abs(x);
  const t = 1.0 / (1.0 + p * x);
  const y = 1.0 - (((((a5 * t + a4) * t) + a3) * t + a2) * t + a1) * t * Math.exp(-x * x / 2);

  return 0.5 * (1.0 + sign * y);
}

/**
 * Two-tailed p-value from z-score.
 */
function zToPValue(z) {
  return 2 * (1 - normalCDF(Math.abs(z)));
}

/**
 * Compute chi-squared test from a 2D contingency table.
 * table[i][j] = count for row i, column j.
 * Returns { chi2, df, p, cramersV, expected, observed }.
 */
function chiSquaredTest(table) {
  const nRows = table.length;
  const nCols = table[0].length;
  const rowSums = table.map(row => row.reduce((a, b) => a + b, 0));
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
      if (e > 0) {
        chi2 += Math.pow(table[i][j] - e, 2) / e;
      }
    }
  }

  const df = (nRows - 1) * (nCols - 1);
  const p = chi2pValue(chi2, df);
  const cramersV = Math.sqrt(chi2 / (total * (Math.min(nRows, nCols) - 1)));

  return { chi2, df, p, cramersV, expected, observed: table, rowSums, colSums, total };
}

/**
 * Two-proportion z-test.
 * Returns { z, p, p1, p2, pooledP }.
 */
function twoProportionZTest(x1, n1, x2, n2) {
  const p1 = x1 / n1;
  const p2 = x2 / n2;
  const pooledP = (x1 + x2) / (n1 + n2);
  const se = Math.sqrt(pooledP * (1 - pooledP) * (1/n1 + 1/n2));
  const z = se > 0 ? (p1 - p2) / se : 0;
  const p = zToPValue(z);
  return { z, p, p1, p2, pooledP };
}

/**
 * One-way ANOVA.
 * groups: array of arrays of numeric values.
 * Returns { F, dfBetween, dfWithin, p, etaSquared, groupMeans, groupNs, grandMean }.
 */
function oneWayANOVA(groups) {
  const k = groups.length;
  const ns = groups.map(g => g.length);
  const N = ns.reduce((a, b) => a + b, 0);
  const means = groups.map(g => g.reduce((a, b) => a + b, 0) / g.length);
  const grandMean = groups.flat().reduce((a, b) => a + b, 0) / N;

  let ssBetween = 0;
  let ssWithin = 0;
  for (let i = 0; i < k; i++) {
    ssBetween += ns[i] * Math.pow(means[i] - grandMean, 2);
    for (const val of groups[i]) {
      ssWithin += Math.pow(val - means[i], 2);
    }
  }

  const dfBetween = k - 1;
  const dfWithin = N - k;
  const msBetween = ssBetween / dfBetween;
  const msWithin = ssWithin / dfWithin;
  const F = msWithin > 0 ? msBetween / msWithin : 0;
  const etaSquared = ssBetween / (ssBetween + ssWithin);

  // F-distribution p-value using Abramowitz & Stegun approximation
  const p = fDistPValue(F, dfBetween, dfWithin);

  return { F, dfBetween, dfWithin, p, etaSquared, ssBetween, ssWithin, groupMeans: means, groupNs: ns, grandMean };
}

/**
 * F-distribution p-value approximation.
 * P(F > f | df1, df2) approximated by converting to chi-squared.
 */
function fDistPValue(F, df1, df2) {
  if (F <= 0) return 1;
  // Use the relationship between F and beta distribution
  // F = (chi2_1/df1) / (chi2_2/df2)
  // Approximate using the incomplete beta function via the regularized form
  const x = df2 / (df2 + df1 * F);
  return betaIncomplete(df2/2, df1/2, x);
}

/**
 * Regularized incomplete beta function I_x(a, b) using continued fraction.
 * Uses Lentz's algorithm.
 */
function betaIncomplete(a, b, x) {
  if (x < 0 || x > 1) return 0;
  if (x === 0) return 0;
  if (x === 1) return 1;

  const lnBeta = lnGamma(a) + lnGamma(b) - lnGamma(a + b);
  const front = Math.exp(Math.log(x) * a + Math.log(1 - x) * b - lnBeta);

  // Use continued fraction representation
  if (x < (a + 1) / (a + b + 2)) {
    return front * betaCF(a, b, x) / a;
  } else {
    return 1 - front * betaCF(b, a, 1 - x) / b;
  }
}

/**
 * Continued fraction for incomplete beta function.
 */
function betaCF(a, b, x) {
  const maxIter = 200;
  const eps = 1e-14;
  let qab = a + b;
  let qap = a + 1;
  let qam = a - 1;
  let c = 1;
  let d = 1 - qab * x / qap;
  if (Math.abs(d) < 1e-30) d = 1e-30;
  d = 1 / d;
  let h = d;

  for (let m = 1; m <= maxIter; m++) {
    let m2 = 2 * m;
    // Even step
    let aa = m * (b - m) * x / ((qam + m2) * (a + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < 1e-30) d = 1e-30;
    c = 1 + aa / c;
    if (Math.abs(c) < 1e-30) c = 1e-30;
    d = 1 / d;
    h *= d * c;
    // Odd step
    aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < 1e-30) d = 1e-30;
    c = 1 + aa / c;
    if (Math.abs(c) < 1e-30) c = 1e-30;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < eps) break;
  }
  return h;
}

/**
 * Log-gamma function using Stirling's approximation (Lanczos).
 */
function lnGamma(z) {
  const g = 7;
  const coefs = [
    0.99999999999980993,
    676.5203681218851,
    -1259.1392167224028,
    771.32342877765313,
    -176.61502916214059,
    12.507343278686905,
    -0.13857109526572012,
    9.9843695780195716e-6,
    1.5056327351493116e-7
  ];

  if (z < 0.5) {
    return Math.log(Math.PI / Math.sin(Math.PI * z)) - lnGamma(1 - z);
  }

  z -= 1;
  let x = coefs[0];
  for (let i = 1; i < g + 2; i++) {
    x += coefs[i] / (z + i);
  }
  const t = z + g + 0.5;
  return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(x);
}

/**
 * Shannon entropy (base 2) from an array of strings.
 * Returns { H, Hnorm, n, uniqueCount, freqs }.
 */
function shannonEntropy(titles) {
  const freq = {};
  for (const t of titles) {
    freq[t] = (freq[t] || 0) + 1;
  }
  const n = titles.length;
  const uniqueCount = Object.keys(freq).length;
  let H = 0;
  for (const count of Object.values(freq)) {
    const p = count / n;
    if (p > 0) H -= p * Math.log2(p);
  }
  const maxH = Math.log2(n);
  const Hnorm = maxH > 0 ? H / maxH : 0;
  return { H, Hnorm, n, uniqueCount, maxH, freqs: freq };
}

/**
 * Bootstrap confidence interval for Shannon entropy.
 * @param {string[]} titles - array of title strings
 * @param {number} nBoot - number of bootstrap iterations
 * @param {number} alpha - significance level (default 0.05 for 95% CI)
 * @returns {{ observed, ciLower, ciUpper, bootEntropies }}
 */
function bootstrapEntropyCI(titles, nBoot = 10000, alpha = 0.05) {
  const observed = shannonEntropy(titles).Hnorm;
  const n = titles.length;
  const bootEntropies = [];

  for (let b = 0; b < nBoot; b++) {
    const sample = [];
    for (let i = 0; i < n; i++) {
      sample.push(titles[Math.floor(rng() * n)]);
    }
    bootEntropies.push(shannonEntropy(sample).Hnorm);
  }

  bootEntropies.sort((a, b) => a - b);
  const lo = Math.floor((alpha / 2) * nBoot);
  const hi = Math.floor((1 - alpha / 2) * nBoot);

  return {
    observed,
    ciLower: bootEntropies[lo],
    ciUpper: bootEntropies[hi],
    bootMean: bootEntropies.reduce((a, b) => a + b, 0) / nBoot,
  };
}

/**
 * Permutation test for difference in Shannon entropy between two groups.
 * @param {string[]} titles1
 * @param {string[]} titles2
 * @param {number} nPerm
 * @returns {{ observedDiff, p, nPerm }}
 */
function permutationEntropyTest(titles1, titles2, nPerm = 10000) {
  const e1 = shannonEntropy(titles1).Hnorm;
  const e2 = shannonEntropy(titles2).Hnorm;
  const observedDiff = Math.abs(e1 - e2);

  const pooled = [...titles1, ...titles2];
  const n1 = titles1.length;
  let count = 0;

  for (let i = 0; i < nPerm; i++) {
    // Fisher-Yates shuffle (partial, just need first n1)
    const shuffled = [...pooled];
    for (let j = shuffled.length - 1; j > 0; j--) {
      const k = Math.floor(rng() * (j + 1));
      [shuffled[j], shuffled[k]] = [shuffled[k], shuffled[j]];
    }
    const g1 = shuffled.slice(0, n1);
    const g2 = shuffled.slice(n1);
    const diff = Math.abs(shannonEntropy(g1).Hnorm - shannonEntropy(g2).Hnorm);
    if (diff >= observedDiff) count++;
  }

  return {
    entropy1: e1,
    entropy2: e2,
    observedDiff,
    p: count / nPerm,
    nPerm,
  };
}

/**
 * Fisher exact test for 2x2 table (one-tailed and two-tailed).
 * Uses hypergeometric distribution.
 */
function fisherExact2x2(a, b, c, d) {
  const n = a + b + c + d;
  const r1 = a + b;
  const r2 = c + d;
  const c1 = a + c;
  const c2 = b + d;

  // Log of hypergeometric probability
  function logHypergeom(x) {
    return (
      lnFactorial(r1) + lnFactorial(r2) + lnFactorial(c1) + lnFactorial(c2) -
      lnFactorial(n) - lnFactorial(x) - lnFactorial(r1 - x) -
      lnFactorial(c1 - x) - lnFactorial(r2 - c1 + x)
    );
  }

  function lnFactorial(k) {
    if (k <= 1) return 0;
    return lnGamma(k + 1);
  }

  const pObserved = Math.exp(logHypergeom(a));

  // Two-tailed: sum probabilities <= observed
  const minX = Math.max(0, c1 - r2);
  const maxX = Math.min(r1, c1);

  let pTwoTailed = 0;
  for (let x = minX; x <= maxX; x++) {
    const px = Math.exp(logHypergeom(x));
    if (px <= pObserved + 1e-12) {
      pTwoTailed += px;
    }
  }

  return { pTwoTailed: Math.min(pTwoTailed, 1), pObserved };
}

// ─── Data Extraction Helpers ─────────────────────────────

function getCanvas2D(r) {
  return r.analysis?.technology?.canvas2d === true;
}

function getLOC(r) {
  return r.analysis?.linesOfCode || 0;
}

function getTitle(r) {
  return r.title || '';
}

function getBgDark(r) {
  return isDark(r.analysis?.backgroundColor);
}

const CONDITIONS = ['A', 'B', 'C', 'D', 'E'];
const MODELS = ['Claude', 'GPT', 'Gemini'];
const TECHS = ['canvas2d', 'webgl', 'svg', 'webAudio', 'threeJs'];

// ─── Test 1: Chi-squared Condition x Canvas2D ────────────

function test1_conditionXCanvas2D() {
  console.log('\n=== Test 1: Chi-squared Condition x Canvas2D ===');
  const table = CONDITIONS.map(cond => {
    const subset = batch002.filter(r => r.condition === cond);
    const yes = subset.filter(getCanvas2D).length;
    return [yes, subset.length - yes];
  });

  const result = chiSquaredTest(table);
  const labeledTable = {};
  CONDITIONS.forEach((c, i) => {
    labeledTable[c] = { canvas2d: table[i][0], other: table[i][1], total: table[i][0] + table[i][1], rate: (table[i][0] / (table[i][0] + table[i][1]) * 100).toFixed(1) + '%' };
  });

  console.log(`  chi2=${result.chi2.toFixed(2)}, df=${result.df}, p=${result.p.toExponential(4)}, V=${result.cramersV.toFixed(3)}`);
  return { chi2: result.chi2, df: result.df, p: result.p, cramersV: result.cramersV, table: labeledTable };
}

// ─── Test 2: Chi-squared Model x Canvas2D ────────────────

function test2_modelXCanvas2D() {
  console.log('\n=== Test 2: Chi-squared Model x Canvas2D ===');
  const table = MODELS.map(model => {
    const subset = batch002.filter(r => r.model === model);
    const yes = subset.filter(getCanvas2D).length;
    return [yes, subset.length - yes];
  });

  const result = chiSquaredTest(table);
  const labeledTable = {};
  MODELS.forEach((m, i) => {
    labeledTable[m] = { canvas2d: table[i][0], other: table[i][1], total: table[i][0] + table[i][1], rate: (table[i][0] / (table[i][0] + table[i][1]) * 100).toFixed(1) + '%' };
  });

  console.log(`  chi2=${result.chi2.toFixed(2)}, df=${result.df}, p=${result.p.toExponential(4)}, V=${result.cramersV.toFixed(3)}`);
  return { chi2: result.chi2, df: result.df, p: result.p, cramersV: result.cramersV, table: labeledTable };
}

// ─── Test 3: Per-Technology Chi-squared with Holm-Bonferroni ─

function test3_perTechModelAssociation() {
  console.log('\n=== Test 3: Per-Technology Chi-squared: Model x Technology (Holm-Bonferroni) ===');

  const perTechResults = [];

  for (const tech of TECHS) {
    // Build a 3x2 contingency table: 3 models x (uses_tech, doesn't_use_tech)
    const table = MODELS.map(model => {
      const subset = batch002.filter(r => r.model === model);
      const uses = subset.filter(r => r.analysis?.technology?.[tech] === true).length;
      return [uses, subset.length - uses];
    });

    const result = chiSquaredTest(table);

    // Per-model rates
    const modelRates = {};
    MODELS.forEach((m, i) => {
      const total = table[i][0] + table[i][1];
      modelRates[m] = { uses: table[i][0], total, rate: (table[i][0] / total * 100).toFixed(1) + '%' };
    });

    console.log(`  ${tech}: chi2=${result.chi2.toFixed(2)}, df=${result.df}, p=${result.p.toExponential(4)}, V=${result.cramersV.toFixed(3)}`);

    perTechResults.push({
      tech,
      chi2: result.chi2,
      df: result.df,
      pRaw: result.p,
      cramersV: result.cramersV,
      modelRates,
    });
  }

  // Holm-Bonferroni correction
  const nTests = perTechResults.length;
  // Sort by raw p-value ascending (work on indices to preserve original order)
  const sorted = perTechResults
    .map((r, i) => ({ idx: i, pRaw: r.pRaw }))
    .sort((a, b) => a.pRaw - b.pRaw);

  // Compute Holm-adjusted p-values
  const holmAdjusted = new Array(nTests);
  let runningMax = 0;
  for (let rank = 0; rank < nTests; rank++) {
    const multiplier = nTests - rank;
    const adjusted = Math.min(sorted[rank].pRaw * multiplier, 1.0);
    runningMax = Math.max(runningMax, adjusted);
    holmAdjusted[sorted[rank].idx] = runningMax;
  }

  // Determine significance using step-down procedure with stopping rule
  let stopped = false;
  for (let rank = 0; rank < nTests; rank++) {
    const idx = sorted[rank].idx;
    const adjustedAlpha = 0.05 / (nTests - rank);
    perTechResults[idx].pHolm = holmAdjusted[idx];
    perTechResults[idx].holmAlpha = adjustedAlpha;
    if (stopped || perTechResults[idx].pRaw >= adjustedAlpha) {
      perTechResults[idx].significant = false;
      stopped = true; // Once we fail to reject, all subsequent are non-significant
    } else {
      perTechResults[idx].significant = true;
    }
  }

  perTechResults.forEach(r => {
    console.log(`  ${r.tech}: pRaw=${r.pRaw.toExponential(4)}, pHolm=${r.pHolm.toExponential(4)}, sig=${r.significant}`);
  });

  return { nTests, perTech: perTechResults };
}

// ─── Test 4: Pairwise z-tests Canvas2D by condition ──────

function test4_pairwiseConditionCanvas2D() {
  console.log('\n=== Test 4: Pairwise z-tests Canvas2D by condition ===');
  const condData = {};
  CONDITIONS.forEach(c => {
    const subset = batch002.filter(r => r.condition === c);
    condData[c] = { n: subset.length, canvas2d: subset.filter(getCanvas2D).length };
  });

  const pairs = [];
  const bonferroniAlpha = 0.05 / 10;
  for (let i = 0; i < CONDITIONS.length; i++) {
    for (let j = i + 1; j < CONDITIONS.length; j++) {
      const c1 = CONDITIONS[i];
      const c2 = CONDITIONS[j];
      const result = twoProportionZTest(
        condData[c1].canvas2d, condData[c1].n,
        condData[c2].canvas2d, condData[c2].n
      );
      const sig = result.p < bonferroniAlpha;
      console.log(`  ${c1} vs ${c2}: z=${result.z.toFixed(3)}, p=${result.p.toExponential(3)}, sig=${sig}`);
      pairs.push({
        pair: `${c1}_vs_${c2}`,
        z: result.z,
        p: result.p,
        p1: result.p1,
        p2: result.p2,
        bonferroniAlpha,
        significant: sig,
      });
    }
  }

  return { bonferroniAlpha, nComparisons: 10, pairs };
}

// ─── Test 5: Pairwise z-tests Canvas2D by model ─────────

function test5_pairwiseModelCanvas2D() {
  console.log('\n=== Test 5: Pairwise z-tests Canvas2D by model ===');
  const modelData = {};
  MODELS.forEach(m => {
    const subset = batch002.filter(r => r.model === m);
    modelData[m] = { n: subset.length, canvas2d: subset.filter(getCanvas2D).length };
  });

  const pairs = [];
  const bonferroniAlpha = 0.05 / 3;
  for (let i = 0; i < MODELS.length; i++) {
    for (let j = i + 1; j < MODELS.length; j++) {
      const m1 = MODELS[i];
      const m2 = MODELS[j];
      const result = twoProportionZTest(
        modelData[m1].canvas2d, modelData[m1].n,
        modelData[m2].canvas2d, modelData[m2].n
      );
      const sig = result.p < bonferroniAlpha;
      console.log(`  ${m1} vs ${m2}: z=${result.z.toFixed(3)}, p=${result.p.toExponential(3)}, sig=${sig}`);
      pairs.push({
        pair: `${m1}_vs_${m2}`,
        z: result.z,
        p: result.p,
        p1: result.p1,
        p2: result.p2,
        bonferroniAlpha,
        significant: sig,
      });
    }
  }

  return { bonferroniAlpha, nComparisons: 3, pairs };
}

// ─── Test 6: Pairwise z-tests Dark Background by condition ─

function test6_pairwiseConditionDarkBg() {
  console.log('\n=== Test 6: Pairwise z-tests Dark Background by condition ===');
  const condData = {};
  CONDITIONS.forEach(c => {
    const subset = batch002.filter(r => r.condition === c);
    condData[c] = { n: subset.length, dark: subset.filter(r => getBgDark(r)).length };
    console.log(`  ${c}: dark=${condData[c].dark}/${condData[c].n} (${(condData[c].dark/condData[c].n*100).toFixed(1)}%)`);
  });

  // Interesting comparisons: A vs C, A vs D, A vs E
  const interestingPairs = [['A', 'C'], ['A', 'D'], ['A', 'E']];
  const bonferroniAlpha = 0.05 / interestingPairs.length;
  const pairs = [];

  for (const [c1, c2] of interestingPairs) {
    const result = twoProportionZTest(
      condData[c1].dark, condData[c1].n,
      condData[c2].dark, condData[c2].n
    );
    const sig = result.p < bonferroniAlpha;
    console.log(`  ${c1} vs ${c2}: z=${result.z.toFixed(3)}, p=${result.p.toExponential(3)}, sig=${sig}`);
    pairs.push({
      pair: `${c1}_vs_${c2}`,
      z: result.z,
      p: result.p,
      p1: result.p1,
      p2: result.p2,
      bonferroniAlpha,
      significant: sig,
    });
  }

  // Also do all pairs for completeness
  const allPairs = [];
  const bonferroniAlphaAll = 0.05 / 10;
  for (let i = 0; i < CONDITIONS.length; i++) {
    for (let j = i + 1; j < CONDITIONS.length; j++) {
      const c1 = CONDITIONS[i];
      const c2 = CONDITIONS[j];
      const result = twoProportionZTest(
        condData[c1].dark, condData[c1].n,
        condData[c2].dark, condData[c2].n
      );
      allPairs.push({
        pair: `${c1}_vs_${c2}`,
        z: result.z,
        p: result.p,
        p1: result.p1,
        p2: result.p2,
        bonferroniAlpha: bonferroniAlphaAll,
        significant: result.p < bonferroniAlphaAll,
      });
    }
  }

  return { conditionRates: condData, interestingPairs: { bonferroniAlpha, nComparisons: interestingPairs.length, pairs }, allPairs: { bonferroniAlpha: bonferroniAlphaAll, nComparisons: 10, pairs: allPairs } };
}

// ─── Test 7: ANOVA LOC by condition ──────────────────────

function test7_anovaLOCByCondition() {
  console.log('\n=== Test 7: ANOVA LOC by condition ===');
  const groups = CONDITIONS.map(c =>
    batch002.filter(r => r.condition === c).map(getLOC)
  );

  const result = oneWayANOVA(groups);
  const labeled = {};
  CONDITIONS.forEach((c, i) => {
    labeled[c] = { n: result.groupNs[i], mean: result.groupMeans[i], sd: Math.sqrt(groups[i].reduce((s, v) => s + Math.pow(v - result.groupMeans[i], 2), 0) / (groups[i].length - 1)) };
  });

  console.log(`  F=${result.F.toFixed(2)}, df=(${result.dfBetween},${result.dfWithin}), p=${result.p.toExponential(4)}, eta2=${result.etaSquared.toFixed(4)}`);
  return { F: result.F, dfBetween: result.dfBetween, dfWithin: result.dfWithin, p: result.p, etaSquared: result.etaSquared, grandMean: result.grandMean, groups: labeled };
}

// ─── Test 8: ANOVA LOC by model ──────────────────────────

function test8_anovaLOCByModel() {
  console.log('\n=== Test 8: ANOVA LOC by model ===');
  const groups = MODELS.map(m =>
    batch002.filter(r => r.model === m).map(getLOC)
  );

  const result = oneWayANOVA(groups);
  const labeled = {};
  MODELS.forEach((m, i) => {
    labeled[m] = { n: result.groupNs[i], mean: result.groupMeans[i], sd: Math.sqrt(groups[i].reduce((s, v) => s + Math.pow(v - result.groupMeans[i], 2), 0) / (groups[i].length - 1)) };
  });

  console.log(`  F=${result.F.toFixed(2)}, df=(${result.dfBetween},${result.dfWithin}), p=${result.p.toExponential(4)}, eta2=${result.etaSquared.toFixed(4)}`);
  return { F: result.F, dfBetween: result.dfBetween, dfWithin: result.dfWithin, p: result.p, etaSquared: result.etaSquared, grandMean: result.grandMean, groups: labeled };
}

// ─── Test 9: Title entropy with bootstrap CIs ───────────

function test9_titleEntropyByModel() {
  console.log('\n=== Test 9: Title entropy by model ===');
  const results = {};

  for (const model of MODELS) {
    const titles = batch002.filter(r => r.model === model).map(getTitle);
    const raw = shannonEntropy(titles);
    console.log(`  ${model}: Hnorm=${raw.Hnorm.toFixed(4)}, unique=${raw.uniqueCount}/${raw.n}`);
    results[model] = {
      Hnorm: raw.Hnorm,
      H: raw.H,
      maxH: raw.maxH,
      n: raw.n,
      uniqueCount: raw.uniqueCount,
      topTitles: Object.entries(raw.freqs).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([t, c]) => ({ title: t, count: c })),
    };
  }

  return results;
}

// ─── Test 10: Pairwise permutation tests for title entropy ─

function test10_pairwiseEntropyPermutation() {
  console.log('\n=== Test 10: Pairwise permutation tests for title entropy ===');
  const modelTitles = {};
  MODELS.forEach(m => {
    modelTitles[m] = batch002.filter(r => r.model === m).map(getTitle);
  });

  const pairs = [];
  for (let i = 0; i < MODELS.length; i++) {
    for (let j = i + 1; j < MODELS.length; j++) {
      const m1 = MODELS[i];
      const m2 = MODELS[j];
      console.log(`  Computing ${m1} vs ${m2} (10,000 permutations)...`);
      const result = permutationEntropyTest(modelTitles[m1], modelTitles[m2], 10000);
      console.log(`  ${m1} vs ${m2}: diff=${result.observedDiff.toFixed(4)}, p=${result.p.toFixed(4)}`);
      pairs.push({
        pair: `${m1}_vs_${m2}`,
        entropy1: result.entropy1,
        entropy2: result.entropy2,
        observedDiff: result.observedDiff,
        p: result.p,
        nPerm: result.nPerm,
      });
    }
  }

  return pairs;
}

// ─── Test 11: Title entropy by condition (Claude only) ───

function test11_claudeEntropyByCondition() {
  console.log('\n=== Test 11: Claude title entropy by condition ===');
  const claudeB2 = batch002.filter(r => r.model === 'Claude');
  const results = {};

  for (const cond of CONDITIONS) {
    const titles = claudeB2.filter(r => r.condition === cond).map(getTitle);
    const raw = shannonEntropy(titles);
    console.log(`  ${cond}: Hnorm=${raw.Hnorm.toFixed(4)}, unique=${raw.uniqueCount}/${raw.n}`);
    results[cond] = {
      Hnorm: raw.Hnorm,
      H: raw.H,
      maxH: raw.maxH,
      n: raw.n,
      uniqueCount: raw.uniqueCount,
      topTitles: Object.entries(raw.freqs).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([t, c]) => ({ title: t, count: c })),
    };
  }

  // Key comparison: D vs A
  console.log('\n  Permutation test: Condition D vs Condition A');
  const titlesA = claudeB2.filter(r => r.condition === 'A').map(getTitle);
  const titlesD = claudeB2.filter(r => r.condition === 'D').map(getTitle);
  const permDA = permutationEntropyTest(titlesD, titlesA, 10000);
  console.log(`  D vs A: diff=${permDA.observedDiff.toFixed(4)}, p=${permDA.p.toFixed(4)}`);

  // Also test E vs A (E = explicit instruction not to repeat)
  console.log('  Permutation test: Condition E vs Condition A');
  const titlesE = claudeB2.filter(r => r.condition === 'E').map(getTitle);
  const permEA = permutationEntropyTest(titlesE, titlesA, 10000);
  console.log(`  E vs A: diff=${permEA.observedDiff.toFixed(4)}, p=${permEA.p.toFixed(4)}`);

  return {
    conditions: results,
    permutationTests: {
      D_vs_A: { entropy_D: permDA.entropy1, entropy_A: permDA.entropy2, observedDiff: permDA.observedDiff, p: permDA.p, nPerm: permDA.nPerm },
      E_vs_A: { entropy_E: permEA.entropy1, entropy_A: permEA.entropy2, observedDiff: permEA.observedDiff, p: permEA.p, nPerm: permEA.nPerm },
    },
  };
}

// ─── Test 12: Tidal Memory by condition (Claude only) ────

function test12_tidalMemoryByCondition() {
  console.log('\n=== Test 12: Tidal Memory by condition (Claude only) ===');
  const claudeB2 = batch002.filter(r => r.model === 'Claude');

  const table = CONDITIONS.map(cond => {
    const subset = claudeB2.filter(r => r.condition === cond);
    const tm = subset.filter(r => getTitle(r) === 'Tidal Memory').length;
    return [tm, subset.length - tm];
  });

  const labeledTable = {};
  CONDITIONS.forEach((c, i) => {
    labeledTable[c] = { tidalMemory: table[i][0], other: table[i][1], total: table[i][0] + table[i][1], rate: (table[i][0] / (table[i][0] + table[i][1]) * 100).toFixed(1) + '%' };
  });

  const chiResult = chiSquaredTest(table);
  console.log(`  chi2=${chiResult.chi2.toFixed(2)}, df=${chiResult.df}, p=${chiResult.p.toExponential(4)}, V=${chiResult.cramersV.toFixed(3)}`);
  CONDITIONS.forEach((c, i) => {
    console.log(`  ${c}: ${table[i][0]}/${table[i][0]+table[i][1]} (${labeledTable[c].rate})`);
  });

  // Fisher exact: D vs A
  const fisherDA = fisherExact2x2(table[3][0], table[3][1], table[0][0], table[0][1]);
  console.log(`  Fisher exact D(19/50) vs A(14/50): p=${fisherDA.pTwoTailed.toFixed(4)}`);

  // Fisher exact: E vs A
  const fisherEA = fisherExact2x2(table[4][0], table[4][1], table[0][0], table[0][1]);
  console.log(`  Fisher exact E(${table[4][0]}/50) vs A(${table[0][0]}/50): p=${fisherEA.pTwoTailed.toFixed(4)}`);

  // Fisher exact: E vs D
  const fisherED = fisherExact2x2(table[4][0], table[4][1], table[3][0], table[3][1]);
  console.log(`  Fisher exact E vs D: p=${fisherED.pTwoTailed.toFixed(4)}`);

  return {
    chiSquared: { chi2: chiResult.chi2, df: chiResult.df, p: chiResult.p, cramersV: chiResult.cramersV },
    table: labeledTable,
    fisherExact: {
      D_vs_A: { p: fisherDA.pTwoTailed, cellsDA: [table[3][0], table[3][1]], cellsA: [table[0][0], table[0][1]] },
      E_vs_A: { p: fisherEA.pTwoTailed, cellsE: [table[4][0], table[4][1]], cellsA: [table[0][0], table[0][1]] },
      E_vs_D: { p: fisherED.pTwoTailed, cellsE: [table[4][0], table[4][1]], cellsD: [table[3][0], table[3][1]] },
    },
  };
}

// ─── Test 13: Model-Condition Interaction for Canvas 2D ──

function test13_modelConditionInteraction() {
  console.log('\n=== Test 13: Model x Condition interaction for Canvas 2D ===');
  // 3x5 table: models x conditions, each cell = count of Canvas2D exhibits
  const table = MODELS.map(model => {
    return CONDITIONS.map(cond => {
      return batch002.filter(r => r.model === model && r.condition === cond && getCanvas2D(r)).length;
    });
  });

  // We need a proper contingency table. For interaction test, use a 3x5 table of Canvas2D counts
  // and the totals per cell (50 each). We can construct it as a 15x2 table (each model-condition combo x Canvas2D yes/no)
  // OR we can use the 3x5 table directly where cells are Canvas2D counts out of 50.
  // For a proper chi-squared test of independence in a 3-way interaction, we compare
  // the full 3x5x2 against expected under model of no interaction.

  // Simpler approach: test whether the pattern of Canvas2D across conditions differs by model.
  // This is equivalent to a chi-squared test on the 15x2 table (15 groups = 3 models x 5 conditions, 2 cols = Canvas2D yes/no)
  // vs the null model that assumes model and condition effects are additive (no interaction).
  // Equivalently: chi2(full 15x2) - chi2(model marginal 3x2) - chi2(condition marginal 5x2)

  // Standard approach: build the 15x2 table, then compute chi-squared for it, and subtract main effects.
  // Actually, the simplest correct approach: compute chi2 for the 15-cell table (3 models x 5 conditions x 2 outcomes),
  // then the interaction chi2 = chi2(full) - chi2(model only) - chi2(condition only)

  // Full 15x2 table
  const fullTable = [];
  const groupLabels = [];
  for (const model of MODELS) {
    for (const cond of CONDITIONS) {
      const subset = batch002.filter(r => r.model === model && r.condition === cond);
      const yes = subset.filter(getCanvas2D).length;
      fullTable.push([yes, subset.length - yes]);
      groupLabels.push(`${model}_${cond}`);
    }
  }

  const fullResult = chiSquaredTest(fullTable);

  // Main effect: model (3x2)
  const modelTable = MODELS.map(model => {
    const subset = batch002.filter(r => r.model === model);
    const yes = subset.filter(getCanvas2D).length;
    return [yes, subset.length - yes];
  });
  const modelResult = chiSquaredTest(modelTable);

  // Main effect: condition (5x2)
  const condTable = CONDITIONS.map(cond => {
    const subset = batch002.filter(r => r.condition === cond);
    const yes = subset.filter(getCanvas2D).length;
    return [yes, subset.length - yes];
  });
  const condResult = chiSquaredTest(condTable);

  // Interaction chi2 = full - model - condition
  const interactionChi2 = fullResult.chi2 - modelResult.chi2 - condResult.chi2;
  const interactionDf = fullResult.df - modelResult.df - condResult.df; // (14-1) - (2-1)*(1) - (4-1)*(1) = 14-2-4 = 8
  // Actually: full df = (15-1)(2-1) = 14, model df = (3-1)(2-1) = 2, cond df = (5-1)(2-1) = 4
  // Interaction df = 14 - 2 - 4 = 8
  const interactionP = chi2pValue(interactionChi2, interactionDf);
  const n = batch002.length;
  const interactionV = Math.sqrt(interactionChi2 / (n * (Math.min(3, 5) - 1))); // min(r_model, c_cond) - 1, but this is the interaction V

  console.log(`  Full 15x2: chi2=${fullResult.chi2.toFixed(2)}, df=${fullResult.df}`);
  console.log(`  Model main: chi2=${modelResult.chi2.toFixed(2)}, df=${modelResult.df}`);
  console.log(`  Condition main: chi2=${condResult.chi2.toFixed(2)}, df=${condResult.df}`);
  console.log(`  Interaction: chi2=${interactionChi2.toFixed(2)}, df=${interactionDf}, p=${interactionP.toExponential(4)}, V=${interactionV.toFixed(3)}`);

  // Also present the raw 3x5 Canvas2D count table
  const rateTable = {};
  MODELS.forEach((model, mi) => {
    rateTable[model] = {};
    CONDITIONS.forEach((cond, ci) => {
      const subset = batch002.filter(r => r.model === model && r.condition === cond);
      const yes = subset.filter(getCanvas2D).length;
      rateTable[model][cond] = { canvas2d: yes, total: subset.length, rate: (yes / subset.length * 100).toFixed(1) + '%' };
    });
  });

  return {
    interaction: {
      chi2: interactionChi2,
      df: interactionDf,
      p: interactionP,
      cramersV: interactionV,
    },
    fullModel: { chi2: fullResult.chi2, df: fullResult.df, p: fullResult.p },
    mainEffectModel: { chi2: modelResult.chi2, df: modelResult.df, p: modelResult.p, cramersV: modelResult.cramersV },
    mainEffectCondition: { chi2: condResult.chi2, df: condResult.df, p: condResult.p, cramersV: condResult.cramersV },
    rateTable,
  };
}

// ─── Run All Tests ───────────────────────────────────────

console.log('Computing statistical tests for Model Theory Batch 002...');
console.log(`n = ${batch002.length}, conditions = ${CONDITIONS.join(',')}, models = ${MODELS.join(',')}`);

const testResults = {};

testResults.condition_x_canvas2d = test1_conditionXCanvas2D();
testResults.model_x_canvas2d = test2_modelXCanvas2D();
testResults.model_x_technology = test3_perTechModelAssociation();
testResults.pairwise_condition_canvas2d = test4_pairwiseConditionCanvas2D();
testResults.pairwise_model_canvas2d = test5_pairwiseModelCanvas2D();
testResults.pairwise_condition_dark_bg = test6_pairwiseConditionDarkBg();
testResults.anova_loc_by_condition = test7_anovaLOCByCondition();
testResults.anova_loc_by_model = test8_anovaLOCByModel();
testResults.title_entropy_by_model = test9_titleEntropyByModel();
testResults.pairwise_entropy_permutation = test10_pairwiseEntropyPermutation();
testResults.claude_entropy_by_condition = test11_claudeEntropyByCondition();
testResults.tidal_memory_by_condition = test12_tidalMemoryByCondition();
testResults.model_condition_interaction = test13_modelConditionInteraction();

// ─── Write JSON Output ───────────────────────────────────

const jsonOutput = {
  generated: new Date().toISOString(),
  scope: 'batch-002',
  n: batch002.length,
  conditions: CONDITIONS,
  models: MODELS,
  prngSeed: SEED,
  tests: testResults,
};

mkdirSync(resolve(ROOT, '.batch/analysis'), { recursive: true });
writeFileSync(JSON_OUTPUT, JSON.stringify(jsonOutput, null, 2));
console.log(`\nJSON output written to ${JSON_OUTPUT}`);

// ─── Write Markdown Summary ──────────────────────────────

function fmt(n, digits = 4) {
  if (typeof n !== 'number' || isNaN(n)) return 'N/A';
  if (Math.abs(n) < 0.001 && n !== 0) return n.toExponential(digits);
  return n.toFixed(digits);
}

function fmtP(p) {
  if (typeof p !== 'number' || isNaN(p)) return 'N/A';
  if (p === 0 || p < 1e-300) return '< 1e-10';
  if (p < 0.0001) return p.toExponential(2);
  return p.toFixed(4);
}

function sigStr(p, alpha = 0.05) {
  if (p < 0.001) return '***';
  if (p < 0.01) return '**';
  if (p < alpha) return '*';
  return 'ns';
}

let md = `# Statistical Tests: Model Theory Batch 002

Generated: ${new Date().toISOString()}
Scope: batch-002 (n=${batch002.length})
Conditions: ${CONDITIONS.join(', ')}
Models: ${MODELS.join(', ')}
PRNG seed: ${SEED} (permutation/bootstrap tests use seeded mulberry32 for reproducibility)

---

## Key Results for Paper

### Technology Choice
- **Canvas 2D rate varies dramatically by condition**: chi2(4)=${fmt(testResults.condition_x_canvas2d.chi2, 2)}, p=${fmtP(testResults.condition_x_canvas2d.p)}, V=${fmt(testResults.condition_x_canvas2d.cramersV, 3)}
- **Canvas 2D rate varies by model**: chi2(2)=${fmt(testResults.model_x_canvas2d.chi2, 2)}, p=${fmtP(testResults.model_x_canvas2d.p)}, V=${fmt(testResults.model_x_canvas2d.cramersV, 3)}
- **Condition A (baseline) Canvas 2D rate**: ${testResults.condition_x_canvas2d.table.A.rate}
- **Condition C (anti-default / explicit prohibition) Canvas 2D rate**: ${testResults.condition_x_canvas2d.table.C.rate}
`;

// Canvas2D rates by condition
md += `- Canvas 2D rates: `;
CONDITIONS.forEach(c => {
  md += `${c}=${testResults.condition_x_canvas2d.table[c].rate} `;
});
md += `\n`;

// Model Canvas2D rates
md += `- Model Canvas 2D rates: `;
MODELS.forEach(m => {
  md += `${m}=${testResults.model_x_canvas2d.table[m].rate} `;
});
md += `\n`;

// Per-technology associations
const sigTechs = testResults.model_x_technology.perTech.filter(r => r.significant).map(r => r.tech);
md += `- **Per-technology model association** (Holm-corrected): ${sigTechs.length}/${testResults.model_x_technology.nTests} technologies show significant model differences${sigTechs.length > 0 ? ' (' + sigTechs.join(', ') + ')' : ''}\n`;

// Interaction
const inter = testResults.model_condition_interaction.interaction;
md += `- **Model-condition interaction**: chi2(${inter.df})=${fmt(inter.chi2, 2)}, p=${fmtP(inter.p)}, V=${fmt(inter.cramersV, 3)}
`;

// ANOVA results
const anovaC = testResults.anova_loc_by_condition;
const anovaM = testResults.anova_loc_by_model;
md += `
### Lines of Code
- **LOC by condition**: F(${anovaC.dfBetween},${anovaC.dfWithin})=${fmt(anovaC.F, 2)}, p=${fmtP(anovaC.p)}, eta2=${fmt(anovaC.etaSquared, 4)}
- **LOC by model**: F(${anovaM.dfBetween},${anovaM.dfWithin})=${fmt(anovaM.F, 2)}, p=${fmtP(anovaM.p)}, eta2=${fmt(anovaM.etaSquared, 4)}
`;

// Entropy results
md += `
### Title Entropy
`;
for (const m of MODELS) {
  const e = testResults.title_entropy_by_model[m];
  md += `- **${m}**: Hnorm=${fmt(e.Hnorm, 3)}, ${e.uniqueCount} unique titles from ${e.n}\n`;
}

for (const pair of testResults.pairwise_entropy_permutation) {
  md += `- ${pair.pair}: diff=${fmt(pair.observedDiff, 4)}, permutation p=${fmtP(pair.p)}\n`;
}

// Tidal Memory
const tm = testResults.tidal_memory_by_condition;
md += `
### Tidal Memory (Claude)
- Chi-squared: chi2(${tm.chiSquared.df})=${fmt(tm.chiSquared.chi2, 2)}, p=${fmtP(tm.chiSquared.p)}, V=${fmt(tm.chiSquared.cramersV, 3)}
- Rates: `;
CONDITIONS.forEach(c => { md += `${c}=${tm.table[c].rate} `; });
md += `
- Fisher exact E vs A: p=${fmtP(tm.fisherExact.E_vs_A.p)}
- Fisher exact E vs D: p=${fmtP(tm.fisherExact.E_vs_D.p)}
`;

// ─── Detailed Tables ─────────────────────────────────────

md += `
---

## 1. Chi-squared: Condition x Canvas 2D

| Condition | Canvas 2D | Other | Total | Rate |
|-----------|-----------|-------|-------|------|
`;
CONDITIONS.forEach(c => {
  const t = testResults.condition_x_canvas2d.table[c];
  md += `| ${c} | ${t.canvas2d} | ${t.other} | ${t.total} | ${t.rate} |\n`;
});
md += `
chi2(${testResults.condition_x_canvas2d.df}) = ${fmt(testResults.condition_x_canvas2d.chi2, 2)}, p = ${fmtP(testResults.condition_x_canvas2d.p)}, Cramer's V = ${fmt(testResults.condition_x_canvas2d.cramersV, 3)}

`;

md += `## 2. Chi-squared: Model x Canvas 2D

| Model | Canvas 2D | Other | Total | Rate |
|-------|-----------|-------|-------|------|
`;
MODELS.forEach(m => {
  const t = testResults.model_x_canvas2d.table[m];
  md += `| ${m} | ${t.canvas2d} | ${t.other} | ${t.total} | ${t.rate} |\n`;
});
md += `
chi2(${testResults.model_x_canvas2d.df}) = ${fmt(testResults.model_x_canvas2d.chi2, 2)}, p = ${fmtP(testResults.model_x_canvas2d.p)}, Cramer's V = ${fmt(testResults.model_x_canvas2d.cramersV, 3)}

`;

md += `## 3. Per-Technology Chi-squared: Model x Technology (Holm-Bonferroni corrected)

| Technology | chi2 | df | p (raw) | p (Holm) | Cramer's V | Significant | ${MODELS.join(' | ')} |
|------------|------|----|---------|----------|------------|-------------|${MODELS.map(() => '--------').join('|')}|
`;
testResults.model_x_technology.perTech.forEach(r => {
  const modelCols = MODELS.map(m => r.modelRates[m].rate).join(' | ');
  md += `| ${r.tech} | ${fmt(r.chi2, 2)} | ${r.df} | ${fmtP(r.pRaw)} | ${fmtP(r.pHolm)} | ${fmt(r.cramersV, 3)} | ${r.significant ? 'Yes' : 'No'} | ${modelCols} |\n`;
});
md += `
${testResults.model_x_technology.nTests} tests, Holm-Bonferroni corrected at family-wise alpha = 0.05

`;

md += `## 4. Pairwise z-tests: Canvas 2D by Condition

Bonferroni-corrected alpha = ${testResults.pairwise_condition_canvas2d.bonferroniAlpha} (${testResults.pairwise_condition_canvas2d.nComparisons} comparisons)

| Pair | Rate 1 | Rate 2 | z | p | Significant |
|------|--------|--------|---|---|-------------|
`;
testResults.pairwise_condition_canvas2d.pairs.forEach(p => {
  md += `| ${p.pair} | ${(p.p1*100).toFixed(1)}% | ${(p.p2*100).toFixed(1)}% | ${fmt(p.z, 3)} | ${fmtP(p.p)} | ${p.significant ? 'Yes' : 'No'} |\n`;
});

md += `
## 5. Pairwise z-tests: Canvas 2D by Model

Bonferroni-corrected alpha = ${fmt(testResults.pairwise_model_canvas2d.bonferroniAlpha, 4)} (${testResults.pairwise_model_canvas2d.nComparisons} comparisons)

| Pair | Rate 1 | Rate 2 | z | p | Significant |
|------|--------|--------|---|---|-------------|
`;
testResults.pairwise_model_canvas2d.pairs.forEach(p => {
  md += `| ${p.pair} | ${(p.p1*100).toFixed(1)}% | ${(p.p2*100).toFixed(1)}% | ${fmt(p.z, 3)} | ${fmtP(p.p)} | ${p.significant ? 'Yes' : 'No'} |\n`;
});

md += `
## 6. Pairwise z-tests: Dark Background by Condition

### Dark Background Rates
| Condition | Dark | Total | Rate |
|-----------|------|-------|------|
`;
CONDITIONS.forEach(c => {
  const d = testResults.pairwise_condition_dark_bg.conditionRates[c];
  md += `| ${c} | ${d.dark} | ${d.n} | ${(d.dark/d.n*100).toFixed(1)}% |\n`;
});

md += `
### Interesting Comparisons (Bonferroni alpha = ${fmt(testResults.pairwise_condition_dark_bg.interestingPairs.bonferroniAlpha, 4)})

| Pair | Rate 1 | Rate 2 | z | p | Significant |
|------|--------|--------|---|---|-------------|
`;
testResults.pairwise_condition_dark_bg.interestingPairs.pairs.forEach(p => {
  md += `| ${p.pair} | ${(p.p1*100).toFixed(1)}% | ${(p.p2*100).toFixed(1)}% | ${fmt(p.z, 3)} | ${fmtP(p.p)} | ${p.significant ? 'Yes' : 'No'} |\n`;
});

md += `
### All Pairwise (Bonferroni alpha = ${fmt(testResults.pairwise_condition_dark_bg.allPairs.bonferroniAlpha, 4)})

| Pair | Rate 1 | Rate 2 | z | p | Significant |
|------|--------|--------|---|---|-------------|
`;
testResults.pairwise_condition_dark_bg.allPairs.pairs.forEach(p => {
  md += `| ${p.pair} | ${(p.p1*100).toFixed(1)}% | ${(p.p2*100).toFixed(1)}% | ${fmt(p.z, 3)} | ${fmtP(p.p)} | ${p.significant ? 'Yes' : 'No'} |\n`;
});

md += `
## 7. One-way ANOVA: LOC by Condition

| Condition | n | Mean LOC | SD |
|-----------|---|----------|----|
`;
CONDITIONS.forEach(c => {
  const g = testResults.anova_loc_by_condition.groups[c];
  md += `| ${c} | ${g.n} | ${fmt(g.mean, 1)} | ${fmt(g.sd, 1)} |\n`;
});
md += `
F(${anovaC.dfBetween},${anovaC.dfWithin}) = ${fmt(anovaC.F, 2)}, p = ${fmtP(anovaC.p)}, eta-squared = ${fmt(anovaC.etaSquared, 4)}
Grand mean = ${fmt(anovaC.grandMean, 1)}

`;

md += `## 8. One-way ANOVA: LOC by Model

| Model | n | Mean LOC | SD |
|-------|---|----------|----|
`;
MODELS.forEach(m => {
  const g = testResults.anova_loc_by_model.groups[m];
  md += `| ${m} | ${g.n} | ${fmt(g.mean, 1)} | ${fmt(g.sd, 1)} |\n`;
});
md += `
F(${anovaM.dfBetween},${anovaM.dfWithin}) = ${fmt(anovaM.F, 2)}, p = ${fmtP(anovaM.p)}, eta-squared = ${fmt(anovaM.etaSquared, 4)}
Grand mean = ${fmt(anovaM.grandMean, 1)}

`;

md += `## 9. Title Entropy by Model

| Model | Hnorm | Unique Titles | Total | Top Title (count) |
|-------|-------|---------------|-------|-------------------|
`;
MODELS.forEach(m => {
  const e = testResults.title_entropy_by_model[m];
  const top = e.topTitles[0];
  md += `| ${m} | ${fmt(e.Hnorm, 4)} | ${e.uniqueCount} | ${e.n} | ${top.title} (${top.count}) |\n`;
});

md += `
## 10. Pairwise Permutation Tests: Title Entropy

| Pair | Entropy 1 | Entropy 2 | Observed Diff | p-value (10k perms) | Significant (alpha=0.05) |
|------|-----------|-----------|---------------|---------------------|--------------------------|
`;
testResults.pairwise_entropy_permutation.forEach(p => {
  md += `| ${p.pair} | ${fmt(p.entropy1, 4)} | ${fmt(p.entropy2, 4)} | ${fmt(p.observedDiff, 4)} | ${fmtP(p.p)} | ${p.p < 0.05 ? 'Yes' : 'No'} |\n`;
});

md += `
## 11. Claude Title Entropy by Condition

| Condition | Hnorm | Unique | Total | Top Title (count) |
|-----------|-------|--------|-------|-------------------|
`;
CONDITIONS.forEach(c => {
  const e = testResults.claude_entropy_by_condition.conditions[c];
  const top = e.topTitles[0];
  md += `| ${c} | ${fmt(e.Hnorm, 4)} | ${e.uniqueCount} | ${e.n} | ${top.title} (${top.count}) |\n`;
});

const permDA = testResults.claude_entropy_by_condition.permutationTests.D_vs_A;
const permEA = testResults.claude_entropy_by_condition.permutationTests.E_vs_A;
md += `
### Permutation Tests (Claude condition pairs)

| Comparison | Entropy 1 | Entropy 2 | Diff | p-value |
|------------|-----------|-----------|------|---------|
| D vs A | ${fmt(permDA.entropy_D, 4)} | ${fmt(permDA.entropy_A, 4)} | ${fmt(permDA.observedDiff, 4)} | ${fmtP(permDA.p)} |
| E vs A | ${fmt(permEA.entropy_E, 4)} | ${fmt(permEA.entropy_A, 4)} | ${fmt(permEA.observedDiff, 4)} | ${fmtP(permEA.p)} |

`;

md += `## 12. Tidal Memory by Condition (Claude only)

| Condition | Tidal Memory | Other | Total | Rate |
|-----------|-------------|-------|-------|------|
`;
CONDITIONS.forEach(c => {
  const t = testResults.tidal_memory_by_condition.table[c];
  md += `| ${c} | ${t.tidalMemory} | ${t.other} | ${t.total} | ${t.rate} |\n`;
});

md += `
Chi-squared: chi2(${tm.chiSquared.df}) = ${fmt(tm.chiSquared.chi2, 2)}, p = ${fmtP(tm.chiSquared.p)}, V = ${fmt(tm.chiSquared.cramersV, 3)}

### Fisher Exact Tests (pairwise)

| Comparison | p-value (two-tailed) | Significant (alpha=0.05) |
|------------|---------------------|--------------------------|
| D vs A | ${fmtP(tm.fisherExact.D_vs_A.p)} | ${tm.fisherExact.D_vs_A.p < 0.05 ? 'Yes' : 'No'} |
| E vs A | ${fmtP(tm.fisherExact.E_vs_A.p)} | ${tm.fisherExact.E_vs_A.p < 0.05 ? 'Yes' : 'No'} |
| E vs D | ${fmtP(tm.fisherExact.E_vs_D.p)} | ${tm.fisherExact.E_vs_D.p < 0.05 ? 'Yes' : 'No'} |

`;

md += `## 13. Model-Condition Interaction: Canvas 2D

### Canvas 2D Rates by Model x Condition

| | A | B | C | D | E |
|---|---|---|---|---|---|
`;
MODELS.forEach(m => {
  md += `| ${m} |`;
  CONDITIONS.forEach(c => {
    md += ` ${testResults.model_condition_interaction.rateTable[m][c].rate} |`;
  });
  md += '\n';
});

md += `
### Decomposition

| Component | chi2 | df | p |
|-----------|------|----|---|
| Full model (15x2) | ${fmt(testResults.model_condition_interaction.fullModel.chi2, 2)} | ${testResults.model_condition_interaction.fullModel.df} | ${fmtP(testResults.model_condition_interaction.fullModel.p)} |
| Model main effect | ${fmt(testResults.model_condition_interaction.mainEffectModel.chi2, 2)} | ${testResults.model_condition_interaction.mainEffectModel.df} | ${fmtP(testResults.model_condition_interaction.mainEffectModel.p)} |
| Condition main effect | ${fmt(testResults.model_condition_interaction.mainEffectCondition.chi2, 2)} | ${testResults.model_condition_interaction.mainEffectCondition.df} | ${fmtP(testResults.model_condition_interaction.mainEffectCondition.p)} |
| **Interaction** | **${fmt(inter.chi2, 2)}** | **${inter.df}** | **${fmtP(inter.p)}** |

Cramer's V (interaction) = ${fmt(inter.cramersV, 3)}

`;

md += `---

*Generated by compute-batch002-stats.mjs. All tests use pure Node.js implementations (no external dependencies). Chi-squared p-values use Wilson-Hilferty approximation. F-distribution p-values use incomplete beta function with Lentz continued fraction. Per-technology tests use Holm-Bonferroni correction for multiple comparisons. Permutation tests use 10,000 iterations.*
`;

mkdirSync(resolve(ROOT, 'docs/arxiv'), { recursive: true });
writeFileSync(MD_OUTPUT, md);
console.log(`Markdown summary written to ${MD_OUTPUT}`);
console.log('\nDone.');
