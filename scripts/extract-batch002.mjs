#!/usr/bin/env node
/**
 * Extract and compile all Batch 002 data into a comprehensive corpus.
 * Reads pending entries + manifests, cross-references, and outputs structured JSON.
 */
import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync } from 'node:fs';
import { resolve, join } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const BATCH_DIR = join(ROOT, '.batch');
const PENDING_DIR = join(BATCH_DIR, 'pending');
const OUT_DIR = join(BATCH_DIR, 'analysis-batch002');

if (!existsSync(OUT_DIR)) mkdirSync(OUT_DIR, { recursive: true });

// 1. Load all manifest files for Batch 002 (condA-E)
const manifestFiles = readdirSync(BATCH_DIR)
  .filter(f => f.startsWith('multi-cond') && f.endsWith('.json'));

console.log(`Found ${manifestFiles.length} condition manifests`);

const slugToManifest = new Map();
const allManifestItems = [];

for (const mf of manifestFiles) {
  const manifest = JSON.parse(readFileSync(join(BATCH_DIR, mf), 'utf8'));
  for (const item of manifest.items) {
    item._batchId = manifest.batchId;
    item._condition = manifest.config?.condition || item.condition;
    slugToManifest.set(item.slug, item);
    allManifestItems.push(item);
  }
}

console.log(`Total manifest items: ${allManifestItems.length}`);

// 2. Load all pending entries
const pendingFiles = readdirSync(PENDING_DIR).filter(f => f.endsWith('.json'));
console.log(`Found ${pendingFiles.length} pending entries`);

const slugToPending = new Map();
for (const pf of pendingFiles) {
  try {
    const entry = JSON.parse(readFileSync(join(PENDING_DIR, pf), 'utf8'));
    slugToPending.set(entry.slug, entry);
  } catch (e) {
    console.warn(`Failed to parse ${pf}: ${e.message}`);
  }
}

// 3. Cross-reference: build unified exhibit records
const exhibits = [];
const batch002Slugs = new Set(allManifestItems.map(i => i.slug));

for (const item of allManifestItems) {
  const pending = slugToPending.get(item.slug);

  const startedAt = item.startedAt ? new Date(item.startedAt) : null;
  const completedAt = item.completedAt ? new Date(item.completedAt) : null;
  const durationSeconds = (startedAt && completedAt)
    ? Math.round((completedAt - startedAt) / 1000)
    : null;

  exhibits.push({
    slug: item.slug,
    condition: item._condition,
    model: item.model,
    modelVersion: item.modelVersion,
    modelId: item.modelId,
    title: pending?.title || null,
    description: pending?.description || null,
    tags: pending?.tags || [],
    turns: pending?.creation?.turns ? Number(pending.creation.turns) : null,
    contextUtilization: pending?.creation?.contextUtilization ? Number(pending.creation.contextUtilization) : null,
    contextWindowSize: pending?.creation?.contextWindowSize || item.contextWindow,
    startedAt: item.startedAt,
    completedAt: item.completedAt,
    durationSeconds,
    status: item.status,
    audit: item.audit || null,
    clean: item.audit?.clean ?? null,
    batchId: item._batchId,
    hasPending: !!pending,
  });
}

// 4. Compute summary stats
const conditionCounts = {};
const modelCounts = {};
const conditionModelCounts = {};

for (const e of exhibits) {
  conditionCounts[e.condition] = (conditionCounts[e.condition] || 0) + 1;
  modelCounts[e.model] = (modelCounts[e.model] || 0) + 1;
  const key = `${e.condition}-${e.model}`;
  conditionModelCounts[key] = (conditionModelCounts[key] || 0) + 1;
}

// Duration stats
const durations = exhibits.filter(e => e.durationSeconds != null).map(e => e.durationSeconds);
const avgDuration = durations.length ? Math.round(durations.reduce((a,b) => a+b, 0) / durations.length) : null;
const medianDuration = durations.length ? durations.sort((a,b) => a-b)[Math.floor(durations.length/2)] : null;

// Turn stats
const turns = exhibits.filter(e => e.turns != null).map(e => e.turns);
const avgTurns = turns.length ? (turns.reduce((a,b) => a+b, 0) / turns.length).toFixed(1) : null;

// Audit stats
const cleanCount = exhibits.filter(e => e.clean === true).length;
const dirtyCount = exhibits.filter(e => e.clean === false).length;
const noAudit = exhibits.filter(e => e.clean === null).length;

// Missing pending entries
const missingPending = exhibits.filter(e => !e.hasPending);

const corpus = {
  generatedAt: new Date().toISOString(),
  totalExhibits: exhibits.length,
  conditions: conditionCounts,
  models: modelCounts,
  conditionModelCounts,
  stats: {
    avgDurationSeconds: avgDuration,
    medianDurationSeconds: medianDuration,
    avgTurns,
    totalTurns: turns.reduce((a,b) => a+b, 0),
    cleanExhibits: cleanCount,
    dirtyExhibits: dirtyCount,
    noAuditData: noAudit,
    missingPendingEntries: missingPending.length,
    missingPendingSlugs: missingPending.map(e => e.slug),
  },
  exhibits,
};

writeFileSync(join(OUT_DIR, '_corpus.json'), JSON.stringify(corpus, null, 2));
console.log(`Wrote _corpus.json (${exhibits.length} exhibits)`);

