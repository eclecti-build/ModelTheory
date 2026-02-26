#!/usr/bin/env node
/**
 * compute-statistics.mjs - Compute statistical measures from exhibit analysis data.
 *
 * Computes:
 *   - Title entropy per model (Shannon entropy)
 *   - Chi-squared: model family vs technology choice
 *   - ANOVA: lines of code by model family
 *   - Regression: turn count vs output complexity
 *
 * Usage:
 *   node scripts/compute-statistics.mjs
 *
 * Requires: analysis files in .batch/analysis/ and exhibits.ts registry
 */

import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = resolve(fileURLToPath(import.meta.url), '..');
const ROOT = resolve(__dirname, '..');
const ANALYSIS_DIR = resolve(ROOT, '.batch/analysis');
const REGISTRY_PATH = resolve(ROOT, 'src/lib/exhibits.ts');
const OUTPUT_PATH = resolve(ROOT, '.batch/analysis/_statistics.json');

// ─── Registry Parsing ────────────────────────────────────

function parseRegistry() {
  const source = readFileSync(REGISTRY_PATH, 'utf8');
  const exhibits = [];

  // Match exhibit blocks using a simple state machine
  const slugPattern = /slug:\s*'([^']+)'/g;
  const titlePattern = /title:\s*'([^']+)'/;
  const modelPattern = /model:\s*'([^']+)'/;
  const turnsPattern = /turns:\s*(\d+)/;

  // Split by slug matches to get rough blocks
  const slugMatches = [...source.matchAll(slugPattern)];

  for (let i = 0; i < slugMatches.length; i++) {
    const start = slugMatches[i].index;
    const end = i + 1 < slugMatches.length ? slugMatches[i + 1].index : source.length;
    const block = source.slice(start, end);

    const slug = slugMatches[i][1];
    const titleMatch = block.match(titlePattern);
    const modelMatch = block.match(modelPattern);
    const turnsMatch = block.match(turnsPattern);

    exhibits.push({
      slug,
      title: titleMatch ? titleMatch[1] : '',
      model: modelMatch ? modelMatch[1] : 'Unknown',
      turns: turnsMatch ? parseInt(turnsMatch[1]) : null,
    });
  }

  return exhibits;
}

// ─── Load Analysis Data ──────────────────────────────────

function loadAnalyses() {
  const files = readdirSync(ANALYSIS_DIR).filter(
    (f) => f.endsWith('.json') && !f.startsWith('_')
  );
  return files.map((f) => JSON.parse(readFileSync(resolve(ANALYSIS_DIR, f), 'utf8')));
}

// ─── Shannon Entropy ─────────────────────────────────────

function shannonEntropy(frequencies) {
  const total = frequencies.reduce((sum, f) => sum + f, 0);
  if (total === 0) return 0;
  let entropy = 0;
  for (const f of frequencies) {
    if (f > 0) {
      const p = f / total;
      entropy -= p * Math.log2(p);
    }
  }
  return entropy;
}

function computeTitleEntropy(exhibits) {
  const models = [...new Set(exhibits.map((e) => e.model))];
  const result = {};

  for (const model of models) {
    const modelExhibits = exhibits.filter((e) => e.model === model);
    const titleCounts = {};
    for (const ex of modelExhibits) {
      titleCounts[ex.title] = (titleCounts[ex.title] || 0) + 1;
    }
    const frequencies = Object.values(titleCounts);
    const entropy = shannonEntropy(frequencies);
    const maxEntropy = Math.log2(modelExhibits.length); // max if all unique
    const normalizedEntropy = maxEntropy > 0 ? entropy / maxEntropy : 0;

    result[model] = {
      exhibitCount: modelExhibits.length,
      uniqueTitles: Object.keys(titleCounts).length,
      entropy: +entropy.toFixed(4),
      maxEntropy: +maxEntropy.toFixed(4),
      normalizedEntropy: +normalizedEntropy.toFixed(4),
      topRepeats: Object.entries(titleCounts)
        .filter(([, count]) => count > 1)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([title, count]) => ({ title, count })),
    };
  }

  return result;
}

// ─── Chi-Squared Test ────────────────────────────────────

