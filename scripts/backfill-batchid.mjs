#!/usr/bin/env node
/**
 * One-time script to backfill batchId into exhibits.ts registry entries.
 * Reads all .batch/*.json manifests, builds a slug→batchId map from
 * completed items, then inserts `batchId: '<id>',` after the guardrails
 * line for each matching entry in exhibits.ts.
 *
 * Usage: node scripts/backfill-batchid.mjs [--dry-run]
 */

import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const BATCH_DIR = resolve(ROOT, '.batch');
const REGISTRY_PATH = resolve(ROOT, 'src/lib/exhibits.ts');

const dryRun = process.argv.includes('--dry-run');

// 1. Build slug -> batchId map from all manifests
const slugToBatch = new Map();
const manifestFiles = readdirSync(BATCH_DIR).filter((f) => f.endsWith('.json'));

for (const file of manifestFiles) {
  const manifest = JSON.parse(readFileSync(resolve(BATCH_DIR, file), 'utf8'));
  if (!manifest.batchId || !Array.isArray(manifest.items)) continue;
  for (const item of manifest.items) {
    if (item.status === 'completed' && item.slug) {
      slugToBatch.set(item.slug, manifest.batchId);
    }
  }
}

process.stdout.write(`Found ${slugToBatch.size} completed slugs across ${manifestFiles.length} manifests.\n`);

// 2. Read exhibits.ts and insert batchId after guardrails lines
let source = readFileSync(REGISTRY_PATH, 'utf8');
let tagged = 0;
let alreadyTagged = 0;
let unmatched = 0;

// Find all exhibit blocks and their slugs
const slugPattern = /slug:\s*'([^']+)'/g;
let match;
const slugsInRegistry = [];
while ((match = slugPattern.exec(source)) !== null) {
  slugsInRegistry.push(match[1]);
}

for (const slug of slugsInRegistry) {
  const batchId = slugToBatch.get(slug);
  if (!batchId) {
    unmatched++;
    continue;
  }

  // Check if already has a batchId
  const blockStart = source.indexOf(`slug: '${slug}'`);
  const blockEnd = source.indexOf('},', blockStart);
  const block = source.slice(blockStart, blockEnd);
  if (block.includes('batchId:')) {
    alreadyTagged++;
    continue;
  }

  // Insert batchId after the guardrails line for this entry
  const guardrailsInBlock = block.indexOf('guardrails:');
  if (guardrailsInBlock === -1) {
    process.stdout.write(`  Warning: no guardrails line for slug '${slug}', skipping.\n`);
    continue;
  }

  // Find the end of the guardrails line (next newline after guardrails:)
  const absGuardrails = blockStart + guardrailsInBlock;
  const lineEnd = source.indexOf('\n', absGuardrails);
  const insertion = `\n    batchId: '${batchId}',`;
  source = source.slice(0, lineEnd) + insertion + source.slice(lineEnd);
  tagged++;
}

process.stdout.write(`\nResults:\n`);
process.stdout.write(`  Tagged:         ${tagged}\n`);
process.stdout.write(`  Already tagged: ${alreadyTagged}\n`);
process.stdout.write(`  Unmatched:      ${unmatched} (pre-batch exhibits)\n`);

if (dryRun) {
  process.stdout.write(`\n[DRY RUN] No changes written.\n`);
} else {
  writeFileSync(REGISTRY_PATH, source, 'utf8');
  process.stdout.write(`\nWrote updated registry to ${REGISTRY_PATH}\n`);
}
