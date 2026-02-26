#!/usr/bin/env node
/**
 * screenshot.mjs - Take a screenshot of a single exhibit.
 *
 * Usage:
 *   node scripts/screenshot.mjs <slug>
 *   node scripts/screenshot.mjs <slug> --port 3001
 *   node scripts/screenshot.mjs <slug> --output ./custom-path.png
 */

import { chromium } from 'playwright';
import { resolve } from 'node:path';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const __dirname = resolve(fileURLToPath(import.meta.url), '..');
const ROOT = resolve(__dirname, '..');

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

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const slug = args._[0];
  const port = args.port || '3000';
  const output = args.output || resolve(ROOT, 'public/exhibits', slug, 'thumbnail.png');

  if (!slug) {
    console.error('Usage: node scripts/screenshot.mjs <slug> [--port 3000] [--output path.png]');
    process.exit(1);
  }

  const exhibitDir = resolve(ROOT, 'public/exhibits', slug);
  if (!existsSync(resolve(exhibitDir, 'index.html'))) {
    console.error(`Exhibit not found: ${exhibitDir}/index.html`);
    process.exit(1);
  }

  const url = `http://localhost:${port}/exhibits/${slug}/index.html`;
  console.log(`Capturing: ${slug}`);
  console.log(`  URL:    ${url}`);
  console.log(`  Output: ${output}`);

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 1,
  });
  const page = await context.newPage();

  try {
    // Navigate and wait for network to settle
    await page.goto(url, { waitUntil: 'networkidle', timeout: 30000 });

    // Wait for animations to initialize
    await page.waitForTimeout(3000);

    // Inject synthetic mousemove to center viewport
    await page.mouse.move(640, 400);
    await page.waitForTimeout(500);

    // Take screenshot
    await page.screenshot({ path: output, type: 'png' });
    console.log(`  Done.`);
  } catch (err) {
    console.error(`  Error: ${err.message}`);
    process.exit(1);
  } finally {
    await browser.close();
  }
}

main();