function computeChiSquared(exhibits, analyses) {
  // Model family vs Canvas 2D usage
  const slugToAnalysis = new Map(analyses.map((a) => [a.slug, a]));
  const models = [...new Set(exhibits.map((e) => e.model))].filter((m) => m !== 'Unknown');

  // Observed: [model][canvas/no-canvas]
  const observed = {};
  for (const model of models) {
    observed[model] = { canvas: 0, noCanvas: 0 };
  }

  let totalCanvas = 0;
  let totalNoCanvas = 0;
  let totalN = 0;

  for (const ex of exhibits) {
    if (!models.includes(ex.model)) continue;
    const analysis = slugToAnalysis.get(ex.slug);
    if (!analysis) continue;

    totalN++;
    if (analysis.technology?.canvas2d) {
      observed[ex.model].canvas++;
      totalCanvas++;
    } else {
      observed[ex.model].noCanvas++;
      totalNoCanvas++;
    }
  }

  // Compute expected values and chi-squared
  let chiSq = 0;
  const df = models.length - 1; // (rows - 1) * (cols - 1) = (models - 1) * 1

  const details = {};
  for (const model of models) {
    const rowTotal = observed[model].canvas + observed[model].noCanvas;
    const expectedCanvas = (rowTotal * totalCanvas) / totalN;
    const expectedNoCanvas = (rowTotal * totalNoCanvas) / totalN;

    const contribCanvas = expectedCanvas > 0 ? Math.pow(observed[model].canvas - expectedCanvas, 2) / expectedCanvas : 0;
    const contribNoCanvas = expectedNoCanvas > 0 ? Math.pow(observed[model].noCanvas - expectedNoCanvas, 2) / expectedNoCanvas : 0;

    chiSq += contribCanvas + contribNoCanvas;

    details[model] = {
      observedCanvas: observed[model].canvas,
      observedNoCanvas: observed[model].noCanvas,
      expectedCanvas: +expectedCanvas.toFixed(2),
      expectedNoCanvas: +expectedNoCanvas.toFixed(2),
      contribution: +(contribCanvas + contribNoCanvas).toFixed(4),
    };
  }

  // Approximate p-value using chi-squared distribution
  // Using Wilson-Hilferty approximation for large df
  const pValue = chiSquaredPValue(chiSq, df);

  return {
    test: 'chi-squared',
    hypothesis: 'Model family vs Canvas 2D usage are independent',
    chiSquared: +chiSq.toFixed(4),
    degreesOfFreedom: df,
    pValue: +pValue.toFixed(6),
    significant: pValue < 0.05,
    totalN,
    details,
  };
}

// Chi-squared p-value approximation (incomplete gamma function)
function chiSquaredPValue(x, df) {
  if (x <= 0) return 1;
  // Use regularized incomplete gamma function approximation
  const k = df / 2;
  const xHalf = x / 2;

  // Series expansion of the regularized lower incomplete gamma
  let sum = 0;
  let term = 1 / k;
  sum = term;
  for (let n = 1; n < 200; n++) {
    term *= xHalf / (k + n);
    sum += term;
    if (Math.abs(term) < 1e-12) break;
  }

  const lowerGamma = Math.exp(-xHalf + k * Math.log(xHalf) - logGamma(k)) * sum;
  return Math.max(0, Math.min(1, 1 - lowerGamma));
}

function logGamma(z) {
  // Lanczos approximation
  const g = 7;
  const c = [
    0.99999999999980993, 676.5203681218851, -1259.1392167224028,
    771.32342877765313, -176.61502916214059, 12.507343278686905,
    -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7,
  ];

  if (z < 0.5) {
    return Math.log(Math.PI / Math.sin(Math.PI * z)) - logGamma(1 - z);
  }

  z -= 1;
  let x = c[0];
  for (let i = 1; i < g + 2; i++) {
    x += c[i] / (z + i);
  }

  const t = z + g + 0.5;
  return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(x);
}

// ─── ANOVA ───────────────────────────────────────────────

