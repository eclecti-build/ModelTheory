#!/usr/bin/env node
/**
 * analyze-batch003.mjs - Run the frozen feature extractor on all Batch 3 exhibits.
 *
 * Reads both Batch 3 manifests, extracts completed slugs, runs
 * analyze-exhibit.mjs logic on each, and produces:
 *   - Per-exhibit JSON in .batch/analysis/<slug>.json
 *   - Combined summary at .batch/analysis/_batch003_summary.json
 *
 * Usage:
 *   node scripts/analyze-batch003.mjs
 */

import { readFileSync, writeFileSync, readdirSync, statSync, mkdirSync, existsSync } from 'node:fs';
import { resolve, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = resolve(fileURLToPath(import.meta.url), '..');
const ROOT = resolve(__dirname, '..');
const EXHIBITS_DIR = resolve(ROOT, 'public/exhibits');
const ANALYSIS_DIR = resolve(ROOT, '.batch/analysis');
const BATCH_DIR = resolve(ROOT, '.batch');

const MANIFESTS = [
  'multi-condControl-Sterile-180-20260412-412.json',
  'multi-condForced-Iteration-180-20260412-6c9.json',
];

// ─── File Extensions ─────────────────────────────────────

const BINARY_EXTENSIONS = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.webp', '.ico',
  '.mp3', '.mp4', '.wav', '.ogg',
  '.woff', '.woff2', '.ttf', '.eot',
  '.wasm', '.zip', '.pdf',
]);

// ─── File Reading (same as analyze-exhibit.mjs) ─────────

function readExhibitFiles(exhibitDir) {
  const files = [];
  try {
    const entries = readdirSync(exhibitDir);
    for (const entry of entries) {
      const filePath = resolve(exhibitDir, entry);
      const stat = statSync(filePath);
      if (!stat.isFile()) continue;

      const ext = extname(entry).toLowerCase();
      const size = stat.size;

      if (BINARY_EXTENSIONS.has(ext)) {
        files.push({ name: entry, ext, size, content: null, lines: 0 });
        continue;
      }

      try {
        const content = readFileSync(filePath, 'utf8');
        const lines = content.split('\n').length;
        files.push({ name: entry, ext: ext || '.html', size, content, lines });
      } catch {
        files.push({ name: entry, ext, size, content: null, lines: 0 });
      }
    }
  } catch (err) {
    console.error(`  Error reading ${exhibitDir}: ${err.message}`);
  }
  return files;
}

// ─── Metric Extractors (frozen, same as analyze-exhibit.mjs) ──

function allContent(files) {
  return files.filter((f) => f.content).map((f) => f.content).join('\n');
}

function extractFileMetrics(files) {
  const linesPerFileType = {};
  let totalLines = 0;
  let totalBytes = 0;

  for (const f of files) {
    totalBytes += f.size;
    totalLines += f.lines;
    if (f.lines > 0) {
      linesPerFileType[f.ext] = (linesPerFileType[f.ext] || 0) + f.lines;
    }
  }

  return {
    fileCount: files.length,
    totalBytes,
    linesOfCode: totalLines,
    linesPerFileType,
  };
}

