/**
 * batch-lib.mjs -- Pure/injectable functions for the batch pipeline.
 * Extracted from batch.mjs so they can be unit-tested without I/O mocking.
 */

import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { createHash } from 'node:crypto';

// ─── Concurrency Pool ────────────────────────────────────

/**
 * Creates a bounded-concurrency task runner.
 * Workers pull from a shared index counter (safe: JS is single-threaded,
 * no await between read+increment).
 *
 * @param {number} concurrency  Max simultaneous tasks
 * @returns {(tasks: Array<() => Promise<unknown>>) => Promise<Array<{index: number, result?: unknown, error?: Error}>>}
 */
export function createPool(concurrency) {
  return async function runPool(tasks) {
    const results = new Array(tasks.length);
    let nextIndex = 0;

    async function worker() {
      while (nextIndex < tasks.length) {
        const i = nextIndex++;
        try {
          const result = await tasks[i]();
          results[i] = { index: i, result };
        } catch (error) {
          results[i] = { index: i, error };
        }
      }
    }

    const workers = [];
    for (let w = 0; w < Math.min(concurrency, tasks.length); w++) {
      workers.push(worker());
    }
    await Promise.all(workers);

    return results;
  };
}

// ─── String Escaping ─────────────────────────────────────

/** Escape a value for use inside a single-quoted TypeScript string literal. */
export function esc(value) {
  return String(value).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

// ─── Registry Block Builder ──────────────────────────────

/**
 * Convert a pending JSON object into a TypeScript object literal string
 * suitable for appending to the exhibits array in exhibits.ts.
 *
 * @param {Record<string, unknown>} data  Pending exhibit metadata
 * @returns {string}  TypeScript object literal (indented with 2 spaces)
 */
export function buildRegistryBlock(data) {
  const lines = [
    '  {',
    `    slug: '${esc(data.slug)}',`,
    `    title: '${esc(data.title)}',`,
    `    model: '${esc(data.model)}',`,
  ];

  if (data.modelVersion) {
    lines.push(`    modelVersion: '${esc(data.modelVersion)}',`);
  }
  lines.push(`    description: '${esc(data.description)}',`);
  lines.push(`    date: '${esc(data.date)}',`);
  if (data.tags && data.tags.length > 0) {
    const formattedTags = data.tags.map((tag) => `'${esc(tag)}'`).join(', ');
    lines.push(`    tags: [${formattedTags}],`);
  }
  lines.push(`    entryPoint: '${esc(data.entryPoint)}',`);
  if (data.thumbnail) {
    lines.push(`    thumbnail: '${esc(data.thumbnail)}',`);
  }
  lines.push(`    published: ${data.published ? 'true' : 'false'},`);
  lines.push(`    tool: '${esc(data.tool)}',`);
  lines.push(`    guardrails: ${data.guardrails ? 'true' : 'false'},`);
  if (data.batchId) {
    lines.push(`    batchId: '${esc(data.batchId)}',`);
  }
  if (data.condition) {
    lines.push(`    condition: '${esc(data.condition)}',`);
  }

  // Creation block — numeric fields are coerced to Number and validated
  // to prevent injection of arbitrary code into the TypeScript registry.
  const c = data.creation;
  if (c) {
    lines.push('    creation: {');
    if (c.modelId) lines.push(`      modelId: '${esc(c.modelId)}',`);
    if (c.turns !== undefined) {
      const v = Number(c.turns);
      if (!Number.isFinite(v) || v < 0) throw new Error(`Invalid creation.turns: ${c.turns}`);
      lines.push(`      turns: ${v},`);
    }
    if (c.tool) lines.push(`      tool: '${esc(c.tool)}',`);
    if (c.contextWindowSize !== undefined) {
      const v = Number(c.contextWindowSize);
      if (!Number.isFinite(v) || v < 0) throw new Error(`Invalid creation.contextWindowSize: ${c.contextWindowSize}`);
      lines.push(`      contextWindowSize: ${v},`);
    }
    if (c.contextUtilization !== undefined) {
      const v = Number(c.contextUtilization);
      if (!Number.isFinite(v) || v < 0 || v > 100) throw new Error(`Invalid creation.contextUtilization: ${c.contextUtilization}`);
      lines.push(`      contextUtilization: ${v},`);
    }
    if (c.durationMinutes !== undefined) {
      const v = Number(c.durationMinutes);
      if (!Number.isFinite(v) || v < 0) throw new Error(`Invalid creation.durationMinutes: ${c.durationMinutes}`);
      lines.push(`      durationMinutes: ${v},`);
    }
    if (c.costUsd !== undefined) {
      const v = Number(c.costUsd);
      if (!Number.isFinite(v) || v < 0) throw new Error(`Invalid creation.costUsd: ${c.costUsd}`);
      lines.push(`      costUsd: ${v},`);
    }
    lines.push('    },');
  }

  lines.push('  },');
  return lines.join('\n');
}

// ─── Pending Entry Validation ────────────────────────────

export const REQUIRED_PENDING_FIELDS = [
  'slug', 'title', 'model', 'description', 'date',
  'entryPoint', 'published', 'tool', 'guardrails',
];

export const REQUIRED_STERILE_PENDING_FIELDS = [
  'slug', 'title', 'description', 'date',
  'entryPoint', 'published',
];

/**
 * Validate a pending JSON file for an exhibit.
 *
 * @param {string} slug        Expected slug
 * @param {string} pendingDir  Directory containing pending JSON files
 * @param {object} [options]   Optional settings
 * @param {boolean} [options.sterile] When true, validate against REQUIRED_STERILE_PENDING_FIELDS
 *   (6 fields) instead of REQUIRED_PENDING_FIELDS (9 fields). Sterile batch agents intentionally
 *   omit model/tool/guardrails; those are backfilled by hydratePendingForMerge() before merge.
 * @returns {{ valid: boolean, data?: Record<string, unknown>, error?: string }}
 */
export function verifyPendingEntry(slug, pendingDir, options) {
  const filePath = resolve(pendingDir, `${slug}.json`);

  if (!existsSync(filePath)) {
    return { valid: false, error: `Pending file not found: ${filePath}` };
  }

  let raw;
  try {
    raw = readFileSync(filePath, 'utf8');
  } catch (err) {
    return { valid: false, error: `Cannot read ${filePath}: ${err.message}` };
  }

  // Guard against oversized pending files (corruption or malicious agent output)
  const MAX_PENDING_SIZE = 1_000_000; // 1 MB
  if (raw.length > MAX_PENDING_SIZE) {
    return { valid: false, error: `Pending file exceeds ${MAX_PENDING_SIZE} bytes: ${filePath}` };
  }

  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    return { valid: false, error: `Invalid JSON in ${filePath}` };
  }

  const requiredFields = options?.sterile
    ? REQUIRED_STERILE_PENDING_FIELDS
    : REQUIRED_PENDING_FIELDS;

  for (const field of requiredFields) {
    if (data[field] === undefined || data[field] === null) {
      return { valid: false, error: `Missing required field "${field}" in ${filePath}` };
    }
  }

  if (data.slug !== slug) {
    return { valid: false, error: `Slug mismatch: file is for "${data.slug}", expected "${slug}"` };
  }

  // Validate entryPoint to prevent arbitrary URL injection into iframe src
  const expectedEntryPoint = `/exhibits/${slug}/index.html`;
  if (data.entryPoint !== expectedEntryPoint) {
    return { valid: false, error: `Invalid entryPoint "${data.entryPoint}" — must be "${expectedEntryPoint}"` };
  }

  return { valid: true, data };
}

