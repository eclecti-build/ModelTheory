#!/usr/bin/env node

/**
 * Migrates dataset/exhibits.json into a SQLite database.
 *
 * Usage:
 *   node scripts/db/migrate.mjs              # creates data/exhibits.db
 *   node scripts/db/migrate.mjs --force      # drops and recreates
 *   node scripts/db/migrate.mjs --dry-run    # prints stats, no write
 */

import { readFileSync, existsSync, mkdirSync, unlinkSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import Database from 'better-sqlite3';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '../..');

const DATASET_PATH = resolve(ROOT, 'dataset/exhibits.json');
const SCHEMA_PATH = resolve(ROOT, 'scripts/db/schema.sql');
const DB_DIR = resolve(ROOT, 'data');
const DB_PATH = resolve(DB_DIR, 'exhibits.db');

const args = process.argv.slice(2);
const force = args.includes('--force');
const dryRun = args.includes('--dry-run');

// ── Load source data ──────────────────────────────────────
if (!existsSync(DATASET_PATH)) {
  console.error(`Dataset not found: ${DATASET_PATH}`);
  console.error('Run scripts/package-dataset.mjs first to generate it.');
  process.exit(1);
}

const exhibits = JSON.parse(readFileSync(DATASET_PATH, 'utf-8'));
console.log(`Loaded ${exhibits.length} exhibits from dataset/exhibits.json`);

if (dryRun) {
  const models = {};
  const groups = {};
  for (const e of exhibits) {
    models[e.model] = (models[e.model] || 0) + 1;
    groups[e.batchGroup] = (groups[e.batchGroup] || 0) + 1;
  }
  console.log('\nBy model:', models);
  console.log('By batch group:', groups);
  console.log(`\nDry run complete. No database written.`);
  process.exit(0);
}

// ── Prepare database ──────────────────────────────────────
if (!existsSync(DB_DIR)) mkdirSync(DB_DIR, { recursive: true });

if (force) {
  for (const suffix of ['', '-wal', '-shm']) {
    const p = DB_PATH + suffix;
    if (existsSync(p)) unlinkSync(p);
  }
  console.log('Removed existing database (--force)');
}

if (existsSync(DB_PATH) && !force) {
  console.error(`Database already exists: ${DB_PATH}`);
  console.error('Use --force to overwrite.');
  process.exit(1);
}

const db = new Database(DB_PATH);

// WAL mode for better concurrent read performance
db.pragma('journal_mode = WAL');

// ── Apply schema ──────────────────────────────────────────
const schema = readFileSync(SCHEMA_PATH, 'utf-8');
db.exec(schema);
console.log('Schema applied');

// ── Column whitelist (must match schema.sql) ─────────────
const COLUMNS = [
  'slug', 'title', 'model', 'modelVersion', 'description', 'date', 'tags',
  'published', 'tool', 'guardrails', 'batchId', 'batchGroup', 'condition',
  'creation_modelId', 'creation_turns', 'creation_tool',
  'creation_contextWindowSize', 'creation_contextUtilization',
  'creation_durationMinutes', 'creation_costUsd',
  'fileCount', 'totalBytes', 'linesOfCode', 'lines_html', 'lines_js', 'lines_css',
  'tech_canvas2d', 'tech_webgl', 'tech_svg', 'tech_webAudio',
  'tech_threeJs', 'tech_webWorkers', 'tech_cssAnimations', 'tech_webAssembly',
  'input_mouse', 'input_touch', 'input_keyboard', 'input_click', 'input_scroll',
  'mobile_hasViewportMeta', 'mobile_hasTouchEvents',
  'mobile_hasMediaQueries', 'mobile_hasMatchMedia',
  'backgroundColor', 'accentColors', 'cdnUrls', 'instructionText', 'extractedTitle',
];

if (exhibits.length === 0) {
  console.error('Dataset is empty. Nothing to migrate.');
  process.exit(1);
}

const columns = COLUMNS;

// Boolean fields that need 0/1 conversion from JSON true/false
const booleanFields = new Set([
  'published', 'guardrails',
  'tech_canvas2d', 'tech_webgl', 'tech_svg', 'tech_webAudio',
  'tech_threeJs', 'tech_webWorkers', 'tech_cssAnimations', 'tech_webAssembly',
  'input_mouse', 'input_touch', 'input_keyboard', 'input_click', 'input_scroll',
  'mobile_hasViewportMeta', 'mobile_hasTouchEvents',
  'mobile_hasMediaQueries', 'mobile_hasMatchMedia',
]);

// ── Build insert statement ────────────────────────────────
const placeholders = columns.map(() => '?').join(', ');
const insert = db.prepare(
  `INSERT INTO exhibits (${columns.join(', ')}) VALUES (${placeholders})`
);

// ── Insert all rows in a transaction ──────────────────────
const insertAll = db.transaction((rows) => {
  let count = 0;
  for (const row of rows) {
    const values = columns.map((col) => {
      const val = row[col];
      if (val === null || val === undefined) return null;
      if (booleanFields.has(col)) return val ? 1 : 0;
      return val;
    });
    insert.run(...values);
    count++;
  }
  return count;
});

const inserted = insertAll(exhibits);
console.log(`Inserted ${inserted} exhibits`);

// ── Verify ────────────────────────────────────────────────
const totalRow = db.prepare('SELECT COUNT(*) as count FROM exhibits').get();
const publishedRow = db.prepare('SELECT COUNT(*) as count FROM exhibits WHERE published = 1').get();
const modelRows = db.prepare('SELECT model, COUNT(*) as count FROM exhibits GROUP BY model ORDER BY count DESC').all();

console.log(`\nVerification:`);
console.log(`  Total rows:     ${totalRow.count}`);
console.log(`  Published:      ${publishedRow.count}`);
console.log(`  By model:`);
for (const r of modelRows) {
  console.log(`    ${r.model.padEnd(10)} ${r.count}`);
}

db.close();
console.log(`\nDatabase written to: ${DB_PATH}`);