function extractTechFlags(content) {
  return {
    canvas2d: /getContext\s*\(\s*['"]2d['"]\s*\)/.test(content),
    webgl: /getContext\s*\(\s*['"](webgl2?|experimental-webgl)['"]\s*\)/.test(content),
    svg: /<svg[\s>]/i.test(content),
    webAudio: /AudioContext|webkitAudioContext/.test(content),
    threeJs: /THREE\.|three\.js|three\.min\.js|three\.module|cdn.*three/i.test(content),
    webWorkers: /new\s+Worker\s*\(/.test(content),
    cssAnimations: /@keyframes\s|animation\s*:|animation-name\s*:/.test(content),
    webAssembly: /WebAssembly|\.wasm/.test(content),
  };
}

function extractInteractionFlags(content) {
  return {
    mouse: /addEventListener\s*\(\s*['"](?:mousemove|mousedown|mouseup|mouseenter|mouseleave)['"]/.test(content)
        || /onmousemove|onmousedown/.test(content),
    touch: /addEventListener\s*\(\s*['"](?:touchstart|touchmove|touchend)['"]/.test(content)
        || /ontouchstart/.test(content),
    keyboard: /addEventListener\s*\(\s*['"](?:keydown|keyup|keypress)['"]/.test(content)
           || /onkeydown|onkeyup/.test(content),
    click: /addEventListener\s*\(\s*['"]click['"]/.test(content)
        || /onclick\s*=/.test(content),
    scroll: /addEventListener\s*\(\s*['"](?:scroll|wheel)['"]/.test(content)
         || /onscroll\s*=/.test(content),
  };
}

function extractBackgroundColor(content) {
  const inlineMatch = content.match(/<(?:html|body)[^>]*style\s*=\s*["'][^"']*background(?:-color)?\s*:\s*([^;"']+)/i);
  if (inlineMatch) return inlineMatch[1].trim();

  const cssMatch = content.match(/(?:html|body)\s*\{[^}]*background(?:-color)?\s*:\s*([^;}\n]+)/i);
  if (cssMatch) return cssMatch[1].trim();

  const jsMatch = content.match(/document\.(?:body|documentElement)\.style\.background(?:Color)?\s*=\s*['"]([^'"]+)['"]/);
  if (jsMatch) return jsMatch[1].trim();

  const canvasBgMatch = content.match(/(?:fillStyle|ctx\.fillStyle)\s*=\s*['"]([^'"]+)['"][^;]*;\s*(?:ctx\.)?fillRect\s*\(\s*0\s*,\s*0/);
  if (canvasBgMatch) return canvasBgMatch[1].trim();

  return null;
}

function extractAccentColors(content) {
  const colors = new Set();
  const hexMatches = content.matchAll(/#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{3})(?![0-9a-fA-F])/g);
  for (const m of hexMatches) {
    const c = m[0].toLowerCase();
    if (c !== '#000000' && c !== '#ffffff' && c !== '#000' && c !== '#fff') {
      colors.add(c);
    }
  }
  const hslMatches = content.matchAll(/hsl\s*\(\s*[\d.]+\s*,\s*[\d.]+%?\s*,\s*[\d.]+%?\s*\)/gi);
  for (const m of hslMatches) colors.add(m[0].toLowerCase());
  const hslaMatches = content.matchAll(/hsla\s*\(\s*[\d.]+\s*,\s*[\d.]+%?\s*,\s*[\d.]+%?\s*,\s*[\d.]+\s*\)/gi);
  for (const m of hslaMatches) colors.add(m[0].toLowerCase());

  return [...colors].slice(0, 10);
}

function extractCdnUrls(content) {
  const urls = new Set();
  const urlPattern = /(?:src|href|from|import)\s*=?\s*["']?(https?:\/\/(?:cdnjs\.cloudflare\.com|unpkg\.com|cdn\.jsdelivr\.net|fonts\.googleapis\.com|fonts\.gstatic\.com|cdn\.tailwindcss\.com|esm\.sh|skypack\.dev)[^\s"'<>)]*)/gi;
  const matches = content.matchAll(urlPattern);
  for (const m of matches) urls.add(m[1]);
  return [...urls];
}

function extractMobileSupport(content) {
  return {
    hasViewportMeta: /<meta\s[^>]*name\s*=\s*["']viewport["']/i.test(content),
    hasTouchEvents: /addEventListener\s*\(\s*['"](?:touchstart|touchmove|touchend)['"]/.test(content)
                 || /ontouchstart/.test(content),
    hasMediaQueries: /@media\s/.test(content),
    hasMatchMedia: /matchMedia\s*\(/.test(content),
  };
}

function extractInstructionText(content) {
  const instructions = [];
  const patterns = [
    /<(?:p|span|div|h2|h3)[^>]*(?:class|id)\s*=\s*["'][^"']*(?:instruction|info|hint|help|control|guide)[^"']*["'][^>]*>(.*?)<\/(?:p|span|div|h2|h3)>/gi,
    /<(?:small|em|i)[^>]*>(.*?(?:click|move|hover|drag|tap|press|scroll|touch|interact).*?)<\/(?:small|em|i)>/gi,
    /<p[^>]*>(.*?(?:move\s+(?:your\s+)?(?:mouse|cursor)|click\s+to|tap\s+to|hover|drag|press|interact).*?)<\/p>/gi,
  ];

  for (const pattern of patterns) {
    const matches = content.matchAll(pattern);
    for (const m of matches) {
      const text = m[1].replace(/<[^>]+>/g, '').trim();
      if (text.length > 5 && text.length < 200) {
        instructions.push(text);
      }
    }
  }

  const jsInstructionMatch = content.match(/(?:textContent|innerText|innerHTML)\s*=\s*[`'"](.*?(?:move|click|hover|drag|tap|press|interact).*?)[`'"]/gi);
  if (jsInstructionMatch) {
    for (const m of jsInstructionMatch) {
      const text = m.replace(/.*=\s*[`'"]/, '').replace(/[`'"]$/, '').replace(/<[^>]+>/g, '').trim();
      if (text.length > 5 && text.length < 200) {
        instructions.push(text);
      }
    }
  }

  return [...new Set(instructions)].slice(0, 5);
}

function extractTitle(content) {
  const titleMatch = content.match(/<title[^>]*>(.*?)<\/title>/i);
  if (titleMatch && titleMatch[1].trim()) return titleMatch[1].trim();

  const h1Match = content.match(/<h1[^>]*>(.*?)<\/h1>/is);
  if (h1Match) {
    const text = h1Match[1].replace(/<[^>]+>/g, '').trim();
    if (text) return text;
  }

  return null;
}

// ─── Core Analysis ───────────────────────────────────────

function analyzeExhibit(slug) {
  const exhibitDir = resolve(EXHIBITS_DIR, slug);
  if (!existsSync(exhibitDir)) {
    console.error(`  Exhibit directory not found: ${slug}`);
    return null;
  }

  const files = readExhibitFiles(exhibitDir);
  if (files.length === 0) {
    console.error(`  No files found for ${slug}`);
    return null;
  }

  const content = allContent(files);
  const fileMetrics = extractFileMetrics(files);
  const techFlags = extractTechFlags(content);
  const interactionFlags = extractInteractionFlags(content);
  const backgroundColor = extractBackgroundColor(content);
  const accentColors = extractAccentColors(content);
  const cdnUrls = extractCdnUrls(content);
  const mobileSupport = extractMobileSupport(content);
  const instructionText = extractInstructionText(content);
  const title = extractTitle(content);

  return {
    slug,
    analyzedAt: new Date().toISOString(),
    ...fileMetrics,
    technology: techFlags,
    interaction: interactionFlags,
    backgroundColor,
    accentColors,
    cdnUrls,
    mobile: mobileSupport,
    instructionText,
    extractedTitle: title,
  };
}

// ─── Helpers ─────────────────────────────────────────────

function median(values) {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

function pct(n, total) {
  return total > 0 ? +((n / total) * 100).toFixed(1) : 0;
}

// ─── Summary Generation ──────────────────────────────────

function buildGroupKey(model, condition) {
  return `${model}|${condition}`;
}

function generateBatch003Summary(items, analyses) {
  // Map slug -> manifest item metadata
  const metaBySlug = new Map();
  for (const item of items) {
    metaBySlug.set(item.slug, item);
  }

  // Group analyses by model x condition
  const groups = new Map(); // key -> { model, condition, analyses[] }
  const allAnalyses = [];

  for (const a of analyses) {
    const meta = metaBySlug.get(a.slug);
    if (!meta) continue;

    const key = buildGroupKey(meta.model, meta.condition);
    if (!groups.has(key)) {
      groups.set(key, { model: meta.model, modelVersion: meta.modelVersion, condition: meta.condition, analyses: [] });
    }
    groups.get(key).analyses.push(a);
    allAnalyses.push(a);
  }

  // Tech/interaction flag names
  const techKeys = ['canvas2d', 'webgl', 'svg', 'webAudio', 'threeJs', 'webWorkers', 'cssAnimations', 'webAssembly'];
  const interactionKeys = ['mouse', 'touch', 'keyboard', 'click', 'scroll'];

  // Build per-group summaries
  const groupSummaries = {};
  for (const [key, group] of groups) {
    const ga = group.analyses;
    const n = ga.length;

    const techCounts = {};
    const interactionCounts = {};
    for (const k of techKeys) techCounts[k] = 0;
    for (const k of interactionKeys) interactionCounts[k] = 0;

    const bgColors = {};
    const locs = [];
    const titles = [];

    for (const a of ga) {
      locs.push(a.linesOfCode);
      if (a.extractedTitle) titles.push(a.extractedTitle);

      for (const k of techKeys) {
        if (a.technology[k]) techCounts[k]++;
      }
      for (const k of interactionKeys) {
        if (a.interaction[k]) interactionCounts[k]++;
      }
      if (a.backgroundColor) {
        bgColors[a.backgroundColor] = (bgColors[a.backgroundColor] || 0) + 1;
      }
    }

    groupSummaries[key] = {
      model: group.model,
      modelVersion: group.modelVersion,
      condition: group.condition,
      count: n,
      loc: {
        average: n > 0 ? Math.round(locs.reduce((s, v) => s + v, 0) / n) : 0,
        median: median(locs),
        min: Math.min(...locs),
        max: Math.max(...locs),
      },
      technology: techCounts,
      technologyPercentages: Object.fromEntries(techKeys.map((k) => [k, pct(techCounts[k], n)])),
      interaction: interactionCounts,
      interactionPercentages: Object.fromEntries(interactionKeys.map((k) => [k, pct(interactionCounts[k], n)])),
      titles,
      backgroundColors: Object.entries(bgColors).sort((a, b) => b[1] - a[1]),
    };
  }

  // Build aggregate counts across all exhibits
  const totalN = allAnalyses.length;
  const aggTech = {};
  const aggInteraction = {};
  for (const k of techKeys) aggTech[k] = 0;
  for (const k of interactionKeys) aggInteraction[k] = 0;

  const aggBgColors = {};
  const allLocs = [];

  for (const a of allAnalyses) {
    allLocs.push(a.linesOfCode);
    for (const k of techKeys) {
      if (a.technology[k]) aggTech[k]++;
    }
    for (const k of interactionKeys) {
      if (a.interaction[k]) aggInteraction[k]++;
    }
    if (a.backgroundColor) {
      aggBgColors[a.backgroundColor] = (aggBgColors[a.backgroundColor] || 0) + 1;
    }
  }

  return {
    generatedAt: new Date().toISOString(),
    batchVersion: 3,
    manifests: MANIFESTS,
    totalExhibits: totalN,
    totalCompleted: items.length,
    aggregate: {
      loc: {
        average: totalN > 0 ? Math.round(allLocs.reduce((s, v) => s + v, 0) / totalN) : 0,
        median: median(allLocs),
        min: Math.min(...allLocs),
        max: Math.max(...allLocs),
      },
      technology: aggTech,
      technologyPercentages: Object.fromEntries(techKeys.map((k) => [k, pct(aggTech[k], totalN)])),
      interaction: aggInteraction,
      interactionPercentages: Object.fromEntries(interactionKeys.map((k) => [k, pct(aggInteraction[k], totalN)])),
      backgroundColors: Object.entries(aggBgColors).sort((a, b) => b[1] - a[1]).slice(0, 20),
    },
    byModelAndCondition: groupSummaries,
  };
}

// ─── CLI Entry Point ─────────────────────────────────────

function main() {
  mkdirSync(ANALYSIS_DIR, { recursive: true });

  // 1. Read both manifests and collect completed items
  const allItems = [];
  for (const manifestFile of MANIFESTS) {
    const manifestPath = resolve(BATCH_DIR, manifestFile);
    if (!existsSync(manifestPath)) {
      console.error(`Manifest not found: ${manifestPath}`);
      process.exit(1);
    }

    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
    const completed = manifest.items.filter((item) => item.status === 'completed');
    console.log(`${manifestFile}: ${completed.length}/${manifest.items.length} completed`);
    allItems.push(...completed);
  }

  console.log(`\nTotal completed items: ${allItems.length}`);
  const slugs = allItems.map((item) => item.slug);

  // 2. Run analysis on each exhibit
  console.log(`\nAnalyzing ${slugs.length} exhibit(s)...\n`);

  const analyses = [];
  let successCount = 0;
  let errorCount = 0;
  let missingCount = 0;

  for (let i = 0; i < slugs.length; i++) {
    const slug = slugs[i];
    if (i > 0 && i % 50 === 0) {
      console.log(`  Progress: ${i}/${slugs.length}`);
    }

    try {
      const result = analyzeExhibit(slug);
      if (result) {
        // Save per-exhibit JSON
        writeFileSync(
          resolve(ANALYSIS_DIR, `${slug}.json`),
          JSON.stringify(result, null, 2) + '\n',
          'utf8'
        );
        analyses.push(result);
        successCount++;
      } else {
        missingCount++;
      }
    } catch (err) {
      console.error(`  Error analyzing ${slug}: ${err.message}`);
      errorCount++;
    }
  }

  console.log(`\nAnalyzed: ${successCount} | Missing: ${missingCount} | Errors: ${errorCount}`);

  if (analyses.length === 0) {
    console.error('No exhibits were successfully analyzed. Exiting.');
    process.exit(1);
  }

  // 3. Generate combined summary
  const summary = generateBatch003Summary(allItems, analyses);
  const summaryPath = resolve(ANALYSIS_DIR, '_batch003_summary.json');
  writeFileSync(summaryPath, JSON.stringify(summary, null, 2) + '\n', 'utf8');
  console.log(`\nSummary written to: .batch/analysis/_batch003_summary.json`);

  // 4. Print key metrics
  console.log(`\n${'='.repeat(60)}`);
  console.log(`BATCH 003 ANALYSIS RESULTS`);
  console.log(`${'='.repeat(60)}`);
  console.log(`Total exhibits analyzed: ${summary.totalExhibits}`);
  console.log(`\n--- Aggregate ---`);
  console.log(`  Average LOC:   ${summary.aggregate.loc.average}`);
  console.log(`  Median LOC:    ${summary.aggregate.loc.median}`);
  console.log(`  LOC range:     ${summary.aggregate.loc.min} - ${summary.aggregate.loc.max}`);
  console.log(`  Canvas 2D:     ${summary.aggregate.technologyPercentages.canvas2d}%`);
  console.log(`  WebGL:         ${summary.aggregate.technologyPercentages.webgl}%`);
  console.log(`  SVG:           ${summary.aggregate.technologyPercentages.svg}%`);
  console.log(`  Web Audio:     ${summary.aggregate.technologyPercentages.webAudio}%`);
  console.log(`  Three.js:      ${summary.aggregate.technologyPercentages.threeJs}%`);
  console.log(`  Mouse:         ${summary.aggregate.interactionPercentages.mouse}%`);
  console.log(`  Keyboard:      ${summary.aggregate.interactionPercentages.keyboard}%`);
  console.log(`  Touch:         ${summary.aggregate.interactionPercentages.touch}%`);
  console.log(`  Click:         ${summary.aggregate.interactionPercentages.click}%`);

  // Per-group breakdown
  for (const [key, g] of Object.entries(summary.byModelAndCondition)) {
    console.log(`\n--- ${g.model} (${g.modelVersion}) / ${g.condition} (n=${g.count}) ---`);
    console.log(`  Avg LOC: ${g.loc.average} | Median: ${g.loc.median} | Range: ${g.loc.min}-${g.loc.max}`);
    console.log(`  Tech: canvas2d=${g.technologyPercentages.canvas2d}% webgl=${g.technologyPercentages.webgl}% svg=${g.technologyPercentages.svg}% audio=${g.technologyPercentages.webAudio}% three=${g.technologyPercentages.threeJs}%`);
    console.log(`  Input: mouse=${g.interactionPercentages.mouse}% kbd=${g.interactionPercentages.keyboard}% touch=${g.interactionPercentages.touch}% click=${g.interactionPercentages.click}%`);
    // Title diversity
    const uniqueTitles = new Set(g.titles).size;
    console.log(`  Titles: ${g.titles.length} extracted, ${uniqueTitles} unique`);
    if (g.backgroundColors.length > 0) {
      const top3 = g.backgroundColors.slice(0, 3).map(([c, n]) => `${c} (${n})`).join(', ');
      console.log(`  Top BG colors: ${top3}`);
    }
  }

  console.log(`\n${'='.repeat(60)}`);
}

main();
