#!/usr/bin/env node

/**
 * package-dataset.mjs
 *
 * Parses the exhibit registry from src/lib/exhibits.ts, merges per-exhibit
 * analysis data from .batch/analysis/, and writes a clean dataset to dataset/.
 *
 * Outputs:
 *   dataset/exhibits.json              - merged exhibit records (all 3 batches + pre-batch + pilot)
 *   dataset/statistics.json            - legacy statistical tests (N=407, historical artifact)
 *   dataset/statistics_canonical.json  - canonical stats for Batches 001 and 002 (N=1,138)
 *   dataset/statistics_batch003.json   - stats for Batch 003 sterile replication (N=353 generated, 352 published)
 *   dataset/conditions.json            - Batch 002 (A-E) + Batch 003 (Control-Sterile, Forced-Iteration) descriptions
 *
 * Usage: node scripts/package-dataset.mjs
 */

import { readFileSync, writeFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT = join(__dirname, '..');

// ─── Paths ───────────────────────────────────────────────

const EXHIBITS_TS = join(ROOT, 'src', 'lib', 'exhibits.ts');
const ANALYSIS_DIR = join(ROOT, '.batch', 'analysis');
const STATISTICS_FILE = join(ANALYSIS_DIR, '_statistics.json');
const STATISTICS_CANONICAL = join(ANALYSIS_DIR, '_statistics_batch002.json');
const STATISTICS_BATCH003 = join(ANALYSIS_DIR, '_batch003_statistics.json');
const SUMMARY_FILE = join(ANALYSIS_DIR, '_summary.json');
const OUT_DIR = join(ROOT, 'dataset');

// ─── Condition descriptions (Batch 002) ──────────────────

const CONDITIONS = {
  // Batch 002 conditions (prompt ablation)
  A: {
    name: 'Control',
    batch: '002',
    description:
      'Standard preamble with creative freedom language and shuffled tech list. Identical to Batch 001 prompt.',
  },
  B: {
    name: 'Stripped',
    batch: '002',
    description:
      'Minimal preamble. Only sandbox constraints. No creative freedom language, no gallery context, no encouragement.',
  },
  C: {
    name: 'Anti-Default',
    batch: '002',
    description:
      'Standard preamble plus explicit prohibition of Canvas 2D and dark backgrounds.',
  },
  D: {
    name: 'Expanded Awareness',
    batch: '002',
    description:
      'Standard preamble plus expanded per-technology descriptions highlighting creative strengths of each API (Canvas 2D, WebGL, SVG, CSS, Web Audio, Three.js, Web Workers, WebAssembly). Encourages exploration without prohibiting defaults.',
  },
  E: {
    name: 'Forced Iteration',
    batch: '002',
    description:
      'Standard preamble plus mandatory self-review. Model must build a first draft, critique it, then rebuild from scratch.',
  },
  // Batch 003 conditions (sterile workspace replication)
  'Control-Sterile': {
    name: 'Control-Sterile',
    batch: '003',
    description:
      'Standard preamble executed in a sterile workspace (empty directory, no CLAUDE.md, no gallery files). Tests whether Batch 001 defaults replicate without any project context.',
    methodology:
      'Each agent invocation ran in an empty temporary directory with no CLAUDE.md file, no gallery shell source files, no existing exhibits, and no visible exhibit registry. The preamble text was SHA-256 hashed and frozen before execution; the hash is recorded per manifest item. Post-run audits of every agent log classified every file read and confirmed zero cross-contamination violations across the 352 published exhibits. One of the 353 generated exhibits (q4z-hgl, GPT Forced-Iteration) was audit-rejected because the agent read its own output directory during generation (self-contamination) and is excluded from this release.',
  },
  'Forced-Iteration': {
    name: 'Forced-Iteration',
    batch: '003',
    description:
      'Standard preamble plus mandatory self-review, executed in a sterile workspace. Model must build, critique, then rebuild from scratch. Tests whether iteration breaks defaults when project context is absent.',
    methodology:
      'Identical workspace isolation to Control-Sterile (empty directory, no CLAUDE.md, no gallery shell files, no existing exhibits, no registry context). After building a first version, the agent was instructed to self-critique against four structured questions, delete the first version, and rebuild from scratch. The preamble text was SHA-256 hashed and frozen before execution. Post-run audits confirmed zero cross-contamination violations across the 352 published exhibits; one generated exhibit (q4z-hgl, GPT) was audit-rejected for self-contamination and excluded from this release.',
  },
};

// ─── Parse exhibits from TypeScript source ───────────────

function parseExhibits(source) {
  // Find the exhibits array start — skip past the type annotation Exhibit[]
  const marker = 'export const exhibits: Exhibit[] = [';
  const markerIdx = source.indexOf(marker);
  if (markerIdx === -1) {
    throw new Error('Could not find exhibits array in source file');
  }

  // Start scanning from the opening [ of the array literal (end of marker - 1)
  const openBracket = markerIdx + marker.length - 1;

  // Find the matching close bracket by tracking nesting
  let depth = 0;
  let arrayBodyStart = -1;
  let arrayBodyEnd = -1;
  for (let i = openBracket; i < source.length; i++) {
    if (source[i] === '[') {
      if (depth === 0) arrayBodyStart = i + 1;
      depth++;
    } else if (source[i] === ']') {
      depth--;
      if (depth === 0) {
        arrayBodyEnd = i;
        break;
      }
    }
  }

  if (arrayBodyEnd === -1) {
    throw new Error('Could not find end of exhibits array');
  }

  const arrayBody = source.slice(arrayBodyStart, arrayBodyEnd);

  // Split into individual exhibit objects by finding top-level { ... } blocks
  const exhibits = [];
  depth = 0;
  let objStart = -1;

  for (let i = 0; i < arrayBody.length; i++) {
    const ch = arrayBody[i];
    if (ch === '{') {
      if (depth === 0) objStart = i;
      depth++;
    } else if (ch === '}') {
      depth--;
      if (depth === 0 && objStart !== -1) {
        const objStr = arrayBody.slice(objStart, i + 1);
        const parsed = parseExhibitObject(objStr);
        if (parsed) exhibits.push(parsed);
        objStart = -1;
      }
    }
  }

  return exhibits;
}

function parseExhibitObject(objStr) {
  // Parse a JS object literal into a plain object.
  // We handle nested objects (creation: { ... }) and arrays (tags: [...]).

  const exhibit = {};

  // Extract simple string fields
  const stringFields = [
    'slug',
    'title',
    'model',
    'modelVersion',
    'description',
    'date',
    'entryPoint',
    'thumbnail',
    'tool',
    'batchId',
    'condition',
  ];

  for (const field of stringFields) {
    const regex = new RegExp(
      `${field}:\\s*'([^'\\\\]*(?:\\\\.[^'\\\\]*)*)'|${field}:\\s*"([^"\\\\]*(?:\\\\.[^"\\\\]*)*)"`,
    );
    const match = objStr.match(regex);
    if (match) {
      exhibit[field] = (match[1] ?? match[2]).replace(/\\(.)/g, '$1');
    }
  }

  // Extract boolean fields
  const boolFields = ['published', 'guardrails'];
  for (const field of boolFields) {
    const regex = new RegExp(`${field}:\\s*(true|false)`);
    const match = objStr.match(regex);
    if (match) {
      exhibit[field] = match[1] === 'true';
    }
  }

  // Extract tags array
  const tagsMatch = objStr.match(/tags:\s*\[([^\]]*)\]/);
  if (tagsMatch) {
    const tagsStr = tagsMatch[1];
    exhibit.tags = [...tagsStr.matchAll(/'([^'\\]*(?:\\.[^'\\]*)*)'/g)].map((m) => m[1].replace(/\\(.)/g, '$1'));
    if (exhibit.tags.length === 0) {
      exhibit.tags = [...tagsStr.matchAll(/"([^"]*)"/g)].map((m) => m[1]);
    }
  }

  // Extract nested creation object
  const creationMatch = objStr.match(/creation:\s*\{([^}]*(?:\{[^}]*\}[^}]*)*)\}/);
  if (creationMatch) {
    const cStr = creationMatch[1];
    const creation = {};

    // String fields in creation
    for (const field of ['modelId', 'tool']) {
      const regex = new RegExp(`${field}:\\s*'([^'\\\\]*(?:\\\\.[^'\\\\]*)*)'|${field}:\\s*"([^"\\\\]*(?:\\\\.[^"\\\\]*)*)"`);
      const m = cStr.match(regex);
      if (m) creation[field] = (m[1] ?? m[2]).replace(/\\(.)/g, '$1');
    }

    // Number fields in creation
    for (const field of [
      'turns',
      'contextWindowSize',
      'contextUtilization',
      'durationMinutes',
      'costUsd',
    ]) {
      const regex = new RegExp(`${field}:\\s*([\\d.]+)`);
      const m = cStr.match(regex);
      if (m) creation[field] = parseFloat(m[1]);
    }

    if (Object.keys(creation).length > 0) {
      exhibit.creation = creation;
    }
  }

  // Must have a slug to be valid
  if (!exhibit.slug) return null;

  return exhibit;
}