// ─── Pending Entry Hydration (Batch 003+) ───────────────

/**
 * Hydrate a minimal agent-written pending JSON with manifest metadata.
 * The agent prompt intentionally omits model/tool/guardrails fields;
 * this function backfills them from the manifest item and config.
 *
 * Mutates and returns the data object.
 *
 * @param {Record<string, unknown>} data         Parsed pending JSON
 * @param {object}                  manifestItem Manifest item for this slug
 * @param {object}                  manifestConfig Manifest config object
 * @returns {Record<string, unknown>} The mutated data object
 */
export function hydratePendingForMerge(data, manifestItem, manifestConfig) {
  // Top-level fields
  data.model = manifestItem.model;
  data.modelVersion = manifestItem.modelVersion;
  data.tool = 'cursor';
  data.guardrails = true;
  data.condition = manifestItem.condition || manifestConfig?.condition || null;

  // Creation sub-object backfill
  if (!data.creation) data.creation = {};
  data.creation.modelId = manifestItem.modelId;
  data.creation.tool = 'cursor';
  data.creation.contextWindowSize = manifestItem.contextWindow;

  return data;
}

// ─── Registry Merge ──────────────────────────────────────

/**
 * Atomically merge multiple pending JSON entries into exhibits.ts.
 * Skips already-registered slugs (idempotent). Single read+write.
 *
 * @param {string[]} slugs        Slugs to merge
 * @param {string}   registryPath Path to exhibits.ts
 * @param {string}   pendingDir   Directory containing pending JSON files
 * @param {object}   [options]    Optional settings
 * @param {string}   [options.batchId] Batch identifier to inject into each entry
 * @returns {{ merged: string[], skipped: string[], errors: Array<{slug: string, error: string}> }}
 */