// 5. Group by condition
const byCondition = {};
for (const e of exhibits) {
  if (!byCondition[e.condition]) byCondition[e.condition] = { condition: e.condition, count: 0, exhibits: [] };
  byCondition[e.condition].count++;
  byCondition[e.condition].exhibits.push(e);
}

// Per-condition stats
for (const [cond, data] of Object.entries(byCondition)) {
  const condExhibits = data.exhibits;
  const condDurations = condExhibits.filter(e => e.durationSeconds).map(e => e.durationSeconds);
  const condTurns = condExhibits.filter(e => e.turns).map(e => e.turns);
  data.stats = {
    avgDuration: condDurations.length ? Math.round(condDurations.reduce((a,b)=>a+b,0)/condDurations.length) : null,
    avgTurns: condTurns.length ? (condTurns.reduce((a,b)=>a+b,0)/condTurns.length).toFixed(1) : null,
    cleanCount: condExhibits.filter(e => e.clean === true).length,
    dirtyCount: condExhibits.filter(e => e.clean === false).length,
    modelBreakdown: {},
  };
  for (const e of condExhibits) {
    if (!data.stats.modelBreakdown[e.model]) data.stats.modelBreakdown[e.model] = 0;
    data.stats.modelBreakdown[e.model]++;
  }
}

writeFileSync(join(OUT_DIR, '_by_condition.json'), JSON.stringify(byCondition, null, 2));
console.log('Wrote _by_condition.json');

// 6. Group by model
const byModel = {};
for (const e of exhibits) {
  if (!byModel[e.model]) byModel[e.model] = { model: e.model, count: 0, exhibits: [] };
  byModel[e.model].count++;
  byModel[e.model].exhibits.push(e);
}

for (const [model, data] of Object.entries(byModel)) {
  const modelExhibits = data.exhibits;
  const modelDurations = modelExhibits.filter(e => e.durationSeconds).map(e => e.durationSeconds);
  const modelTurns = modelExhibits.filter(e => e.turns).map(e => e.turns);
  data.stats = {
    avgDuration: modelDurations.length ? Math.round(modelDurations.reduce((a,b)=>a+b,0)/modelDurations.length) : null,
    avgTurns: modelTurns.length ? (modelTurns.reduce((a,b)=>a+b,0)/modelTurns.length).toFixed(1) : null,
    cleanCount: modelExhibits.filter(e => e.clean === true).length,
    conditionBreakdown: {},
  };
  for (const e of modelExhibits) {
    if (!data.stats.conditionBreakdown[e.condition]) data.stats.conditionBreakdown[e.condition] = 0;
    data.stats.conditionBreakdown[e.condition]++;
  }
}

writeFileSync(join(OUT_DIR, '_by_model.json'), JSON.stringify(byModel, null, 2));
console.log('Wrote _by_model.json');

// 7. Quick title analysis
const titleFreq = {};
for (const e of exhibits) {
  if (e.title) {
    titleFreq[e.title] = (titleFreq[e.title] || 0) + 1;
  }
}

const topTitles = Object.entries(titleFreq)
  .sort((a,b) => b[1] - a[1])
  .slice(0, 50);

const uniqueTitles = Object.keys(titleFreq).length;
const totalWithTitles = exhibits.filter(e => e.title).length;

console.log(`\n=== QUICK STATS ===`);
console.log(`Total exhibits: ${exhibits.length}`);
console.log(`With pending entries: ${exhibits.filter(e => e.hasPending).length}`);
console.log(`Clean (audit): ${cleanCount}`);
console.log(`Dirty (audit): ${dirtyCount}`);
console.log(`Avg duration: ${avgDuration}s (median: ${medianDuration}s)`);
console.log(`Avg turns: ${avgTurns}`);
console.log(`Unique titles: ${uniqueTitles} / ${totalWithTitles}`);
console.log(`\nTop 20 repeated titles:`);
for (const [title, count] of topTitles.slice(0, 20)) {
  console.log(`  ${count}x "${title}"`);
}

console.log(`\nPer-condition duration averages:`);
for (const [cond, data] of Object.entries(byCondition)) {
  console.log(`  ${cond}: ${data.stats.avgDuration}s avg, ${data.stats.avgTurns} turns avg`);
}

console.log(`\nPer-model duration averages:`);
for (const [model, data] of Object.entries(byModel)) {
  console.log(`  ${model}: ${data.stats.avgDuration}s avg, ${data.stats.avgTurns} turns avg`);
}

// 8. Tag analysis
const tagFreq = {};
for (const e of exhibits) {
  for (const tag of (e.tags || [])) {
    tagFreq[tag] = (tagFreq[tag] || 0) + 1;
  }
}

const topTags = Object.entries(tagFreq).sort((a,b) => b[1] - a[1]).slice(0, 30);
console.log(`\nTop 20 tags:`);
for (const [tag, count] of topTags.slice(0, 20)) {
  console.log(`  ${count}x "${tag}"`);
}

writeFileSync(join(OUT_DIR, '_title_freq.json'), JSON.stringify({ titleFreq, topTitles, uniqueTitles, totalWithTitles }, null, 2));
writeFileSync(join(OUT_DIR, '_tag_freq.json'), JSON.stringify({ tagFreq, topTags }, null, 2));
console.log('\nWrote _title_freq.json and _tag_freq.json');
console.log('Done!');