// ─── Derive condition from batchId ───────────────────────

function getCondition(exhibit) {
  // Batch 003 stores condition directly on the exhibit object
  if (exhibit.condition) return exhibit.condition;
  // Batch 002 encodes condition as a letter (A-E) in the batchId
  if (!exhibit.batchId) return null;
  const match = exhibit.batchId.match(/multi-cond([A-E])/);
  return match ? match[1] : null;
}

function getBatchGroup(exhibit) {
  if (!exhibit.batchId) return 'original';
  // Batch 003 batchIds also start with "multi-cond" (e.g. "multi-condControl-Sterile-180-..."),
  // so this Control-Sterile/Forced-Iteration check MUST run before the Batch 002 check below.
  if (exhibit.batchId.includes('Control-Sterile') || exhibit.batchId.includes('Forced-Iteration')) return 'batch-003';
  // Batch 002: prompt ablation conditions A-E (e.g. "multi-condA-...")
  if (exhibit.batchId.startsWith('multi-cond')) return 'batch-002';
  if (exhibit.batchId.startsWith('multi-')) return 'mixed';
  return 'batch-001';
}

// ─── Merge analysis data ────────────────────────────────

function loadAnalysis(slug) {
  const filePath = join(ANALYSIS_DIR, `${slug}.json`);
  if (!existsSync(filePath)) return null;
  try {
    return JSON.parse(readFileSync(filePath, 'utf-8'));
  } catch {
    return null;
  }
}

