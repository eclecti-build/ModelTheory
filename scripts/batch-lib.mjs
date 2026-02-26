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

  // Creation block
  const c = data.creation;
  if (c) {
    lines.push('    creation: {');
    if (c.modelId) lines.push(`      modelId: '${esc(c.modelId)}',`);
    if (c.turns !== undefined) lines.push(`      turns: ${c.turns},`);
    if (c.tool) lines.push(`      tool: '${esc(c.tool)}',`);
    if (c.contextWindowSize !== undefined) lines.push(`      contextWindowSize: ${c.contextWindowSize},`);
    if (c.contextUtilization !== undefined) lines.push(`      contextUtilization: ${c.contextUtilization},`);
    if (c.durationMinutes !== undefined) lines.push(`      durationMinutes: ${c.durationMinutes},`);
    if (c.costUsd !== undefined) lines.push(`      costUsd: ${c.costUsd},`);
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

/**
 * Validate a pending JSON file for an exhibit.
 *
 * @param {string} slug        Expected slug
 * @param {string} pendingDir  Directory containing pending JSON files
 * @returns {{ valid: boolean, data?: Record<string, unknown>, error?: string }}
 */
export function verifyPendingEntry(slug, pendingDir) {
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

  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    return { valid: false, error: `Invalid JSON in ${filePath}` };
  }

  for (const field of REQUIRED_PENDING_FIELDS) {
    if (data[field] === undefined || data[field] === null) {
      return { valid: false, error: `Missing required field "${field}" in ${filePath}` };
    }
  }

  if (data.slug !== slug) {
    return { valid: false, error: `Slug mismatch: file is for "${data.slug}", expected "${slug}"` };
  }

  return { valid: true, data };
}

// ─── Registry Merge ──────────────────────────────────────

/**
 * Atomically merge multiple pending JSON entries into exhibits.ts.
 * Skips already-registered slugs (idempotent). Single read+write.
 *
 * @param {string[]} slugs        Slugs to merge
 * @param {string}   registryPath Path to exhibits.ts
 * @param {string}   pendingDir   Directory containing pending JSON files
 * @returns {{ merged: string[], skipped: string[], errors: Array<{slug: string, error: string}> }}
 */
export function mergeRegistryEntries(slugs, registryPath, pendingDir) {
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

    blocks.push(buildRegistryBlock(result.data));
    merged.push(slug);
  }

  // Write all blocks in one atomic operation
  if (blocks.length > 0) {
    const insertion = '\n' + blocks.join('\n') + '\n';
    const output = source.replace(/\n\];\s*$/, `${insertion}];\n`);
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

// ─── Preamble Builder (Parallel-Safe) ────────────────────

/**
 * Build the agent preamble for a batch item.
 * Agents write .batch/pending/<slug>.json instead of editing exhibits.ts.
 * References EXHIBIT_CONSTRAINTS.md (not CLAUDE.md) to avoid aesthetic confounds.
 * Randomizes technology list order per exhibit.
 *
 * @param {object} item  Manifest item with slug, model, modelVersion, modelId, contextWindow
 * @returns {string}  Markdown preamble
 */
export function buildPreamble(item) {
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
  const techList = technologies.map((t) => `  - ${t}`).join('\n');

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

## Isolation Rules

- Do NOT read the contents of any other exhibit's files in \`public/exhibits/\`. Seeing directory names is fine; reading another exhibit's HTML/CSS/JS is the violation.
- Do NOT read or modify any files outside your allowed scope.
- Only modify files in \`public/exhibits/${item.slug}/\` and \`${pendingPath}\`.

## What You're Building

A self-contained web experience rendered in a sandboxed iframe (\`sandbox="allow-scripts allow-same-origin"\`). You have complete creative freedom. Build something original that represents your aesthetic, your ideas, your curiosity.

Available technologies (all supported in the sandbox):
${techList}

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

## Writing Style

No em dashes. Write like a person, not a press release. Short sentences. Plain language.

## Output

When done, report:
- What you built (brief description)
- Files created
- Any concerns or limitations
`;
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
