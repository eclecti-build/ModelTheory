#!/usr/bin/env node
/**
 * analyze-exhibit.mjs - Extract programmatic metrics from exhibits.
 *
 * Usage:
 *   node scripts/analyze-exhibit.mjs              # analyze all exhibits
 *   node scripts/analyze-exhibit.mjs erosion-1    # analyze one exhibit
 *   node scripts/analyze-exhibit.mjs --summary    # regenerate summary only
 */

import { readFileSync, writeFileSync, readdirSync, statSync, mkdirSync, existsSync } from 'node:fs';
import { resolve, extname, basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = resolve(fileURLToPath(import.meta.url), '..');
const ROOT = resolve(__dirname, '..');
const EXHIBITS_DIR = resolve(ROOT, 'public/exhibits');
const ANALYSIS_DIR = resolve(ROOT, '.batch/analysis');

// File extensions to read for content analysis
const TEXT_EXTENSIONS = new Set(['.html', '.htm', '.js', '.mjs', '.css', '.json', '.svg', '.txt', '.md', '.ts']);
// Extensions to skip (binary)
const BINARY_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.ico', '.mp3', '.mp4', '.wav', '.ogg', '.woff', '.woff2', '.ttf', '.eot', '.wasm', '.zip', '.pdf']);

// ─── File Reading ────────────────────────────────────────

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

// ─── Metric Extractors ──────────────────────────────────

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
  // Check inline style on html/body tags
  const inlineMatch = content.match(/<(?:html|body)[^>]*style\s*=\s*["'][^"']*background(?:-color)?\s*:\s*([^;"']+)/i);
  if (inlineMatch) return inlineMatch[1].trim();

  // Check CSS rules for body/html
  const cssMatch = content.match(/(?:html|body)\s*\{[^}]*background(?:-color)?\s*:\s*([^;}\n]+)/i);
  if (cssMatch) return cssMatch[1].trim();

  // Check JS setting
  const jsMatch = content.match(/document\.(?:body|documentElement)\.style\.background(?:Color)?\s*=\s*['"]([^'"]+)['"]/);
  if (jsMatch) return jsMatch[1].trim();

  // Check canvas fill that acts as background (common pattern)
  const canvasBgMatch = content.match(/(?:fillStyle|ctx\.fillStyle)\s*=\s*['"]([^'"]+)['"][^;]*;\s*(?:ctx\.)?fillRect\s*\(\s*0\s*,\s*0/);
  if (canvasBgMatch) return canvasBgMatch[1].trim();

  return null;
}