function mergeExhibitWithAnalysis(exhibit, analysis) {
  const creation = exhibit.creation ?? {};
  const linesPerFileType = analysis?.linesPerFileType ?? {};
  const technology = analysis?.technology ?? {};
  const interaction = analysis?.interaction ?? {};
  const mobile = analysis?.mobile ?? {};

  // Flatten to match HuggingFace dataset schema (no nested objects).
  // Arrays are joined as comma-separated strings for dataset viewer compatibility.
  const record = {
    // Registry fields
    slug: exhibit.slug,
    title: exhibit.title,
    model: exhibit.model,
    modelVersion: exhibit.modelVersion ?? null,
    description: exhibit.description,
    date: exhibit.date,
    tags: Array.isArray(exhibit.tags) ? exhibit.tags.join(', ') : (exhibit.tags ?? ''),
    published: exhibit.published ?? false,
    tool: exhibit.tool ?? null,
    guardrails: exhibit.guardrails ?? false,
    batchId: exhibit.batchId ?? null,
    batchGroup: getBatchGroup(exhibit),
    condition: getCondition(exhibit),

    // Creation metrics (flattened)
    creation_modelId: creation.modelId ?? null,
    creation_turns: creation.turns ?? null,
    creation_tool: creation.tool ?? null,
    creation_contextWindowSize: creation.contextWindowSize ?? null,
    creation_contextUtilization: creation.contextUtilization ?? null,
    creation_durationMinutes: creation.durationMinutes ?? null,
    creation_costUsd: creation.costUsd ?? null,

    // Analysis data (flattened, null/defaults if no analysis file)
    fileCount: analysis?.fileCount ?? null,
    totalBytes: analysis?.totalBytes ?? null,
    linesOfCode: analysis?.linesOfCode ?? null,
    lines_html: linesPerFileType['.html'] ?? 0,
    lines_js: linesPerFileType['.js'] ?? 0,
    lines_css: linesPerFileType['.css'] ?? 0,

    // Technology flags
    tech_canvas2d: technology.canvas2d ?? false,
    tech_webgl: technology.webgl ?? false,
    tech_svg: technology.svg ?? false,
    tech_webAudio: technology.webAudio ?? false,
    tech_threeJs: technology.threeJs ?? false,
    tech_webWorkers: technology.webWorkers ?? false,
    tech_cssAnimations: technology.cssAnimations ?? false,
    tech_webAssembly: technology.webAssembly ?? false,

    // Interaction flags
    input_mouse: interaction.mouse ?? false,
    input_touch: interaction.touch ?? false,
    input_keyboard: interaction.keyboard ?? false,
    input_click: interaction.click ?? false,
    input_scroll: interaction.scroll ?? false,

    // Mobile flags
    mobile_hasViewportMeta: mobile.hasViewportMeta ?? false,
    mobile_hasTouchEvents: mobile.hasTouchEvents ?? false,
    mobile_hasMediaQueries: mobile.hasMediaQueries ?? false,
    mobile_hasMatchMedia: mobile.hasMatchMedia ?? false,

    // Extracted content
    backgroundColor: analysis?.backgroundColor ?? null,
    accentColors: Array.isArray(analysis?.accentColors) ? analysis.accentColors.join(', ') : (analysis?.accentColors ?? ''),
    cdnUrls: Array.isArray(analysis?.cdnUrls) ? analysis.cdnUrls.join(', ') : (analysis?.cdnUrls ?? ''),
    instructionText: Array.isArray(analysis?.instructionText) ? analysis.instructionText.join(' | ') : (analysis?.instructionText ?? ''),
    extractedTitle: analysis?.extractedTitle ?? '',
  };

  return record;
}

