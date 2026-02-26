#!/usr/bin/env node
/**
 * screenshot-batch.mjs - Batch screenshot runner for all exhibits.
 *
 * Usage:
 *   node scripts/screenshot-batch.mjs
 *   node scripts/screenshot-batch.mjs --concurrency 5
 *   node scripts/screenshot-batch.mjs --force              # overwrite existing
 *   node scripts/screenshot-batch.mjs --slugs a,b,c        # specific slugs only
 *   node scripts/screenshot-batch.mjs --port 3001
 */

import { chromium } from 'playwright';
import { readdirSync, existsSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createPool } from './batch-lib.mjs';

const __dirname = resolve(fileURLToPath(import.meta.url), '..');
const ROOT = resolve(__dirname, '..');
const EXHIBITS_DIR = resolve(ROOT, 'public/exhibits');

function parseArgs(argv) {
  const args = { _: [] };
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
    } else {
      args._.push(token);
    }
  }
  return args;
}

async function captureExhibit(browser, slug, port) {
  const url = `http://localhost:${port}/exhibits/${slug}/index.html`;
  const output = resolve(EXHIBITS_DIR, slug, 'thumbnail.png');

  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 1,
  });
  const page = await context.newPage();

  try {
    await page.goto(url, { waitUntil: 'networkidle', timeout: 30000 });
    await page.waitForTimeout(3000);
    await page.mouse.move(640, 400);
    await page.waitForTimeout(500);
    await page.screenshot({ path: output, type: 'png' });
    return { slug, status: 'ok' };
  } catch (err) {
    return { slug, status: 'error', error: err.message };
  } finally {
    await context.close();
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const concurrency = args.concurrency ? Number(args.concurrency) : 4;
  const port = args.port || '3000';
  const force = !!args.force;
  const slugFilter = args.slugs ? args.slugs.split(',').map((s) => s.trim()) : null;

  // Get all exhibit slugs
  let allSlugs;
  try {
    allSlugs = readdirSync(EXHIBITS_DIR).filter((entry) => {
      const stat = statSync(resolve(EXHIBITS_DIR, entry));
      return stat.isDirectory() && existsSync(resolve(EXHIBITS_DIR, entry, 'index.html'));
    });
  } catch (err) {
    console.error(`Cannot read exhibits directory: ${err.message}`);
    process.exit(1);
  }

  // Filter
  let slugs = slugFilter ? allSlugs.filter((s) => slugFilter.includes(s)) : allSlugs;

  // Skip existing unless force
  let skipped = 0;
  if (!force) {
    const before = slugs.length;
    slugs = slugs.filter((s) => !existsSync(resolve(EXHIBITS_DIR, s, 'thumbnail.png')));
    skipped = before - slugs.length;
  }

  console.log(`Screenshot batch`);
  console.log(`  Total exhibits:  ${allSlugs.length}`);
  console.log(`  To capture:      ${slugs.length}`);
  console.log(`  Skipped (exist): ${skipped}`);
  console.log(`  Concurrency:     ${concurrency}`);
  console.log(`  Port:            ${port}`);
  console.log('');

  if (slugs.length === 0) {
    console.log('Nothing to capture.');
    return;
  }

  // Launch shared browser
  const browser = await chromium.launch({ headless: true });

  const runPool = createPool(concurrency);
  const tasks = slugs.map((slug) => async () => {
    const result = await captureExhibit(browser, slug, port);
    if (result.status === 'ok') {
      process.stdout.write(`  [ok]    ${result.slug}\n`);
    } else {
      process.stdout.write(`  [error] ${result.slug}: ${result.error}\n`);
    }
    return result;
  });

  const results = await runPool(tasks);
  await browser.close();

  // Summary
  const successes = results.filter((r) => r.result?.status === 'ok').length;
  const errors = results.filter((r) => r.result?.status === 'error' || r.error).length;

  console.log(`\nDone. Captured: ${successes} | Errors: ${errors} | Skipped: ${skipped}`);

  // Try to resize with sharp if available
  try {
    const sharp = (await import('sharp')).default;
    console.log('\nResizing thumbnails to 640x400...');
    let resized = 0;
    for (const slug of slugs) {
      const thumbPath = resolve(EXHIBITS_DIR, slug, 'thumbnail.png');
      if (!existsSync(thumbPath)) continue;
      try {
        const buffer = await sharp(thumbPath)
          .resize(640, 400, { fit: 'cover' })
          .png({ quality: 80, compressionLevel: 9 })
          .toBuffer();
        const { writeFileSync } = await import('node:fs');
        writeFileSync(thumbPath, buffer);
        resized++;
      } catch {}
    }
    console.log(`Resized: ${resized}`);
  } catch {
    console.log('\nNote: Install sharp (`npm i -D sharp`) for automatic thumbnail resizing.');
  }
}

main();
