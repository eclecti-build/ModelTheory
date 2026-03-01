#!/usr/bin/env node
/**
 * Compile technical metrics from analysis JSONs for Batch 002 exhibits.
 * Uses correct field names from analyze-exhibit.mjs output.
 */
import { readFileSync, writeFileSync, readdirSync, existsSync, mkdirSync } from 'node:fs';
import { resolve, join } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const BATCH_DIR = join(ROOT, '.batch');
const ANALYSIS_DIR = join(BATCH_DIR, 'analysis');
const OUT_DIR = join(BATCH_DIR, 'analysis-batch002');

if (!existsSync(OUT_DIR)) mkdirSync(OUT_DIR, { recursive: true });

// Build slug → {condition, model} from manifests
const manifestFiles = readdirSync(BATCH_DIR).filter(f => f.startsWith('multi-cond') && f.endsWith('.json'));
const slugMap = new Map();
for (const mf of manifestFiles) {
  const manifest = JSON.parse(readFileSync(join(BATCH_DIR, mf), 'utf8'));
  for (const item of manifest.items) {
    slugMap.set(item.slug, {
      condition: manifest.config?.condition || item.condition,
      model: item.model,
      modelVersion: item.modelVersion,
    });
  }
}
console.log(`Loaded ${slugMap.size} slug mappings`);

// Read all analysis JSONs
const analyses = [];
let missing = 0;
for (const [slug, meta] of slugMap.entries()) {
  const analysisPath = join(ANALYSIS_DIR, `${slug}.json`);
  if (existsSync(analysisPath)) {
    try {
      const data = JSON.parse(readFileSync(analysisPath, 'utf8'));
      analyses.push({ ...meta, slug, ...data });
    } catch (e) {
      missing++;
    }
  } else {
    missing++;
  }
}
console.log(`Loaded ${analyses.length} analysis files (${missing} missing)`);

const conditions = ['A', 'B', 'C', 'D', 'E'];
const models = ['Claude', 'GPT', 'Gemini'];

function computeStats(items, accessor) {
  const values = items.map(accessor).filter(v => v != null && !isNaN(v));
  if (values.length === 0) return { count: 0, avg: null, median: null, min: null, max: null };
  values.sort((a, b) => a - b);
  return {
    count: values.length,
    avg: Math.round(values.reduce((a, b) => a + b, 0) / values.length),
    median: values[Math.floor(values.length / 2)],
    min: values[0],
    max: values[values.length - 1],
  };
}

function techPercent(items, accessor) {
  const total = items.length;
  const count = items.filter(accessor).length;
  return { count, total, pct: total > 0 ? ((count / total) * 100).toFixed(1) : '0' };
}

function bgColorDistribution(items) {
  const colors = {};
  for (const item of items) {
    const bg = item.backgroundColor || 'unknown';
    colors[bg] = (colors[bg] || 0) + 1;
  }
  return Object.entries(colors).sort((a, b) => b[1] - a[1]);
}