// ─── Main ────────────────────────────────────────────────

function main() {
  console.log('Model Theory Dataset Packager');
  console.log('─'.repeat(40));

  // 1. Parse exhibits from registry
  console.log('\nReading exhibit registry...');
  const source = readFileSync(EXHIBITS_TS, 'utf-8');
  const exhibits = parseExhibits(source);
  console.log(`  Parsed ${exhibits.length} exhibits from registry`);

  // 2. Merge with analysis data
  console.log('\nMerging analysis data...');
  let analysisMatches = 0;
  let analysisMisses = 0;

  const records = exhibits.map((exhibit) => {
    const analysis = loadAnalysis(exhibit.slug);
    if (analysis) {
      analysisMatches++;
    } else {
      analysisMisses++;
    }
    return mergeExhibitWithAnalysis(exhibit, analysis);
  });

  console.log(`  Analysis matched: ${analysisMatches}`);
  console.log(`  Analysis missing: ${analysisMisses}`);

  // 3. Compute batch group breakdown
  const groups = {};
  const conditionCounts = {};
  const modelCounts = {};

  for (const r of records) {
    groups[r.batchGroup] = (groups[r.batchGroup] || 0) + 1;
    if (r.condition) {
      conditionCounts[r.condition] = (conditionCounts[r.condition] || 0) + 1;
    }
    modelCounts[r.model] = (modelCounts[r.model] || 0) + 1;
  }

  console.log('\nBatch groups:');
  for (const [group, count] of Object.entries(groups)) {
    console.log(`  ${group}: ${count}`);
  }

  console.log('\nConditions (Batch 002 + 003):');
  for (const [cond, count] of Object.entries(conditionCounts)) {
    console.log(`  ${cond}: ${count}`);
  }

  console.log('\nModels:');
  for (const [model, count] of Object.entries(modelCounts).sort((a, b) => b[1] - a[1])) {
    console.log(`  ${model}: ${count}`);
  }

  // 4. Write exhibits.json
  const exhibitsOut = join(OUT_DIR, 'exhibits.json');
  writeFileSync(exhibitsOut, JSON.stringify(records, null, 2));
  console.log(`\nWrote ${exhibitsOut}`);
  console.log(`  ${records.length} records, ${(Buffer.byteLength(JSON.stringify(records, null, 2)) / 1024).toFixed(0)} KB`);

  // 5. Copy statistics (legacy + canonical)
  const statsLegacyOut = join(OUT_DIR, 'statistics.json');
  if (existsSync(STATISTICS_FILE)) {
    const stats = JSON.parse(readFileSync(STATISTICS_FILE, 'utf-8'));
    writeFileSync(statsLegacyOut, JSON.stringify(stats, null, 2));
    console.log(`Wrote ${statsLegacyOut} (legacy N=407)`);
  } else {
    console.warn('WARNING: Legacy statistics file not found at', STATISTICS_FILE);
  }

  const statsCanonicalOut = join(OUT_DIR, 'statistics_canonical.json');
  if (existsSync(STATISTICS_CANONICAL)) {
    const stats = JSON.parse(readFileSync(STATISTICS_CANONICAL, 'utf-8'));
    writeFileSync(statsCanonicalOut, JSON.stringify(stats, null, 2));
    console.log(`Wrote ${statsCanonicalOut} (canonical, Batches 001+002, N=1,138)`);
  } else {
    console.warn('WARNING: Canonical statistics file not found at', STATISTICS_CANONICAL);
  }

  const statsBatch003Out = join(OUT_DIR, 'statistics_batch003.json');
  if (existsSync(STATISTICS_BATCH003)) {
    const stats = JSON.parse(readFileSync(STATISTICS_BATCH003, 'utf-8'));
    writeFileSync(statsBatch003Out, JSON.stringify(stats, null, 2));
    console.log(`Wrote ${statsBatch003Out} (Batch 003 sterile replication, N=353 generated / 352 published)`);
  } else {
    console.warn('WARNING: Batch 003 statistics file not found at', STATISTICS_BATCH003);
  }

  // 6. Write conditions.json
  const conditionsOut = join(OUT_DIR, 'conditions.json');
  writeFileSync(conditionsOut, JSON.stringify(CONDITIONS, null, 2));
  console.log(`Wrote ${conditionsOut}`);

  // 7. Summary
  console.log('\n' + '─'.repeat(40));
  console.log('Dataset packaging complete.');
  console.log(`  Total exhibits: ${records.length}`);
  console.log(`  With analysis: ${analysisMatches}`);
  console.log(`  Without analysis: ${analysisMisses}`);
  console.log(`  Published: ${records.filter((r) => r.published).length}`);
  console.log(`  Unpublished: ${records.filter((r) => !r.published).length}`);
  console.log(`  Output directory: ${OUT_DIR}`);
}

main();