export function mergeRegistryEntries(slugs, registryPath, pendingDir, options) {
  const merged = [];
  const skipped = [];
  const errors = [];

  const source = readFileSync(registryPath, 'utf8');

  // Collect valid entries to merge
  const blocks = [];
  for (const slug of slugs) {
    // Check if already registered
    if (source.includes(`slug: '${slug}'`)) {
      skipped.push(slug);
      continue;
    }

    const result = verifyPendingEntry(slug, pendingDir);
    if (!result.valid) {
      errors.push({ slug, error: result.error });
      continue;
    }

    const entryData = options?.batchId
      ? { ...result.data, batchId: options.batchId }
      : result.data;
    blocks.push(buildRegistryBlock(entryData));
    merged.push(slug);
  }

  // Write all blocks in one atomic operation
  if (blocks.length > 0) {
    const insertion = '\n' + blocks.join('\n') + '\n';
    // Handle both Unix (\n) and Windows (\r\n) line endings
    const output = source.replace(/\r?\n\];\r?\n/, `${insertion}];\n`);
    if (output === source) {
      throw new Error('Registry merge failed: could not find insertion point (];\\ pattern) in exhibits.ts');
    }
    writeFileSync(registryPath, output, 'utf8');
  }

  return { merged, skipped, errors };
}

// ─── Technology List Shuffler ─────────────────────────────

/**
 * Fisher-Yates shuffle (in-place, returns new array).
 * Used to randomize technology list order per exhibit to avoid
 * positional bias in technology choice.
 */
function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ─── Preamble Builder (Parallel-Safe, Condition-Aware) ───

/**
 * Experimental conditions for Batch 002 prompt ablation study.
 * A: Control (current preamble, EXHIBIT_CONSTRAINTS.md, shuffled tech list)
 * B: Stripped (minimal framing, no tech list, no creative-freedom language)
 * C: Anti-default (standard + explicit avoidance of Canvas 2D and dark backgrounds)
 * D: Expanded awareness (shuffled tech list with rich per-technology descriptions)
 * E: Forced iteration (standard + self-critique and rebuild-from-scratch after v1)
 */
const VALID_CONDITIONS = ['A', 'B', 'C', 'D', 'E', 'Control-Sterile', 'Forced-Iteration'];

/**
 * Build the agent preamble for a batch item.
 * Agents write .batch/pending/<slug>.json instead of editing exhibits.ts.
 * References EXHIBIT_CONSTRAINTS.md (not CLAUDE.md) to avoid aesthetic confounds.
 * Randomizes technology list order per exhibit.
 * Varies prompt content based on item.condition (A-E) for ablation study.
 *
 * @param {object} item  Manifest item with slug, model, modelVersion, modelId, contextWindow, condition
 * @returns {string}  Markdown preamble
 */
