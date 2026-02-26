#!/usr/bin/env node
/**
 * screenshot-grid.mjs - Generate a composite grid image of exhibit thumbnails.
 * 5 rows (model families) x 10 columns (randomly sampled exhibits).
 *
 * Usage:
 *   node scripts/screenshot-grid.mjs
 *   node scripts/screenshot-grid.mjs --output docs/screenshot-grid.png
 *   node scripts/screenshot-grid.mjs --mapping .batch/analysis/_summary.json
 *
 * Requires: sharp (npm i -D sharp)
 */

import { readFileSync, readdirSync, existsSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = resolve(fileURLToPath(import.meta.url), '..');
const ROOT = resolve(__dirname, '..');
const EXHIBITS_DIR = resolve(ROOT, 'public/exhibits');
const REGISTRY_PATH = resolve(ROOT, 'src/lib/exhibits.ts');

const MODEL_FAMILIES = ['Claude', 'GPT', 'Gemini', 'Kimi', 'Grok'];
const COLS = 10;
const CELL_W = 128;
const CELL_H = 80;
const GAP = 2;
const LABEL_W = 80;

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token.startsWith('--')) {
      const key = token.slice(2);
      const next = argv[i + 1];
      if (next && !next.startsWith('--')) {
        args[key] = next;
        i++;
      } else {
        args[key] = true;
      }
    }
  }
  return args;
}

function getModelForSlug(registrySource) {
  // Parse slug -> model mapping from exhibits.ts
  const mapping = {};
  const blocks = registrySource.matchAll(/slug:\s*'([^']+)'[\s\S]*?model:\s*'([^']+)'/g);
  for (const m of blocks) {
    mapping[m[1]] = m[2];
  }
  return mapping;
}

function shuffleArray(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const output = args.output || resolve(ROOT, 'docs/screenshot-grid.png');

  let sharp;
  try {
    sharp = (await import('sharp')).default;
  } catch {
    console.error('sharp is required. Install with: npm i -D sharp');
    process.exit(1);
  }

  // Build slug -> model mapping
  console.log('Reading exhibit registry...');
  const registrySource = readFileSync(REGISTRY_PATH, 'utf8');
  const slugToModel = getModelForSlug(registrySource);

  // Find exhibits with thumbnails, grouped by model
  const byModel = {};
  for (const family of MODEL_FAMILIES) {
    byModel[family] = [];
  }

  const allSlugs = readdirSync(EXHIBITS_DIR).filter((s) =>
    existsSync(resolve(EXHIBITS_DIR, s, 'thumbnail.png'))
  );

  for (const slug of allSlugs) {
    const model = slugToModel[slug];
    if (model && byModel[model]) {
      byModel[model].push(slug);
    }
  }

  console.log('Exhibits with thumbnails per model:');
  for (const [model, slugs] of Object.entries(byModel)) {
    console.log(`  ${model}: ${slugs.length}`);
  }

  // Sample 10 per model
  const grid = [];
  for (const family of MODEL_FAMILIES) {
    const available = byModel[family];
    const sampled = shuffleArray(available).slice(0, COLS);
    if (sampled.length < COLS) {
      console.warn(`  Warning: ${family} only has ${sampled.length} thumbnails (need ${COLS})`);
    }
    grid.push({ family, slugs: sampled });
  }

  // Compose grid image
  const totalW = LABEL_W + COLS * (CELL_W + GAP) - GAP;
  const totalH = MODEL_FAMILIES.length * (CELL_H + GAP) - GAP;

  // Create base image
  const composites = [];

  for (let row = 0; row < grid.length; row++) {
    const { family, slugs } = grid[row];
    const y = row * (CELL_H + GAP);

    // Add label as an SVG overlay
    const labelSvg = `<svg width="${LABEL_W}" height="${CELL_H}">
      <rect width="${LABEL_W}" height="${CELL_H}" fill="#050510"/>
      <text x="${LABEL_W - 8}" y="${CELL_H / 2 + 4}" fill="#7a7a8e"
            font-family="monospace" font-size="10" text-anchor="end">${family}</text>
    </svg>`;
    composites.push({
      input: Buffer.from(labelSvg),
      left: 0,
      top: y,
    });

    for (let col = 0; col < slugs.length; col++) {
      const slug = slugs[col];
      const thumbPath = resolve(EXHIBITS_DIR, slug, 'thumbnail.png');
      const x = LABEL_W + col * (CELL_W + GAP);

      try {
        const resized = await sharp(thumbPath)
          .resize(CELL_W, CELL_H, { fit: 'cover' })
          .toBuffer();
        composites.push({ input: resized, left: x, top: y });
      } catch (err) {
        console.warn(`  Skipping ${slug}: ${err.message}`);
      }
    }
  }

  // Create the final image
  mkdirSync(dirname(output), { recursive: true });
  await sharp({
    create: {
      width: totalW,
      height: totalH,
      channels: 4,
      background: { r: 5, g: 5, b: 16, alpha: 1 },
    },
  })
    .composite(composites)
    .png({ compressionLevel: 9 })
    .toFile(output);

  console.log(`\nGrid saved: ${output}`);
  console.log(`  Size: ${totalW}x${totalH}`);
}

main();