function computeANOVA(exhibits, analyses) {
  const slugToAnalysis = new Map(analyses.map((a) => [a.slug, a]));
  const models = [...new Set(exhibits.map((e) => e.model))].filter((m) => m !== 'Unknown');

  // Group LOC by model
  const groups = {};
  for (const model of models) {
    groups[model] = [];
  }

  for (const ex of exhibits) {
    if (!models.includes(ex.model)) continue;
    const analysis = slugToAnalysis.get(ex.slug);
    if (!analysis) continue;
    groups[ex.model].push(analysis.linesOfCode);
  }

  // Compute ANOVA
  const allValues = Object.values(groups).flat();
  const grandMean = allValues.reduce((s, v) => s + v, 0) / allValues.length;
  const k = models.length; // number of groups
  const N = allValues.length; // total observations

  let ssBetween = 0;
  let ssWithin = 0;

  const groupStats = {};
  for (const model of models) {
    const g = groups[model];
    if (g.length === 0) continue;
    const mean = g.reduce((s, v) => s + v, 0) / g.length;
    const variance = g.reduce((s, v) => s + Math.pow(v - mean, 2), 0) / (g.length - 1 || 1);

    ssBetween += g.length * Math.pow(mean - grandMean, 2);
    ssWithin += g.reduce((s, v) => s + Math.pow(v - mean, 2), 0);

    groupStats[model] = {
      n: g.length,
      mean: +mean.toFixed(1),
      stdDev: +Math.sqrt(variance).toFixed(1),
      min: Math.min(...g),
      max: Math.max(...g),
      median: median(g),
    };
  }

  const dfBetween = k - 1;
  const dfWithin = N - k;
  const msBetween = ssBetween / dfBetween;
  const msWithin = ssWithin / dfWithin;
  const fStatistic = msBetween / msWithin;

  // Approximate p-value for F-distribution
  const pValue = fDistPValue(fStatistic, dfBetween, dfWithin);

  return {
    test: 'one-way ANOVA',
    hypothesis: 'Mean LOC is equal across all model families',
    dependentVariable: 'linesOfCode',
    fStatistic: +fStatistic.toFixed(4),
    dfBetween,
    dfWithin,
    pValue: +pValue.toFixed(6),
    significant: pValue < 0.05,
    grandMean: +grandMean.toFixed(1),
    groupStats,
  };
}

function fDistPValue(f, df1, df2) {
  // Use incomplete beta function approximation
  if (f <= 0) return 1;
  const x = df2 / (df2 + df1 * f);
  return regularizedBeta(x, df2 / 2, df1 / 2);
}