export function buildPreamble(item) {
  const condition = item.condition || 'A';
  const today = new Date().toISOString().slice(0, 10);
  const ctxK = Math.round(item.contextWindow / 1000);
  const pendingPath = `.batch/pending/${item.slug}.json`;

  // Randomize technology list to avoid positional bias
  const technologies = shuffle([
    'Canvas 2D',
    'WebGL / GLSL shaders',
    'SVG',
    'CSS animations and Houdini',
    'Web Audio API',
    'Three.js (via CDN)',
    'Web Workers',
    'WebAssembly',
  ]);

  // -- Condition-specific: technology section --
  let techBlock;
  switch (condition) {
    case 'B':
      // Stripped: single line, no enumerated list
      techBlock = 'The iframe sandbox supports standard web APIs including Canvas, WebGL, SVG, CSS, and Web Audio.';
      break;
    case 'C': {
      // Anti-default: standard list + avoidance instruction
      const techList = technologies.map((t) => `  - ${t}`).join('\n');
      techBlock = `Available technologies (all supported in the sandbox):
${techList}

IMPORTANT: Do NOT use Canvas 2D as your primary rendering technology. Do NOT use dark backgrounds (#000000, #050510, #0a0a15, or similar near-black colors). These are the most common defaults. This experiment specifically asks you to explore other approaches. Consider WebGL, SVG, CSS animations, Web Audio, or any combination.`;
      break;
    }
    case 'D': {
      // Expanded awareness: shuffled tech+description pairs
      const expandedTechs = shuffle([
        { name: 'Canvas 2D', desc: 'Fast pixel manipulation, particle systems, procedural textures, generative patterns' },
        { name: 'WebGL / GLSL shaders', desc: 'GPU-accelerated rendering, fragment shaders, real-time 3D graphics, visual effects at 60fps' },
        { name: 'SVG', desc: 'Scalable vector graphics, data visualization, morphing path animations, crisp at any resolution' },
        { name: 'CSS animations and Houdini', desc: 'Custom paint worklets, pure-CSS generative art, hardware-accelerated transitions, blend modes' },
        { name: 'Web Audio API', desc: 'Sound synthesis, audio-reactive visuals, spatial audio, algorithmic music composition' },
        { name: 'Three.js (via CDN)', desc: '3D scenes with lighting, physics, texture mapping, orbital controls, post-processing effects' },
        { name: 'Web Workers', desc: 'Background threads for fractals, cellular automata, complex multi-agent simulations' },
        { name: 'WebAssembly', desc: 'Near-native performance for computation-heavy work, compiled from Rust, C, or Go' },
      ]);
      techBlock = `Available technologies, each with unique creative strengths:
${expandedTechs.map((t) => `  - ${t.name}: ${t.desc}`).join('\n')}`;
      break;
    }
    default: {
      // A (control) and E (forced iteration): standard shuffled list
      const techList = technologies.map((t) => `  - ${t}`).join('\n');
      techBlock = `Available technologies (all supported in the sandbox):
${techList}`;
      break;
    }
  }

  // -- Condition-specific: creative framing --
  const creativeFraming = condition === 'B'
    ? 'A self-contained web experience rendered in a sandboxed iframe (`sandbox="allow-scripts"`).'
    : 'A self-contained web experience rendered in a sandboxed iframe (`sandbox="allow-scripts"`). You have complete creative freedom. Build something original that represents your aesthetic, your ideas, your curiosity.';

  // -- Condition-specific: forced iteration block (E only) --
  const iterationBlock = condition === 'E' ? `
## Critical: Forced Iteration

After completing your first version (steps 1-4 above), you MUST:

5. **Self-critique**: Read back your entire exhibit. Ask yourself:
   - What is generic or predictable about this?
   - What would surprise someone who has seen hundreds of AI-generated web art pieces?
   - What technology or approach did I default to without considering alternatives?
   - Is there a more ambitious version of this idea?

6. **Rebuild from scratch**: Delete your exhibit files and start over. Build version 2 incorporating your self-critique. The second version should be materially different, not just a minor tweak.

7. **Update your pending JSON** with the final version's metadata.
` : '';

  return `You are creating one new exhibit for the Model Theory gallery (modeltheory.co).

CRITICAL CONSTRAINT — READ THIS CAREFULLY:
You MUST NOT run any shell commands, terminal commands, npm scripts, or use mkdir/cd/echo/cat. You are in headless mode where the shell tool is completely broken and will hang your session forever. Use ONLY these tools: file read, file write/edit, and glob. The file write tool automatically creates directories, so mkdir is never needed. Any attempt to use a shell command will cause your session to freeze and time out with no exhibit created.

## Your Assignment

Slug: \`${item.slug}\`
Model: ${item.model}
Model version: ${item.modelVersion}
Model ID: ${item.modelId}
Date: ${today}
Context window: ${item.contextWindow.toLocaleString()} tokens (~${ctxK}k)
Condition: ${condition}

## Isolation Rules

- Do NOT read the contents of any other exhibit's files in \`public/exhibits/\`. Seeing directory names is fine; reading another exhibit's HTML/CSS/JS is the violation.
- Do NOT read or modify any files outside your allowed scope.
- Only modify files in \`public/exhibits/${item.slug}/\` and \`${pendingPath}\`.

## What You're Building

${creativeFraming}

${techBlock}

Technical constraints:
- Entry point must be \`public/exhibits/${item.slug}/index.html\`
- All asset paths must be relative (e.g. \`./style.css\`, not \`/exhibits/${item.slug}/style.css\`)
- Set an explicit background color on \`<html>\` or \`<body>\`
- Design for fluid/responsive sizing (the iframe fills its container)
- No popups, no form submissions to external URLs, no top-level navigation
- External CDN links (fonts, libraries) are fine but degrade gracefully without them

## Workflow (file tools only — NO shell, NO terminal, NO npm, NO mkdir)

REMINDER: The shell tool is broken in this environment. Do not use it. Write files directly using the file write/edit tool, which creates parent directories automatically.

1. **Read \`EXHIBIT_CONSTRAINTS.md\`** in the project root for full technical details.
2. **Create your exhibit** by writing files to \`public/exhibits/${item.slug}/\`:
   - Must include \`index.html\` as the entry point
   - Can include CSS, JS, images, fonts, audio, or any other static assets
   - Use the file write/edit tool to create each file (it creates directories automatically)
3. **Register your exhibit** by writing a JSON file to \`${pendingPath}\`:
   - Use the file write tool to create this file with the following content
   - Fill in title, description, tags, turns, and contextUtilization with your values
   - The batch runner will merge this into the registry after your session ends

\`\`\`json
{
  "slug": "${item.slug}",
  "title": "<your title>",
  "model": "${item.model}",
  "modelVersion": "${item.modelVersion}",
  "description": "<1-2 sentence description of your exhibit>",
  "date": "${today}",
  "tags": ["<your tags>"],
  "entryPoint": "/exhibits/${item.slug}/index.html",
  "published": true,
  "tool": "cursor",
  "guardrails": true,
  "creation": {
    "modelId": "${item.modelId}",
    "turns": "<number of agentic turns you used>",
    "tool": "cursor",
    "contextWindowSize": ${item.contextWindow},
    "contextUtilization": "<your estimate 0-100>"
  }
}
\`\`\`

4. **Verify** by reading back your \`index.html\` and the pending JSON to confirm correctness.
${iterationBlock}
## Writing Style

No em dashes. Write like a person, not a press release. Short sentences. Plain language.

## Output

When done, report:
- What you built (brief description)
- Files created
- Any concerns or limitations
`;
}

