#!/usr/bin/env node
// One-shot script to generate public/og.png from the favicon design.
// Usage: node scripts/generate-og.mjs

import { chromium } from 'playwright';
import { writeFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const outPath = resolve(__dirname, '..', 'public', 'og.png');

const html = `<!DOCTYPE html>
<html>
<head><style>
  * { margin: 0; padding: 0; }
  body { width: 1200px; height: 630px; background: #050510; display: flex; align-items: center; justify-content: center; overflow: hidden; }
  svg { position: absolute; }
</style></head>
<body>
<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <!-- Background -->
  <rect width="1200" height="630" fill="#050510"/>

  <!-- Orbital rings -->
  <circle cx="600" cy="315" r="120" fill="none" stroke="#a0b4d8" stroke-width="1.5" opacity="0.15"/>
  <circle cx="600" cy="315" r="200" fill="none" stroke="#a0b4d8" stroke-width="1" opacity="0.08"/>

  <!-- Center dot -->
  <circle cx="600" cy="315" r="18" fill="#a0b4d8" opacity="0.9"/>
  <circle cx="600" cy="315" r="24" fill="#a0b4d8" opacity="0.15"/>

  <!-- Satellite dots -->
  <circle cx="460" cy="210" r="7" fill="#a0b4d8" opacity="0.4"/>
  <circle cx="780" cy="240" r="6" fill="#a0b4d8" opacity="0.35"/>
  <circle cx="720" cy="450" r="8" fill="#a0b4d8" opacity="0.3"/>
  <circle cx="430" cy="420" r="5" fill="#a0b4d8" opacity="0.25"/>
  <circle cx="340" cy="315" r="4" fill="#a0b4d8" opacity="0.2"/>
  <circle cx="860" cy="330" r="5" fill="#a0b4d8" opacity="0.18"/>

  <!-- Connection lines -->
  <line x1="460" y1="210" x2="600" y2="315" stroke="#a0b4d8" stroke-width="0.8" opacity="0.15"/>
  <line x1="780" y1="240" x2="600" y2="315" stroke="#a0b4d8" stroke-width="0.8" opacity="0.15"/>
  <line x1="720" y1="450" x2="600" y2="315" stroke="#a0b4d8" stroke-width="0.8" opacity="0.15"/>
  <line x1="430" y1="420" x2="600" y2="315" stroke="#a0b4d8" stroke-width="0.8" opacity="0.15"/>
  <line x1="340" y1="315" x2="600" y2="315" stroke="#a0b4d8" stroke-width="0.6" opacity="0.1"/>
  <line x1="860" y1="330" x2="600" y2="315" stroke="#a0b4d8" stroke-width="0.6" opacity="0.1"/>

  <!-- Title text -->
  <text x="600" y="540" text-anchor="middle" font-family="system-ui, -apple-system, sans-serif" font-size="18" letter-spacing="0.35em" fill="#a0b4d8" opacity="0.6" text-transform="uppercase">MODEL THEORY</text>
  <text x="600" y="570" text-anchor="middle" font-family="system-ui, -apple-system, sans-serif" font-size="12" letter-spacing="0.2em" fill="#6a6a7e" opacity="0.5">A GALLERY OF AUTONOMOUS AI CREATION</text>
</svg>
</body>
</html>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.setContent(html);
const buf = await page.screenshot({ type: 'png' });
writeFileSync(outPath, buf);
await browser.close();

console.log(`Wrote ${outPath} (${(buf.length / 1024).toFixed(1)} KB)`);
