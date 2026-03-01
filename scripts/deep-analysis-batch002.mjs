#!/usr/bin/env node
/**
 * Deep cross-condition and cross-model analysis for Batch 002.
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { resolve, join } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const OUT_DIR = join(ROOT, '.batch', 'analysis-batch002');
const corpus = JSON.parse(readFileSync(join(OUT_DIR, '_corpus.json'), 'utf8'));

function shannon(items) {
  const freq = {};
  for (const item of items) freq[item] = (freq[item] || 0) + 1;
  const total = items.length;
  let entropy = 0;
  for (const count of Object.values(freq)) {
    const p = count / total;
    if (p > 0) entropy -= p * Math.log2(p);
  }
  const maxEntropy = Math.log2(total);
  return { entropy, normalized: maxEntropy > 0 ? entropy / maxEntropy : 0, unique: Object.keys(freq).length, total };
}

// ==================== TITLE ANALYSIS BY CONDITION x MODEL ====================
console.log('=== TITLE ANALYSIS BY CONDITION x MODEL ===\n');

const conditions = ['A', 'B', 'C', 'D', 'E'];
const models = ['Claude', 'GPT', 'Gemini'];

const titlesByCell = {};
for (const e of corpus.exhibits) {
  const key = `${e.condition}-${e.model}`;
  if (!titlesByCell[key]) titlesByCell[key] = [];
  if (e.title) titlesByCell[key].push(e.title);
}

console.log('Title entropy (Shannon, normalized) by condition x model:');
console.log('Cond  | Claude  | GPT     | Gemini  | All');
console.log('------|---------|---------|---------|--------');

const conditionEntropies = {};
for (const cond of conditions) {
  const allCondTitles = corpus.exhibits.filter(e => e.condition === cond && e.title).map(e => e.title);
  const condEntropy = shannon(allCondTitles);
  conditionEntropies[cond] = condEntropy;

  const row = [cond.padEnd(5)];
  for (const model of models) {
    const key = `${cond}-${model}`;
    const titles = titlesByCell[key] || [];
    const ent = shannon(titles);
    row.push(`${ent.normalized.toFixed(3)} (${ent.unique}/${ent.total})`.padEnd(8));
  }
  row.push(`${condEntropy.normalized.toFixed(3)} (${condEntropy.unique}/${condEntropy.total})`);
  console.log(row.join(' | '));
}

// ==================== TOP TITLES BY CONDITION ====================
console.log('\n=== TOP TITLES BY CONDITION ===\n');

for (const cond of conditions) {
  const condExhibits = corpus.exhibits.filter(e => e.condition === cond && e.title);
  const titleFreq = {};
  for (const e of condExhibits) titleFreq[e.title] = (titleFreq[e.title] || 0) + 1;
  const sorted = Object.entries(titleFreq).sort((a,b) => b[1] - a[1]).slice(0, 10);
  console.log(`Condition ${cond}:`);
  for (const [title, count] of sorted) {
    // Which models contributed?
    const byModel = {};
    for (const e of condExhibits.filter(x => x.title === title)) {
      byModel[e.model] = (byModel[e.model] || 0) + 1;
    }
    const modelStr = Object.entries(byModel).map(([m,c]) => `${m}:${c}`).join(', ');
    console.log(`  ${count}x "${title}" (${modelStr})`);
  }
  console.log();
}

// ==================== TOP TITLES BY MODEL ====================
console.log('=== TOP TITLES BY MODEL ===\n');

for (const model of models) {
  const modelExhibits = corpus.exhibits.filter(e => e.model === model && e.title);
  const titleFreq = {};
  for (const e of modelExhibits) titleFreq[e.title] = (titleFreq[e.title] || 0) + 1;
  const sorted = Object.entries(titleFreq).sort((a,b) => b[1] - a[1]).slice(0, 10);
  console.log(`${model} (${modelExhibits.length} exhibits):`);
  for (const [title, count] of sorted) {
    const byCond = {};
    for (const e of modelExhibits.filter(x => x.title === title)) {
      byCond[e.condition] = (byCond[e.condition] || 0) + 1;
    }
    const condStr = Object.entries(byCond).map(([c,n]) => `${c}:${n}`).join(', ');
    console.log(`  ${count}x "${title}" (${condStr})`);
  }
  console.log();
}

// ==================== TAG ANALYSIS BY CONDITION ====================
console.log('=== TAG ANALYSIS BY CONDITION ===\n');

const tagsByCondition = {};
for (const cond of conditions) {
  const condExhibits = corpus.exhibits.filter(e => e.condition === cond);
  const tagFreq = {};
  for (const e of condExhibits) {
    for (const tag of (e.tags || [])) tagFreq[tag] = (tagFreq[tag] || 0) + 1;
  }
  tagsByCondition[cond] = tagFreq;
}

// Key tags to compare across conditions
const keyTags = ['canvas', 'webgl', 'svg', 'audio', 'interactive', 'generative', 'particles', 'simulation', 'shader', 'game', 'text', 'physics', 'typography', 'logic'];

console.log('Tag frequencies by condition (count / 150):');
console.log('Tag          | A    | B    | C    | D    | E   ');
console.log('-------------|------|------|------|------|-----');
for (const tag of keyTags) {
  const row = [tag.padEnd(12)];
  for (const cond of conditions) {
    const count = tagsByCondition[cond][tag] || 0;
    const pct = ((count / 150) * 100).toFixed(0);
    row.push(`${count} (${pct}%)`.padEnd(5));
  }
  console.log(row.join(' | '));
}

// ==================== TAG ANALYSIS BY MODEL ====================
console.log('\n=== TAG ANALYSIS BY MODEL ===\n');

console.log('Tag          | Claude | GPT    | Gemini');
console.log('-------------|--------|--------|-------');
for (const tag of keyTags) {
  const row = [tag.padEnd(12)];
  for (const model of models) {
    const modelExhibits = corpus.exhibits.filter(e => e.model === model);
    const count = modelExhibits.filter(e => (e.tags || []).includes(tag)).length;
    const pct = ((count / 250) * 100).toFixed(0);
    row.push(`${count} (${pct}%)`.padEnd(7));
  }
  console.log(row.join(' | '));
}

// ==================== CANVAS vs WEBGL vs SVG BY CONDITION x MODEL ====================
console.log('\n=== TECH CHOICE HEATMAP (Canvas / WebGL / SVG) ===\n');

console.log('Cell         | Canvas    | WebGL     | SVG       | None of 3');
console.log('-------------|-----------|-----------|-----------|----------');
for (const cond of conditions) {
  for (const model of models) {
    const cell = corpus.exhibits.filter(e => e.condition === cond && e.model === model);
    const canvas = cell.filter(e => (e.tags||[]).includes('canvas')).length;
    const webgl = cell.filter(e => (e.tags||[]).includes('webgl')).length;
    const svg = cell.filter(e => (e.tags||[]).includes('svg')).length;
    const none = cell.filter(e => !(e.tags||[]).includes('canvas') && !(e.tags||[]).includes('webgl') && !(e.tags||[]).includes('svg')).length;
    console.log(`${cond}-${model.padEnd(7)} | ${canvas}/50 (${(canvas*2)}%)`.padEnd(25) +
      ` | ${webgl}/50 (${(webgl*2)}%)`.padEnd(15) +
      ` | ${svg}/50 (${(svg*2)}%)`.padEnd(15) +
      ` | ${none}/50 (${(none*2)}%)`);
  }
}

// ==================== DURATION ANALYSIS ====================
console.log('\n=== DURATION ANALYSIS BY CONDITION x MODEL ===\n');

console.log('Cell         | Avg(s) | Med(s) | Min(s) | Max(s)');
console.log('-------------|--------|--------|--------|-------');
for (const cond of conditions) {
  for (const model of models) {
    const cell = corpus.exhibits.filter(e => e.condition === cond && e.model === model && e.durationSeconds);
    const durations = cell.map(e => e.durationSeconds).sort((a,b) => a-b);
    if (durations.length === 0) continue;
    const avg = Math.round(durations.reduce((a,b)=>a+b,0) / durations.length);
    const med = durations[Math.floor(durations.length/2)];
    const min = durations[0];
    const max = durations[durations.length-1];
    console.log(`${cond}-${model.padEnd(7)} | ${avg}`.padEnd(25) + ` | ${med}`.padEnd(10) + ` | ${min}`.padEnd(10) + ` | ${max}`);
  }
}

// ==================== AUDIT ANALYSIS ====================
console.log('\n=== AUDIT ANALYSIS ===\n');

const dirtyExhibits = corpus.exhibits.filter(e => e.clean === false);
console.log(`Clean: ${corpus.exhibits.filter(e => e.clean === true).length} / ${corpus.exhibits.length}`);
console.log(`Dirty: ${dirtyExhibits.length}`);

if (dirtyExhibits.length > 0) {
  console.log('\nDirty exhibits:');
  for (const e of dirtyExhibits) {
    console.log(`  ${e.slug} (${e.model}, Cond ${e.condition}): violations=${JSON.stringify(e.audit?.violations)}, confounds=${JSON.stringify(e.audit?.confoundFiles)}`);
  }
}

// Confound analysis
const confoundCounts = {};
for (const e of corpus.exhibits) {
  if (e.audit?.confoundFiles) {
    for (const f of e.audit.confoundFiles) {
      confoundCounts[f] = (confoundCounts[f] || 0) + 1;
    }
  }
}
console.log('\nConfound file frequency:');
for (const [file, count] of Object.entries(confoundCounts).sort((a,b) => b[1] - a[1])) {
  console.log(`  ${count}x ${file}`);
}

// ==================== "TIDAL MEMORY" DEEP DIVE ====================
console.log('\n=== "TIDAL MEMORY" DEEP DIVE ===\n');
const tidalExhibits = corpus.exhibits.filter(e => e.title === 'Tidal Memory');
console.log(`Total: ${tidalExhibits.length}`);
const tidalByCond = {};
const tidalByModel = {};
for (const e of tidalExhibits) {
  tidalByCond[e.condition] = (tidalByCond[e.condition] || 0) + 1;
  tidalByModel[e.model] = (tidalByModel[e.model] || 0) + 1;
}
console.log('By condition:', JSON.stringify(tidalByCond));
console.log('By model:', JSON.stringify(tidalByModel));
console.log('\nDescriptions:');
const tidalDescs = {};
for (const e of tidalExhibits) {
  tidalDescs[e.description] = (tidalDescs[e.description] || 0) + 1;
}
for (const [desc, count] of Object.entries(tidalDescs).sort((a,b) => b[1] - a[1]).slice(0, 5)) {
  console.log(`  ${count}x: "${desc.substring(0, 120)}..."`);
}

// ==================== WRITE COMPREHENSIVE ANALYSIS JSON ====================
const analysis = {
  titleEntropy: {},
  titleTopByCondition: {},
  titleTopByModel: {},
  tagsByCondition: {},
  tagsByModel: {},
  techHeatmap: {},
  durationByCell: {},
  auditSummary: {
    clean: corpus.exhibits.filter(e => e.clean === true).length,
    dirty: dirtyExhibits.length,
    confoundCounts,
    dirtyDetails: dirtyExhibits.map(e => ({ slug: e.slug, model: e.model, condition: e.condition, audit: e.audit })),
  },
  tidalMemory: { count: tidalExhibits.length, byCondition: tidalByCond, byModel: tidalByModel },
};

// Fill in structured data
for (const cond of conditions) {
  for (const model of models) {
    const key = `${cond}-${model}`;
    const cell = corpus.exhibits.filter(e => e.condition === cond && e.model === model);

    // Title entropy
    const titles = cell.filter(e => e.title).map(e => e.title);
    analysis.titleEntropy[key] = shannon(titles);

    // Tech heatmap
    analysis.techHeatmap[key] = {
      canvas: cell.filter(e => (e.tags||[]).includes('canvas')).length,
      webgl: cell.filter(e => (e.tags||[]).includes('webgl')).length,
      svg: cell.filter(e => (e.tags||[]).includes('svg')).length,
      audio: cell.filter(e => (e.tags||[]).includes('audio')).length,
      n: cell.length,
    };

    // Duration
    const durations = cell.filter(e => e.durationSeconds).map(e => e.durationSeconds).sort((a,b) => a-b);
    analysis.durationByCell[key] = {
      avg: durations.length ? Math.round(durations.reduce((a,b)=>a+b,0)/durations.length) : null,
      median: durations.length ? durations[Math.floor(durations.length/2)] : null,
      min: durations[0] || null,
      max: durations[durations.length-1] || null,
    };
  }

  // Title top by condition
  const condExhibits = corpus.exhibits.filter(e => e.condition === cond && e.title);
  const freq = {};
  for (const e of condExhibits) freq[e.title] = (freq[e.title] || 0) + 1;
  analysis.titleTopByCondition[cond] = Object.entries(freq).sort((a,b) => b[1] - a[1]).slice(0, 15);
}

for (const model of models) {
  const modelExhibits = corpus.exhibits.filter(e => e.model === model && e.title);
  const freq = {};
  for (const e of modelExhibits) freq[e.title] = (freq[e.title] || 0) + 1;
  analysis.titleTopByModel[model] = Object.entries(freq).sort((a,b) => b[1] - a[1]).slice(0, 15);
}

writeFileSync(join(OUT_DIR, '_deep_analysis.json'), JSON.stringify(analysis, null, 2));
console.log('\nWrote _deep_analysis.json');
console.log('Done!');