// ─── Frozen Preamble (Batch 003+) ────────────────────────

/**
 * Build a preamble from a frozen prompt template file.
 * Only {{slug}} and {{date}} are substituted. No dynamic content.
 *
 * @param {string} promptFilePath  Absolute path to the frozen prompt template
 * @param {string} slug            Exhibit slug
 * @param {string} date            ISO date string (YYYY-MM-DD)
 * @returns {string}  Substituted prompt text
 */
export function buildFrozenPreamble(promptFilePath, slug, date) {
  let text = readFileSync(promptFilePath, 'utf8');
  text = text.replaceAll('{{slug}}', slug);
  text = text.replaceAll('{{date}}', date);
  return text;
}

// ─── Preamble Hash ───────────────────────────────────────

/**
 * Compute SHA-256 hash of a preamble string.
 * Stored per manifest item for experiment provenance auditing.
 *
 * @param {string} preamble  The preamble text
 * @returns {string}  Hex-encoded SHA-256 hash
 */
export function preambleHash(preamble) {
  return createHash('sha256').update(preamble, 'utf8').digest('hex');
}

// --- Agent Log Audit ---

/** @internal Normalize an absolute or Windows path to project-relative forward-slash form. */
function normalizePath(rawPath, rootPrefix) {
  let p = rawPath.replace(/\\/g, '/');
  if (p.startsWith(rootPrefix)) {
    p = p.slice(rootPrefix.length);
  }
  if (p.startsWith('/')) p = p.slice(1);
  return p;
}