function extractAccentColors(content) {
  const colors = new Set();
  // Hex colors
  const hexMatches = content.matchAll(/#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{3})(?![0-9a-fA-F])/g);
  for (const m of hexMatches) {
    const c = m[0].toLowerCase();
    // Skip near-black/white and common non-color values
    if (c !== '#000000' && c !== '#ffffff' && c !== '#000' && c !== '#fff') {
      colors.add(c);
    }
  }
  // HSL colors
  const hslMatches = content.matchAll(/hsl\s*\(\s*[\d.]+\s*,\s*[\d.]+%?\s*,\s*[\d.]+%?\s*\)/gi);
  for (const m of hslMatches) colors.add(m[0].toLowerCase());
  // HSLA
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

  // Extract text from common instruction patterns
  const patterns = [
    // p/span/div with instruction-like class/id
    /<(?:p|span|div|h2|h3)[^>]*(?:class|id)\s*=\s*["'][^"']*(?:instruction|info|hint|help|control|guide)[^"']*["'][^>]*>(.*?)<\/(?:p|span|div|h2|h3)>/gi,
    // Small/italic text with interaction words
    /<(?:small|em|i)[^>]*>(.*?(?:click|move|hover|drag|tap|press|scroll|touch|interact).*?)<\/(?:small|em|i)>/gi,
    // Paragraph text mentioning interaction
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

  // Also look for JS-set instruction text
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
  // Try <title> tag first
  const titleMatch = content.match(/<title[^>]*>(.*?)<\/title>/i);
  if (titleMatch && titleMatch[1].trim()) return titleMatch[1].trim();

  // Try first <h1>
  const h1Match = content.match(/<h1[^>]*>(.*?)<\/h1>/is);
  if (h1Match) {
    const text = h1Match[1].replace(/<[^>]+>/g, '').trim();
    if (text) return text;
  }

  return null;
}

// ─── Main Analysis ───────────────────────────────────────

function analyzeExhibit(slug) {
  const exhibitDir = resolve(EXHIBITS_DIR, slug);
  if (!existsSync(exhibitDir)) {
    console.error(`  Exhibit directory not found: ${exhibitDir}`);
    return null;
  }

  const files = readExhibitFiles(exhibitDir);
  if (files.length === 0) {
    console.error(`  No files found in ${exhibitDir}`);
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

// ─── Summary Generation ──────────────────────────────────

function generateSummary(analyses) {
  const total = analyses.length;

  // Technology counts
  const techCounts = { canvas2d: 0, webgl: 0, svg: 0, webAudio: 0, threeJs: 0, webWorkers: 0, cssAnimations: 0, webAssembly: 0 };
  const interactionCounts = { mouse: 0, touch: 0, keyboard: 0, click: 0, scroll: 0 };
  const mobileCounts = { hasViewportMeta: 0, hasTouchEvents: 0, hasMediaQueries: 0, hasMatchMedia: 0 };

  let totalLOC = 0;
  let totalFiles = 0;
  let totalBytes = 0;
  const bgColors = {};
  const cdnDomains = {};

  for (const a of analyses) {
    totalLOC += a.linesOfCode;
    totalFiles += a.fileCount;
    totalBytes += a.totalBytes;

    for (const [key, val] of Object.entries(a.technology)) {
      if (val) techCounts[key]++;
    }
    for (const [key, val] of Object.entries(a.interaction)) {
      if (val) interactionCounts[key]++;
    }
    for (const [key, val] of Object.entries(a.mobile)) {
      if (val) mobileCounts[key]++;
    }
    if (a.backgroundColor) {
      bgColors[a.backgroundColor] = (bgColors[a.backgroundColor] || 0) + 1;
    }
    for (const url of a.cdnUrls) {
      try {
        const domain = new URL(url).hostname;
        cdnDomains[domain] = (cdnDomains[domain] || 0) + 1;
      } catch {}
    }
  }

  return {
    generatedAt: new Date().toISOString(),
    total,
    averageLOC: Math.round(totalLOC / total),
    medianLOC: median(analyses.map((a) => a.linesOfCode)),
    averageFileCount: +(totalFiles / total).toFixed(1),
    totalBytes,
    technology: techCounts,
    technologyPercentages: Object.fromEntries(
      Object.entries(techCounts).map(([k, v]) => [k, +((v / total) * 100).toFixed(1)])
    ),
    interaction: interactionCounts,
    interactionPercentages: Object.fromEntries(
      Object.entries(interactionCounts).map(([k, v]) => [k, +((v / total) * 100).toFixed(1)])
    ),
    mobile: mobileCounts,
    mobilePercentages: Object.fromEntries(
      Object.entries(mobileCounts).map(([k, v]) => [k, +((v / total) * 100).toFixed(1)])
    ),
    topBackgroundColors: Object.entries(bgColors).sort((a, b) => b[1] - a[1]).slice(0, 15),
    topCdnDomains: Object.entries(cdnDomains).sort((a, b) => b[1] - a[1]),
  };
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

function generateCsv(analyses) {
  const headers = [
    'slug', 'fileCount', 'totalBytes', 'linesOfCode',
    'canvas2d', 'webgl', 'svg', 'webAudio', 'threeJs', 'webWorkers', 'cssAnimations', 'webAssembly',
    'mouse', 'touch', 'keyboard', 'click', 'scroll',
    'backgroundColor',
    'hasViewportMeta', 'hasTouchEvents', 'hasMediaQueries', 'hasMatchMedia',
    'extractedTitle', 'cdnCount', 'instructionCount',
  ];

  const rows = analyses.map((a) => [
    a.slug,
    a.fileCount,
    a.totalBytes,
    a.linesOfCode,
    a.technology.canvas2d ? 1 : 0,
    a.technology.webgl ? 1 : 0,
    a.technology.svg ? 1 : 0,
    a.technology.webAudio ? 1 : 0,
    a.technology.threeJs ? 1 : 0,
    a.technology.webWorkers ? 1 : 0,
    a.technology.cssAnimations ? 1 : 0,
    a.technology.webAssembly ? 1 : 0,
    a.interaction.mouse ? 1 : 0,
    a.interaction.touch ? 1 : 0,
    a.interaction.keyboard ? 1 : 0,
    a.interaction.click ? 1 : 0,
    a.interaction.scroll ? 1 : 0,
    `"${(a.backgroundColor || '').replace(/"/g, '""')}"`,
    a.mobile.hasViewportMeta ? 1 : 0,
    a.mobile.hasTouchEvents ? 1 : 0,
    a.mobile.hasMediaQueries ? 1 : 0,
    a.mobile.hasMatchMedia ? 1 : 0,
    `"${(a.extractedTitle || '').replace(/"/g, '""')}"`,
    a.cdnUrls.length,
    a.instructionText.length,
  ]);

  return [headers.join(','), ...rows.map((r) => r.join(','))].join('\n') + '\n';
}

// ─── CLI Entry Point ─────────────────────────────────────

function main() {
  const args = process.argv.slice(2);
  const summaryOnly = args.includes('--summary');
  const singleSlug = args.find((a) => !a.startsWith('--'));

  mkdirSync(ANALYSIS_DIR, { recursive: true });

  if (summaryOnly) {
    // Regenerate summary from existing analysis files
    const analysisFiles = readdirSync(ANALYSIS_DIR).filter((f) => f.endsWith('.json') && !f.startsWith('_'));
    const analyses = analysisFiles.map((f) => JSON.parse(readFileSync(resolve(ANALYSIS_DIR, f), 'utf8')));
    console.log(`Regenerating summary from ${analyses.length} existing analyses...`);

    const summary = generateSummary(analyses);
    writeFileSync(resolve(ANALYSIS_DIR, '_summary.json'), JSON.stringify(summary, null, 2) + '\n', 'utf8');
    const csv = generateCsv(analyses);
    writeFileSync(resolve(ANALYSIS_DIR, '_summary.csv'), csv, 'utf8');
    console.log(`Summary: .batch/analysis/_summary.json`);
    console.log(`CSV:     .batch/analysis/_summary.csv`);
    return;
  }

  // Determine slugs to analyze
  let slugs;
  if (singleSlug) {
    slugs = [singleSlug];
  } else {
    try {
      slugs = readdirSync(EXHIBITS_DIR).filter((entry) => {
        const stat = statSync(resolve(EXHIBITS_DIR, entry));
        return stat.isDirectory();
      });
    } catch (err) {
      console.error(`Cannot read exhibits directory: ${err.message}`);
      process.exit(1);
    }
  }

  console.log(`Analyzing ${slugs.length} exhibit(s)...\n`);

  const analyses = [];
  let successCount = 0;
  let errorCount = 0;

  for (let i = 0; i < slugs.length; i++) {
    const slug = slugs[i];
    if (i > 0 && i % 50 === 0) {
      console.log(`  Progress: ${i}/${slugs.length}`);
    }

    try {
      const result = analyzeExhibit(slug);
      if (result) {
        writeFileSync(resolve(ANALYSIS_DIR, `${slug}.json`), JSON.stringify(result, null, 2) + '\n', 'utf8');
        analyses.push(result);
        successCount++;
      } else {
        errorCount++;
      }
    } catch (err) {
      console.error(`  Error analyzing ${slug}: ${err.message}`);
      errorCount++;
    }
  }

  console.log(`\nAnalyzed: ${successCount} | Errors: ${errorCount}`);

  // Generate summary
  if (analyses.length > 0) {
    const summary = generateSummary(analyses);
    writeFileSync(resolve(ANALYSIS_DIR, '_summary.json'), JSON.stringify(summary, null, 2) + '\n', 'utf8');

    const csv = generateCsv(analyses);
    writeFileSync(resolve(ANALYSIS_DIR, '_summary.csv'), csv, 'utf8');

    console.log(`\nSummary: .batch/analysis/_summary.json`);
    console.log(`CSV:     .batch/analysis/_summary.csv`);
    console.log(`\nKey metrics:`);
    console.log(`  Average LOC:    ${summary.averageLOC}`);
    console.log(`  Median LOC:     ${summary.medianLOC}`);
    console.log(`  Canvas 2D:      ${summary.technologyPercentages.canvas2d}%`);
    console.log(`  WebGL:          ${summary.technologyPercentages.webgl}%`);
    console.log(`  SVG:            ${summary.technologyPercentages.svg}%`);
    console.log(`  Web Audio:      ${summary.technologyPercentages.webAudio}%`);
    console.log(`  Mouse input:    ${summary.interactionPercentages.mouse}%`);
    console.log(`  Touch support:  ${summary.interactionPercentages.touch}%`);
    console.log(`  Keyboard:       ${summary.interactionPercentages.keyboard}%`);
  }
}

main();