function isDark(bg) {
  if (!bg) return false;
  bg = bg.toLowerCase();
  if (bg === 'black' || bg === '#000' || bg === '#000000') return true;
  if (bg.startsWith('var(')) return false; // Can't determine, exclude
  // Match hex colors that are dark
  const m = bg.match(/^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
  if (m) {
    const r = parseInt(m[1], 16);
    const g = parseInt(m[2], 16);
    const b2 = parseInt(m[3], 16);
    const luminance = (0.299 * r + 0.587 * g + 0.114 * b2) / 255;
    return luminance < 0.15;
  }
  const m3 = bg.match(/^#([0-9a-f])([0-9a-f])([0-9a-f])$/i);
  if (m3) {
    const r = parseInt(m3[1] + m3[1], 16);
    const g = parseInt(m3[2] + m3[2], 16);
    const b2 = parseInt(m3[3] + m3[3], 16);
    const luminance = (0.299 * r + 0.587 * g + 0.114 * b2) / 255;
    return luminance < 0.15;
  }
  return false;
}

function isLight(bg) {
  if (!bg) return false;
  bg = bg.toLowerCase();
  if (bg === 'white' || bg === '#fff' || bg === '#ffffff') return true;
  if (bg.startsWith('var(')) return false;
  const m = bg.match(/^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
  if (m) {
    const r = parseInt(m[1], 16);
    const g = parseInt(m[2], 16);
    const b2 = parseInt(m[3], 16);
    const luminance = (0.299 * r + 0.587 * g + 0.114 * b2) / 255;
    return luminance > 0.7;
  }
  const m3 = bg.match(/^#([0-9a-f])([0-9a-f])([0-9a-f])$/i);
  if (m3) {
    const r = parseInt(m3[1] + m3[1], 16);
    const g = parseInt(m3[2] + m3[2], 16);
    const b2 = parseInt(m3[3] + m3[3], 16);
    const luminance = (0.299 * r + 0.587 * g + 0.114 * b2) / 255;
    return luminance > 0.7;
  }
  return false;
}

function analyzeCell(items) {
  return {
    count: items.length,
    loc: computeStats(items, i => i.linesOfCode),
    canvas2d: techPercent(items, i => i.technology?.canvas2d),
    webgl: techPercent(items, i => i.technology?.webgl),
    svg: techPercent(items, i => i.technology?.svg),
    webAudio: techPercent(items, i => i.technology?.webAudio),
    threeJs: techPercent(items, i => i.technology?.threeJs),
    webWorkers: techPercent(items, i => i.technology?.webWorkers),
    cssAnimations: techPercent(items, i => i.technology?.cssAnimations),
    darkBg: techPercent(items, i => isDark(i.backgroundColor)),
    lightBg: techPercent(items, i => isLight(i.backgroundColor)),
    bgColors: bgColorDistribution(items).slice(0, 10),
    mouse: techPercent(items, i => i.interaction?.mouse),
    touch: techPercent(items, i => i.interaction?.touch),
    keyboard: techPercent(items, i => i.interaction?.keyboard),
    fileCount: computeStats(items, i => i.fileCount),
    totalBytes: computeStats(items, i => i.totalBytes),
  };
}

// ==================== OVERALL ====================
const overall = analyzeCell(analyses);
console.log(`\n=== OVERALL (${analyses.length}) ===`);
console.log(`LOC: avg=${overall.loc.avg}, median=${overall.loc.median}, min=${overall.loc.min}, max=${overall.loc.max}`);
console.log(`Canvas 2D: ${overall.canvas2d.pct}% (${overall.canvas2d.count})`);
console.log(`WebGL: ${overall.webgl.pct}% (${overall.webgl.count})`);
console.log(`SVG: ${overall.svg.pct}% (${overall.svg.count})`);
console.log(`Web Audio: ${overall.webAudio.pct}% (${overall.webAudio.count})`);
console.log(`Three.js: ${overall.threeJs.pct}% (${overall.threeJs.count})`);
console.log(`CSS Anim: ${overall.cssAnimations.pct}% (${overall.cssAnimations.count})`);
console.log(`Dark BG: ${overall.darkBg.pct}% (${overall.darkBg.count})`);
console.log(`Light BG: ${overall.lightBg.pct}% (${overall.lightBg.count})`);

// ==================== BY CONDITION ====================
console.log('\n=== BY CONDITION ===');
const byCondition = {};
for (const cond of conditions) {
  const items = analyses.filter(a => a.condition === cond);
  byCondition[cond] = analyzeCell(items);
  const s = byCondition[cond];
  console.log(`\nCond ${cond} (${items.length}):`);
  console.log(`  LOC: avg=${s.loc.avg}, med=${s.loc.median}`);
  console.log(`  Canvas2D: ${s.canvas2d.pct}% | WebGL: ${s.webgl.pct}% | SVG: ${s.svg.pct}% | Audio: ${s.webAudio.pct}%`);
  console.log(`  Dark BG: ${s.darkBg.pct}% | Light BG: ${s.lightBg.pct}%`);
  console.log(`  Three.js: ${s.threeJs.pct}% | CSS Anim: ${s.cssAnimations.pct}%`);
  console.log(`  Top BG: ${s.bgColors.slice(0,5).map(([c,n]) => `${c}(${n})`).join(', ')}`);
}

// ==================== BY MODEL ====================
console.log('\n=== BY MODEL ===');
const byModel = {};
for (const model of models) {
  const items = analyses.filter(a => a.model === model);
  byModel[model] = analyzeCell(items);
  const s = byModel[model];
  console.log(`\n${model} (${items.length}):`);
  console.log(`  LOC: avg=${s.loc.avg}, med=${s.loc.median}`);
  console.log(`  Canvas2D: ${s.canvas2d.pct}% | WebGL: ${s.webgl.pct}% | SVG: ${s.svg.pct}% | Audio: ${s.webAudio.pct}%`);
  console.log(`  Dark BG: ${s.darkBg.pct}% | Light BG: ${s.lightBg.pct}%`);
  console.log(`  Top BG: ${s.bgColors.slice(0,5).map(([c,n]) => `${c}(${n})`).join(', ')}`);
}

// ==================== HEATMAP ====================
console.log('\n=== TECH HEATMAP (condition x model) ===\n');
console.log('Cell         | Canvas2D | WebGL   | SVG     | Audio   | DarkBG  | LOC avg | LOC med');
console.log('-------------|----------|---------|---------|---------|---------|---------|--------');

const byCell = {};
for (const cond of conditions) {
  for (const model of models) {
    const key = `${cond}-${model}`;
    const items = analyses.filter(a => a.condition === cond && a.model === model);
    byCell[key] = analyzeCell(items);
    const s = byCell[key];
    const row = [
      key.padEnd(12),
      `${s.canvas2d.pct}%`.padEnd(8),
      `${s.webgl.pct}%`.padEnd(7),
      `${s.svg.pct}%`.padEnd(7),
      `${s.webAudio.pct}%`.padEnd(7),
      `${s.darkBg.pct}%`.padEnd(7),
      String(s.loc.avg || 'n/a').padEnd(7),
      String(s.loc.median || 'n/a'),
    ];
    console.log(row.join(' | '));
  }
}

// ==================== BACKGROUND COLOR DEEP DIVE ====================
console.log('\n=== BACKGROUND COLOR DEEP DIVE ===\n');

// Count #050510 specifically (the CLAUDE.md gallery bg)
const galleryBg = analyses.filter(a => a.backgroundColor === '#050510').length;
console.log(`#050510 (gallery bg): ${galleryBg}/${analyses.length} (${((galleryBg/analyses.length)*100).toFixed(1)}%)`);

// Per condition
for (const cond of conditions) {
  const items = analyses.filter(a => a.condition === cond);
  const count = items.filter(a => a.backgroundColor === '#050510').length;
  console.log(`  Cond ${cond}: ${count}/${items.length}`);
}

// Per model for #050510
console.log('\n#050510 by model:');
for (const model of models) {
  const items = analyses.filter(a => a.model === model);
  const count = items.filter(a => a.backgroundColor === '#050510').length;
  console.log(`  ${model}: ${count}/${items.length}`);
}

// Claude's signature color
console.log('\nClaude top 10 background colors:');
const claudeItems = analyses.filter(a => a.model === 'Claude');
for (const [color, count] of bgColorDistribution(claudeItems).slice(0, 10)) {
  console.log(`  ${count} (${((count/claudeItems.length)*100).toFixed(1)}%): ${color}`);
}

// Condition C bg colors (anti-default, no dark bg)
console.log('\nCondition C (anti-default) top 10 bg colors:');
const condCItems = analyses.filter(a => a.condition === 'C');
for (const [color, count] of bgColorDistribution(condCItems).slice(0, 10)) {
  console.log(`  ${count} (${((count/condCItems.length)*100).toFixed(1)}%): ${color}`);
}

// Write results
const results = { overall, byCondition, byModel, byCell };
writeFileSync(join(OUT_DIR, '_tech_summary.json'), JSON.stringify(results, null, 2));
console.log('\nWrote _tech_summary.json');