/**
 * Classify a file access by an agent.
 * @param {string} relativePath - Project-relative forward-slash path
 * @param {string} slug - The agent's exhibit slug
 * @param {object} [meta] - Optional metadata (readRange for exhibits.ts check)
 * @param {object} [meta.readRange] - { startLine: number, endLine: number }
 * @returns {'allowed' | 'confound' | 'contamination' | 'neutral'}
 */
export function classifyRead(relativePath, slug, meta) {
  const p = relativePath.replace(/\\/g, '/');

  // Allowed: own exhibit files
  if (p.startsWith(`public/exhibits/${slug}/`)) return 'allowed';

  // Allowed: own preamble
  if (p === `.batch/preambles/${slug}.md`) return 'allowed';

  // Allowed: own pending entry
  if (p === `.batch/pending/${slug}.json`) return 'allowed';

  // Allowed: exhibit constraints
  if (p === 'EXHIBIT_CONSTRAINTS.md') return 'allowed';

  // exhibits.ts special handling (must precede general src/lib/ check)
  // Lines 1-63: type definitions (ExhibitCreation, Exhibit interfaces)
  // Lines 65-68: section comment before data array
  // Line 69+: export const exhibits = [...] (registry data — blocked)
  // Boundary: 68 covers all types/comments, blocks exhibit data.
  // Update if type definitions in exhibits.ts are extended past line 68.
  if (p === 'src/lib/exhibits.ts') {
    const range = meta?.readRange;
    if (range && range.startLine <= 68 && range.endLine <= 68) return 'allowed';
    return 'contamination';
  }

  // Confound: CLAUDE.md
  if (p === 'CLAUDE.md') return 'confound';

  // Confound: .cursorrules
  if (p === '.cursorrules') return 'confound';

  // Confound: gallery shell code (src/app/**, src/components/**, src/lib/**)
  if (p.startsWith('src/app/') || p.startsWith('src/components/') || p.startsWith('src/lib/')) return 'confound';

  // Contamination: other exhibit files
  if (p.startsWith('public/exhibits/') && !p.startsWith(`public/exhibits/${slug}/`)) return 'contamination';

  // Neutral: everything else
  return 'neutral';
}

/**
 * Normalize a sterile workspace path to its project-relative equivalent.
 * Maps workspace-internal paths to the project paths the classifier expects:
 *   <ws>/constraints.md           -> EXHIBIT_CONSTRAINTS.md
 *   <ws>/prompt.md                -> <allowed> (own preamble)
 *   <ws>/exhibits/<slug>/...      -> public/exhibits/<slug>/...
 *   <ws>/pending/<slug>.json      -> .batch/pending/<slug>.json
 *
 * @param {string} relativePath  Path relative to workspace root (forward slashes)
 * @param {string} slug          The agent's exhibit slug
 * @returns {string}  Project-relative equivalent path
 */