function regularizedBeta(x, a, b) {
  // Continued fraction approximation
  if (x < 0 || x > 1) return 0;
  if (x === 0) return 0;
  if (x === 1) return 1;

  const lnBeta = logGamma(a) + logGamma(b) - logGamma(a + b);
  const front = Math.exp(Math.log(x) * a + Math.log(1 - x) * b - lnBeta) / a;

  // Lentz's continued fraction
  let f_cf = 1;
  let c = 1;
  let d = 1 - (a + b) * x / (a + 1);
  if (Math.abs(d) < 1e-30) d = 1e-30;
  d = 1 / d;
  f_cf = d;

  for (let m = 1; m <= 200; m++) {
    // Even step
    let num = m * (b - m) * x / ((a + 2 * m - 1) * (a + 2 * m));
    d = 1 + num * d;
    if (Math.abs(d) < 1e-30) d = 1e-30;
    c = 1 + num / c;
    if (Math.abs(c) < 1e-30) c = 1e-30;
    d = 1 / d;
    f_cf *= d * c;

    // Odd step
    num = -(a + m) * (a + b + m) * x / ((a + 2 * m) * (a + 2 * m + 1));
    d = 1 + num * d;
    if (Math.abs(d) < 1e-30) d = 1e-30;
    c = 1 + num / c;
    if (Math.abs(c) < 1e-30) c = 1e-30;
    d = 1 / d;
    const delta = d * c;
    f_cf *= delta;

    if (Math.abs(delta - 1) < 1e-10) break;
  }

  return front * f_cf;
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

// ─── Linear Regression ───────────────────────────────────

function computeRegression(exhibits, analyses) {
  const slugToAnalysis = new Map(analyses.map((a) => [a.slug, a]));

  // Collect (turns, LOC) pairs
  const pairs = [];
  for (const ex of exhibits) {
    if (ex.turns === null || ex.turns === undefined) continue;
    const analysis = slugToAnalysis.get(ex.slug);
    if (!analysis) continue;
    pairs.push({ turns: ex.turns, loc: analysis.linesOfCode, slug: ex.slug });
  }

  if (pairs.length < 3) {
    return { test: 'linear regression', error: 'Insufficient data points', n: pairs.length };
  }

  const n = pairs.length;
  const sumX = pairs.reduce((s, p) => s + p.turns, 0);
  const sumY = pairs.reduce((s, p) => s + p.loc, 0);
  const sumXY = pairs.reduce((s, p) => s + p.turns * p.loc, 0);
  const sumX2 = pairs.reduce((s, p) => s + p.turns * p.turns, 0);
  const sumY2 = pairs.reduce((s, p) => s + p.loc * p.loc, 0);

  const meanX = sumX / n;
  const meanY = sumY / n;

  const slope = (n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX);
  const intercept = meanY - slope * meanX;

  // R-squared
  const ssRes = pairs.reduce((s, p) => s + Math.pow(p.loc - (intercept + slope * p.turns), 2), 0);
  const ssTot = pairs.reduce((s, p) => s + Math.pow(p.loc - meanY, 2), 0);
  const rSquared = ssTot > 0 ? 1 - ssRes / ssTot : 0;

  // Pearson correlation
  const r = (n * sumXY - sumX * sumY) /
    Math.sqrt((n * sumX2 - sumX * sumX) * (n * sumY2 - sumY * sumY));

  // t-test for significance of slope
  const se = Math.sqrt(ssRes / (n - 2));
  const seSlope = se / Math.sqrt(pairs.reduce((s, p) => s + Math.pow(p.turns - meanX, 2), 0));
  const tStatistic = slope / seSlope;

  return {
    test: 'linear regression',
    hypothesis: 'Turn count predicts output complexity (LOC)',
    n,
    slope: +slope.toFixed(4),
    intercept: +intercept.toFixed(4),
    rSquared: +rSquared.toFixed(6),
    pearsonR: +r.toFixed(6),
    tStatistic: +tStatistic.toFixed(4),
    standardError: +se.toFixed(4),
    interpretation: rSquared > 0.1
      ? `Turn count explains ${(rSquared * 100).toFixed(1)}% of variance in LOC. ${slope > 0 ? 'Positive' : 'Negative'} relationship: each additional turn adds ~${Math.abs(slope).toFixed(0)} lines.`
      : `Weak relationship. Turn count explains only ${(rSquared * 100).toFixed(1)}% of LOC variance.`,
  };
}

// ─── Main ────────────────────────────────────────────────

function main() {
  console.log('Computing statistics...\n');

  // Load data
  const exhibits = parseRegistry();
  const analyses = loadAnalyses();
  console.log(`Registry: ${exhibits.length} exhibits`);
  console.log(`Analyses: ${analyses.length} files\n`);

  // 1. Title entropy
  console.log('1. Title entropy per model...');
  const titleEntropy = computeTitleEntropy(exhibits);
  for (const [model, data] of Object.entries(titleEntropy)) {
    console.log(`   ${model}: entropy=${data.entropy} (normalized=${data.normalizedEntropy}), ${data.uniqueTitles} unique / ${data.exhibitCount} total`);
  }

  // 2. Chi-squared
  console.log('\n2. Chi-squared: model vs Canvas 2D...');
  const chiSquared = computeChiSquared(exhibits, analyses);
  console.log(`   chi2=${chiSquared.chiSquared}, df=${chiSquared.degreesOfFreedom}, p=${chiSquared.pValue}`);
  console.log(`   ${chiSquared.significant ? 'SIGNIFICANT' : 'Not significant'} at p<0.05`);

  // 3. ANOVA
  console.log('\n3. ANOVA: LOC by model family...');
  const anova = computeANOVA(exhibits, analyses);
  console.log(`   F=${anova.fStatistic}, df=(${anova.dfBetween}, ${anova.dfWithin}), p=${anova.pValue}`);
  console.log(`   ${anova.significant ? 'SIGNIFICANT' : 'Not significant'} at p<0.05`);
  for (const [model, stats] of Object.entries(anova.groupStats)) {
    console.log(`   ${model}: mean=${stats.mean}, sd=${stats.stdDev}, n=${stats.n}`);
  }

  // 4. Regression
  console.log('\n4. Regression: turns vs LOC...');
  const regression = computeRegression(exhibits, analyses);
  if (regression.error) {
    console.log(`   Error: ${regression.error}`);
  } else {
    console.log(`   slope=${regression.slope}, intercept=${regression.intercept}`);
    console.log(`   R2=${regression.rSquared}, r=${regression.pearsonR}, t=${regression.tStatistic}`);
    console.log(`   ${regression.interpretation}`);
  }

  // Save results
  const results = {
    computedAt: new Date().toISOString(),
    exhibitsInRegistry: exhibits.length,
    analysisFilesLoaded: analyses.length,
    titleEntropy,
    chiSquaredModelVsTech: chiSquared,
    anovaLocByModel: anova,
    regressionTurnsVsLoc: regression,
  };

  writeFileSync(OUTPUT_PATH, JSON.stringify(results, null, 2) + '\n', 'utf8');
  console.log(`\nResults saved: .batch/analysis/_statistics.json`);
}

main();