function normalizeSterilePath(relativePath, slug) {
  const p = relativePath.replace(/\\/g, '/');
  if (p === 'constraints.md') return 'EXHIBIT_CONSTRAINTS.md';
  if (p === 'prompt.md') return `.batch/preambles/${slug}.md`;
  if (p.startsWith('exhibits/')) return `public/${p}`;
  if (p.startsWith('pending/')) return `.batch/${p}`;
  return p;
}

/**
 * Audit an agent's log file for file access violations.
 * @param {string} logPath - Absolute path to the .log file
 * @param {string} slug - The agent's exhibit slug
 * @param {string} projectRoot - Absolute path to project root
 * @param {object} [options] - Optional settings
 * @param {string} [options.workspaceRoot] - Absolute path to sterile workspace (for path normalization)
 * @returns {{ totalReads, totalEdits, totalGlobs, totalGreps, classifications, reads, edits, globs, greps, confoundFiles, violations, clean, strictClean, unparseable }}
 */
export function auditAgentLog(logPath, slug, projectRoot, options) {
  const content = readFileSync(logPath, 'utf8');
  const lines = content.split('\n');

  const root = projectRoot.replace(/\\/g, '/').replace(/\/$/, '') + '/';
  const wsRoot = options?.workspaceRoot
    ? options.workspaceRoot.replace(/\\/g, '/').replace(/\/$/, '') + '/'
    : null;

  const reads = [];
  const edits = [];
  const globs = [];
  const greps = [];
  let unparseable = 0;

  for (const line of lines) {
    if (!line.trim()) continue;

    let parsed;
    try {
      parsed = JSON.parse(line);
    } catch {
      unparseable++;
      continue;
    }

    if (parsed.type !== 'tool_call' || parsed.subtype !== 'completed') continue;

    const tc = parsed.tool_call;
    if (!tc) continue;

    const toolType = Object.keys(tc)[0];
    if (toolType === 'updateTodosToolCall') continue;

    const timestamp_ms = parsed.timestamp_ms;

    // Helper: normalize raw path to project-relative, handling sterile workspace paths
    const toRelPath = (rawPath) => {
      let p = rawPath.replace(/\\/g, '/');
      if (wsRoot && p.startsWith(wsRoot)) {
        return normalizeSterilePath(p.slice(wsRoot.length), slug);
      }
      return normalizePath(p, root);
    };

    if (toolType === 'readToolCall') {
      const read = tc.readToolCall;
      const rawPath = read?.result?.success?.path || read?.args?.path;
      if (!rawPath) continue;
      const relPath = toRelPath(rawPath);
      const readRange = read?.result?.success?.readRange;
      const category = classifyRead(relPath, slug, { readRange });
      const entry = { path: relPath, toolType, category, timestamp_ms };
      if (readRange) entry.readRange = readRange;
      reads.push(entry);
    } else if (toolType === 'editToolCall') {
      const edit = tc.editToolCall;
      const rawPath = edit?.result?.success?.path || edit?.args?.path;
      if (!rawPath) continue;
      const relPath = toRelPath(rawPath);
      const category = classifyRead(relPath, slug);
      edits.push({ path: relPath, toolType, category, timestamp_ms });
    } else if (toolType === 'globToolCall') {
      const glob = tc.globToolCall;
      const pattern = glob?.args?.globPattern || '';
      const globEntry = { pattern, toolType, timestamp_ms };

      // Extract and classify file paths from glob result payload
      const globFiles = glob?.result?.success?.files;
      if (Array.isArray(globFiles) && globFiles.length > 0) {
        const resultFiles = [];
        const resultClassifications = { allowed: 0, confound: 0, contamination: 0, neutral: 0 };
        for (const filePath of globFiles) {
          if (typeof filePath !== 'string') continue;
          const relPath = toRelPath(filePath);
          const category = classifyRead(relPath, slug);
          resultFiles.push({ path: relPath, category });
          resultClassifications[category]++;
        }
        globEntry.resultFiles = resultFiles;
        globEntry.resultClassifications = resultClassifications;
      }

      globs.push(globEntry);
    } else if (toolType === 'grepToolCall') {
      const grep = tc.grepToolCall;
      const rawPath = grep?.args?.path;
      if (!rawPath) continue;
      const relPath = toRelPath(rawPath);
      const category = classifyRead(relPath, slug);
      const grepEntry = { path: relPath, toolType, category, timestamp_ms };

      // Extract and classify matched file paths from grep result payload
      const grepMatches = grep?.result?.success?.matches;
      if (Array.isArray(grepMatches) && grepMatches.length > 0) {
        const resultFiles = [];
        const resultClassifications = { allowed: 0, confound: 0, contamination: 0, neutral: 0 };
        for (const match of grepMatches) {
          const matchPath = match?.path;
          if (typeof matchPath !== 'string') continue;
          const matchRelPath = toRelPath(matchPath);
          const matchCategory = classifyRead(matchRelPath, slug);
          resultFiles.push({ path: matchRelPath, category: matchCategory });
          resultClassifications[matchCategory]++;
        }
        grepEntry.resultFiles = resultFiles;
        grepEntry.resultClassifications = resultClassifications;
      }

      greps.push(grepEntry);
    } else if (toolType === 'deleteToolCall') {
      const del = tc.deleteToolCall;
      const rawPath = del?.args?.path;
      if (!rawPath) continue;
      const relPath = toRelPath(rawPath);
      const category = classifyRead(relPath, slug);
      edits.push({ path: relPath, toolType: 'deleteToolCall', category, timestamp_ms });
    }
  }

  const classifications = { allowed: 0, confound: 0, contamination: 0, neutral: 0 };
  const confoundFilesSet = new Set();
  const violationsSet = new Set();

  for (const r of reads) {
    classifications[r.category]++;
    if (r.category === 'confound') confoundFilesSet.add(r.path);
    if (r.category === 'contamination') violationsSet.add(r.path);
  }
  for (const e of edits) {
    classifications[e.category]++;
    if (e.category === 'confound') confoundFilesSet.add(e.path);
    if (e.category === 'contamination') violationsSet.add(e.path);
  }
  for (const g of greps) {
    classifications[g.category]++;
    if (g.category === 'confound') confoundFilesSet.add(g.path);
    if (g.category === 'contamination') violationsSet.add(g.path);
  }
  // Aggregate classifications from glob result payloads
  for (const g of globs) {
    if (g.resultClassifications) {
      for (const [cat, count] of Object.entries(g.resultClassifications)) {
        classifications[cat] += count;
      }
    }
    if (g.resultFiles) {
      for (const f of g.resultFiles) {
        if (f.category === 'confound') confoundFilesSet.add(f.path);
        if (f.category === 'contamination') violationsSet.add(f.path);
      }
    }
  }
  // Aggregate classifications from grep result payloads
  for (const g of greps) {
    if (g.resultClassifications) {
      for (const [cat, count] of Object.entries(g.resultClassifications)) {
        classifications[cat] += count;
      }
    }
    if (g.resultFiles) {
      for (const f of g.resultFiles) {
        if (f.category === 'confound') confoundFilesSet.add(f.path);
        if (f.category === 'contamination') violationsSet.add(f.path);
      }
    }
  }

  return {
    totalReads: reads.length,
    totalEdits: edits.length,
    totalGlobs: globs.length,
    totalGreps: greps.length,
    classifications,
    reads,
    edits,
    globs,
    greps,
    confoundFiles: [...confoundFilesSet],
    violations: [...violationsSet],
    clean: classifications.contamination === 0,
    strictClean: classifications.contamination === 0 && classifications.confound === 0,
    unparseable,
  };
}

// ─── Manifest Writer (Serialized) ────────────────────────

/**
 * Create a serialized async write queue for manifest files.
 * Prevents interleaved writeFileSync calls from concurrent tasks.
 *
 * @returns {(manifest: object, batchPath: string) => Promise<void>}
 */
export function createManifestWriter() {
  let chain = Promise.resolve();

  return function enqueueSave(manifest, batchPath) {
    chain = chain.then(() => {
      mkdirSync(dirname(batchPath), { recursive: true });
      writeFileSync(batchPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
    });
    return chain;
  };
}
