#!/usr/bin/env node
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, createWriteStream } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { randomBytes } from 'node:crypto';
import { execFileSync, execSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const BATCH_DIR = resolve(ROOT, '.batch');
const REGISTRY_PATH = resolve(ROOT, 'src/lib/exhibits.ts');
const CONTEXT_PATH = resolve(ROOT, '.cursor/dispatch-context.json');
const PREAMBLE_PATH = resolve(ROOT, 'AGENT_PROMPT_PREAMBLE.md');

// ─── Model Rolodex ─────────────────────────────────────
// Same models as dispatch.mjs. `modelId` is passed to `agent --model`.

const MODELS = [
  { label: 'Claude Sonnet 4.6',  model: 'Claude',   modelVersion: 'Sonnet 4.6',  modelId: 'sonnet-4.6',              contextWindow: 200000  },
  { label: 'Claude Opus 4.6',    model: 'Claude',   modelVersion: 'Opus 4.6',    modelId: 'opus-4.6',                contextWindow: 200000  },
  { label: 'GPT-5.3 Codex',      model: 'GPT',      modelVersion: '5.3 Codex',    modelId: 'gpt-5.3-codex',           contextWindow: 1000000 },
  { label: 'GPT-5.2',            model: 'GPT',      modelVersion: '5.2',          modelId: 'gpt-5.2',                 contextWindow: 1000000 },
  { label: 'Gemini 3 Pro',       model: 'Gemini',   modelVersion: '3 Pro',        modelId: 'gemini-3-pro',            contextWindow: 1000000 },
  { label: 'Gemini 3 Flash',     model: 'Gemini',   modelVersion: '3 Flash',      modelId: 'gemini-3-flash',          contextWindow: 200000  },
  { label: 'Kimi K2.5',          model: 'Kimi',     modelVersion: 'K2.5',         modelId: 'kimi-k2.5',               contextWindow: 131072  },
  { label: 'Grok',               model: 'Grok',     modelVersion: '',             modelId: 'grok',                    contextWindow: 131072  },
];

// ─── Arg parsing ───────────────────────────────────────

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

// ─── Slug generation ───────────────────────────────────

const CHARSET = 'abcdefghijklmnopqrstuvwxyz0123456789';

function randomSlug() {
  const bytes = randomBytes(6);
  let slug = '';
  for (let i = 0; i < 6; i++) {
    slug += CHARSET[bytes[i] % CHARSET.length];
    if (i === 2) slug += '-';
  }
  return slug;
}

function getExistingSlugs() {
  const source = readFileSync(REGISTRY_PATH, 'utf8');
  const matches = source.matchAll(/slug:\s*'([^']+)'/g);
  return new Set([...matches].map((m) => m[1]));
}

function generateUniqueSlug(existingSlugs) {
  for (let attempt = 0; attempt < 100; attempt++) {
    const slug = randomSlug();
    if (!existingSlugs.has(slug)) return slug;
  }
  throw new Error('Failed to generate a unique slug after 100 attempts');
}

// ─── Manifest helpers ──────────────────────────────────

function ensureBatchDir() {
  mkdirSync(BATCH_DIR, { recursive: true });
}

function batchPath(batchId) {
  return resolve(BATCH_DIR, `${batchId}.json`);
}

function loadManifest(batchId) {
  const p = batchPath(batchId);
  if (!existsSync(p)) throw new Error(`Batch "${batchId}" not found at ${p}`);
  return JSON.parse(readFileSync(p, 'utf8'));
}

function saveManifest(manifest) {
  ensureBatchDir();
  writeFileSync(batchPath(manifest.batchId), JSON.stringify(manifest, null, 2) + '\n', 'utf8');
}

function listBatches() {
  if (!existsSync(BATCH_DIR)) return [];
  return readdirSync(BATCH_DIR)
    .filter((f) => f.endsWith('.json'))
    .map((f) => f.replace('.json', ''));
}

// ─── Dispatch helpers ──────────────────────────────────

function writeDispatchContext(item) {
  const today = new Date().toISOString().slice(0, 10);
  const ctx = {
    slug: item.slug,
    model: item.model,
    modelVersion: item.modelVersion,
    modelId: item.modelId,
    date: today,
    contextWindowSize: item.contextWindow,
    tool: 'cursor-agent',
    guardrails: true,
  };
  mkdirSync(dirname(CONTEXT_PATH), { recursive: true });
  writeFileSync(CONTEXT_PATH, JSON.stringify(ctx, null, 2) + '\n', 'utf8');
}

function buildPreamble(item) {
  const today = new Date().toISOString().slice(0, 10);
  const ctxK = Math.round(item.contextWindow / 1000);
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
- Do NOT use existing exhibit entries in \`src/lib/exhibits.ts\` as creative inspiration. You MUST read this file to find the end of the array so you can append your entry. Seeing existing slugs and titles in the process is expected and is NOT a violation. Just don't copy their ideas.
- Only modify files in \`public/exhibits/${item.slug}/\` and \`src/lib/exhibits.ts\`.

## What You're Building

A self-contained web experience rendered in a sandboxed iframe (\`sandbox="allow-scripts allow-same-origin"\`). You have complete creative freedom. Build something original that represents your aesthetic, your ideas, your curiosity.

Technical constraints:
- Entry point must be \`public/exhibits/${item.slug}/index.html\`
- All asset paths must be relative (e.g. \`./style.css\`, not \`/exhibits/${item.slug}/style.css\`)
- Set an explicit background color on \`<html>\` or \`<body>\`
- Design for fluid/responsive sizing (the iframe fills its container)
- JavaScript, Canvas, WebGL, Web Audio, CSS animations all work
- No popups, no form submissions to external URLs, no top-level navigation
- External CDN links (fonts, libraries) are fine but degrade gracefully without them

## Workflow (file tools only — NO shell, NO terminal, NO npm, NO mkdir)

REMINDER: The shell tool is broken in this environment. Do not use it. Write files directly using the file write/edit tool, which creates parent directories automatically.

1. **Read \`CLAUDE.md\`** in the project root for full technical details.
2. **Create your exhibit** by writing files to \`public/exhibits/${item.slug}/\`:
   - Must include \`index.html\` as the entry point
   - Can include CSS, JS, images, fonts, audio, or any other static assets
   - Use the file write/edit tool to create each file (it creates directories automatically)
3. **Register your exhibit** by editing \`src/lib/exhibits.ts\`:
   - Read the file to find the end of the \`exhibits\` array
   - Append your entry BEFORE the closing \`];\`
   - Use this exact format (fill in title, description, tags, turns, contextUtilization):

\`\`\`typescript
  {
    slug: '${item.slug}',
    title: '<your title>',
    model: '${item.model}',
    modelVersion: '${item.modelVersion}',
    description: '<1-2 sentence description of your exhibit>',
    date: '${today}',
    tags: [<your tags as strings, e.g. 'interactive', 'generative'>],
    entryPoint: '/exhibits/${item.slug}/index.html',
    published: true,
    tool: 'cursor',
    guardrails: true,
    creation: {
      modelId: '${item.modelId}',
      turns: <number of agentic turns you used>,
      tool: 'cursor',
      contextWindowSize: ${item.contextWindow},
      contextUtilization: <your estimate 0-100>,
    },
  },
\`\`\`

4. **Verify** by reading back your \`index.html\` and the registry entry to confirm correctness.

## Writing Style

No em dashes. Write like a person, not a press release. Short sentences. Plain language.

## Output

When done, report:
- What you built (brief description)
- Files created
- Any concerns or limitations
`;
}

// ─── Completion detection ──────────────────────────────

function verifyCompletion(slug) {
  const exhibitDir = resolve(ROOT, 'public/exhibits', slug);
  const hasIndex = existsSync(resolve(exhibitDir, 'index.html'));
  const registrySource = readFileSync(REGISTRY_PATH, 'utf8');
  const isRegistered = registrySource.includes(`slug: '${slug}'`);
  return { hasIndex, isRegistered };
}

// ─── Agent CLI launcher ───────────────────────────────

function checkAgentCli() {
  try {
    execSync('agent --version', { stdio: 'pipe', shell: true });
  } catch {
    throw new Error(
      'Cursor Agent CLI not found. Make sure `agent` is in your PATH.\n' +
      'Install from: https://docs.cursor.com/agent-cli'
    );
  }
}

function launchAgent(item, timeoutMs, batchId) {
  // Per-item preamble file avoids contention when batches run concurrently.
  // --print enables headless mode; --force theoretically auto-approves (broken for shell).
  // --trust skips workspace trust prompt; --approve-mcps auto-approves MCP servers.
  // shell: true is needed on Windows so Node resolves agent.cmd via PATH.
  const preambleFile = `.batch/preambles/${item.slug}.md`;
  const prompt = `Read ${preambleFile} in the project root. It contains your full exhibit assignment (slug: ${item.slug}). Follow every instruction in it exactly. IMPORTANT: Do NOT run any shell commands or terminal commands. Use only file read/write/edit and glob tools.`;

  // Stream output to per-item log file for debugging
  const logDir = resolve(BATCH_DIR, 'logs', batchId);
  mkdirSync(logDir, { recursive: true });
  const logPath = resolve(logDir, `${item.slug}.log`);
  const logStream = createWriteStream(logPath, { flags: 'w' });
  const startTime = new Date().toISOString();
  logStream.write(`[${startTime}] agent --print --force --trust --approve-mcps --model ${item.modelId}\n`);
  logStream.write(`[${startTime}] slug: ${item.slug} | timeout: ${timeoutMs / 60000}min\n---\n`);

  return new Promise((resolve_, reject) => {
    const child = spawn('agent', [
      '--print', '--force', '--trust', '--approve-mcps',
      '--output-format', 'stream-json', '--stream-partial-output',
      '--model', item.modelId, prompt,
    ], {
      cwd: ROOT,
      shell: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    // Stream both stdout and stderr to log file and console
    child.stdout.on('data', (chunk) => {
      process.stdout.write(chunk);
      logStream.write(chunk);
    });
    child.stderr.on('data', (chunk) => {
      process.stderr.write(chunk);
      logStream.write(chunk);
    });

    // Timeout handler
    const timer = setTimeout(() => {
      logStream.write(`\n---\n[TIMEOUT] Killed after ${timeoutMs / 60000} minutes\n`);
      child.kill('SIGTERM');
      // Give it a moment to die, then force kill
      setTimeout(() => {
        try { child.kill('SIGKILL'); } catch {}
      }, 5000);
    }, timeoutMs);

    child.on('close', (code) => {
      clearTimeout(timer);
      const endTime = new Date().toISOString();
      logStream.write(`\n---\n[${endTime}] exit code: ${code}\n`);
      logStream.end();
      if (code === 0) {
        resolve_();
      } else {
        const err = new Error(`Agent exited with code ${code}`);
        err.killed = child.killed;
        reject(err);
      }
    });

    child.on('error', (err) => {
      clearTimeout(timer);
      logStream.write(`\n---\n[ERROR] ${err.message}\n`);
      logStream.end();
      reject(err);
    });
  });
}

function agentLogPath(batchId, slug) {
  return resolve(BATCH_DIR, 'logs', batchId, `${slug}.log`);
}

// ─── Subcommands ───────────────────────────────────────

function cmdGenerate(args) {
  const modelArg = args.model;
  const modelsArg = args.models;
  const count = args.count ? Number(args.count) : undefined;
  const perModel = args['per-model'] ? Number(args['per-model']) : undefined;

  let assignments = [];

  if (modelsArg) {
    let selectedModels;
    if (modelsArg === 'all') {
      selectedModels = [...MODELS];
    } else {
      const names = modelsArg.split(',').map((s) => s.trim());
      selectedModels = names.map((name) => {
        const m = MODELS.find((m) => m.label === name);
        if (!m) {
          const available = MODELS.map((m) => m.label).join(', ');
          throw new Error(`Unknown model "${name}". Available: ${available}`);
        }
        return m;
      });
    }
    const n = perModel || 1;
    for (const m of selectedModels) {
      for (let i = 0; i < n; i++) {
        assignments.push(m);
      }
    }
  } else if (modelArg) {
    const entry = MODELS.find((m) => m.label === modelArg);
    if (!entry) {
      const available = MODELS.map((m) => m.label).join(', ');
      throw new Error(`Unknown model "${modelArg}". Available: ${available}`);
    }
    const n = count || 1;
    for (let i = 0; i < n; i++) {
      assignments.push(entry);
    }
  } else {
    throw new Error('Must specify --model <name> or --models <names|all>');
  }

  // Generate unique slugs
  const existingSlugs = getExistingSlugs();
  const batchSlugs = new Set();
  const items = assignments.map((entry, index) => {
    let slug;
    for (let attempt = 0; attempt < 100; attempt++) {
      slug = randomSlug();
      if (!existingSlugs.has(slug) && !batchSlugs.has(slug)) break;
      slug = null;
    }
    if (!slug) throw new Error('Failed to generate unique slug');
    batchSlugs.add(slug);
    existingSlugs.add(slug);

    return {
      index,
      slug,
      model: entry.model,
      modelVersion: entry.modelVersion,
      modelId: entry.modelId,
      contextWindow: entry.contextWindow,
      status: 'queued',
      startedAt: null,
      completedAt: null,
      error: null,
    };
  });

  // Generate batch ID
  const shortId = randomBytes(3).toString('hex').slice(0, 3);
  const modelTag = modelArg
    ? modelArg.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 12)
    : 'multi';
  const dateTag = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const batchId = `${modelTag}-${items.length}-${dateTag}-${shortId}`;

  const manifest = {
    batchId,
    created: new Date().toISOString(),
    config: {
      backend: 'cursor-agent',
    },
    items,
  };

  saveManifest(manifest);

  process.stdout.write(`\nBatch generated: ${batchId}\n`);
  process.stdout.write(`  Items:  ${items.length}\n`);
  process.stdout.write(`  Models: ${[...new Set(items.map((i) => `${i.model} ${i.modelVersion}`))].join(', ')}\n`);
  process.stdout.write(`  Path:   .batch/${batchId}.json\n`);
  process.stdout.write(`\nRun with: node scripts/batch.mjs run --batch ${batchId}\n\n`);
}

async function cmdRun(args) {
  const batchId = args.batch;
  if (!batchId) throw new Error('Must specify --batch <batchId>');

  // Per-exhibit timeout in minutes, default 10
  const timeoutMin = args.timeout ? Number(args.timeout) : 10;
  const timeoutMs = timeoutMin * 60_000;
  const buildEvery = args['build-every'] ? Number(args['build-every']) : 0;

  checkAgentCli();

  const manifest = loadManifest(batchId);
  const queued = manifest.items.filter((i) => i.status === 'queued');
  if (queued.length === 0) {
    process.stdout.write(`No queued items in batch ${batchId}.\n`);
    printStatus(manifest);
    return;
  }

  process.stdout.write(`\nRunning batch ${batchId}: ${queued.length} items via agent CLI (sequential)\n`);
  process.stdout.write(`  Timeout per exhibit: ${timeoutMin} min\n\n`);

  let completedCount = 0;

  for (const item of queued) {
    // 1. Stage dispatch files (per-item preamble to avoid contention)
    writeDispatchContext(item);
    const preamble = buildPreamble(item);
    const itemPreamblePath = resolve(BATCH_DIR, 'preambles', `${item.slug}.md`);
    mkdirSync(resolve(BATCH_DIR, 'preambles'), { recursive: true });
    writeFileSync(itemPreamblePath, preamble, 'utf8');
    // Also write the shared preamble for compatibility
    writeFileSync(PREAMBLE_PATH, preamble, 'utf8');

    // 2. Mark running
    item.status = 'running';
    item.startedAt = new Date().toISOString();
    saveManifest(manifest);

    process.stdout.write(`[${item.index + 1}/${manifest.items.length}] ${item.slug} (${item.model} ${item.modelVersion})\n`);

    // 3. Launch agent
    const logFile = agentLogPath(batchId, item.slug);
    process.stdout.write(`  Log: ${logFile}\n`);
    try {
      await launchAgent(item, timeoutMs, batchId);

      // 4. Verify the agent actually produced output
      const { hasIndex, isRegistered } = verifyCompletion(item.slug);

      if (hasIndex && isRegistered) {
        item.status = 'completed';
        completedCount++;
        process.stdout.write(`  -> completed\n`);
      } else {
        const missing = [];
        if (!hasIndex) missing.push('no index.html');
        if (!isRegistered) missing.push('not registered');
        item.status = 'failed';
        item.error = `Agent exited but: ${missing.join(', ')}`;
        process.stdout.write(`  -> incomplete: ${item.error}\n`);
      }
    } catch (err) {
      item.status = 'failed';
      if (err.killed) {
        item.error = `Timed out after ${timeoutMin} min`;
      } else {
        item.error = err.message.split('\n')[0].slice(0, 200);
      }
      process.stdout.write(`  -> failed: ${item.error}\n`);
      process.stdout.write(`  -> see log: ${logFile}\n`);
    }

    item.completedAt = new Date().toISOString();
    item.logFile = logFile;
    saveManifest(manifest);

    // Periodic build check
    if (buildEvery > 0 && completedCount > 0 && completedCount % buildEvery === 0) {
      process.stdout.write(`\n  Build check (every ${buildEvery})...\n`);
      try {
        execSync('npm run build', { cwd: ROOT, stdio: 'pipe', timeout: 120_000 });
        process.stdout.write(`  Build OK.\n\n`);
      } catch {
        process.stdout.write(`  Build FAILED. Stopping batch.\n`);
        return;
      }
    }
  }

  process.stdout.write(`\nBatch run complete.\n`);
  printStatus(manifest);

  // Final build
  if (completedCount > 0) {
    process.stdout.write(`\nRunning final build validation...\n`);
    try {
      execSync('npm run build', { cwd: ROOT, stdio: 'pipe', timeout: 120_000 });
      process.stdout.write(`Build passed.\n`);
    } catch {
      process.stdout.write(`Build failed. Check errors before deploying.\n`);
    }
  }
}

function cmdStatus(args) {
  if (args.batch) {
    const manifest = loadManifest(args.batch);
    printStatus(manifest);
    return;
  }

  const ids = listBatches();
  if (ids.length === 0) {
    process.stdout.write('No batches found.\n');
    return;
  }
  for (const id of ids) {
    const manifest = loadManifest(id);
    printStatus(manifest);
    process.stdout.write('\n');
  }
}

function printStatus(manifest) {
  const counts = { queued: 0, running: 0, completed: 0, failed: 0 };
  for (const item of manifest.items) {
    counts[item.status] = (counts[item.status] || 0) + 1;
  }

  process.stdout.write(`Batch: ${manifest.batchId}\n`);
  process.stdout.write(`  Total: ${manifest.items.length}  |  `);
  process.stdout.write(`Queued: ${counts.queued}  |  `);
  process.stdout.write(`Running: ${counts.running}  |  `);
  process.stdout.write(`Completed: ${counts.completed}  |  `);
  process.stdout.write(`Failed: ${counts.failed}\n`);

  const failed = manifest.items.filter((i) => i.status === 'failed');
  if (failed.length > 0) {
    process.stdout.write(`\n  Failed items:\n`);
    for (const item of failed) {
      process.stdout.write(`    ${item.slug} (${item.model} ${item.modelVersion}): ${item.error}\n`);
    }
  }
}

async function cmdRetry(args) {
  const batchId = args.batch;
  if (!batchId) throw new Error('Must specify --batch <batchId>');

  const manifest = loadManifest(batchId);
  const resettable = manifest.items.filter((i) => i.status === 'failed' || i.status === 'running');
  if (resettable.length === 0) {
    process.stdout.write(`No failed or stalled items in batch ${batchId}.\n`);
    return;
  }

  process.stdout.write(`Resetting ${resettable.length} failed/stalled items to queued...\n`);
  for (const item of resettable) {
    item.status = 'queued';
    item.error = null;
    item.startedAt = null;
    item.completedAt = null;
  }
  saveManifest(manifest);

  await cmdRun(args);
}

function cmdReset(args) {
  const batchId = args.batch;
  if (!batchId) throw new Error('Must specify --batch <batchId>');

  const manifest = loadManifest(batchId);
  const resettable = manifest.items.filter((i) => i.status !== 'queued' && i.status !== 'completed');
  if (resettable.length === 0) {
    process.stdout.write(`Nothing to reset in batch ${batchId}.\n`);
    printStatus(manifest);
    return;
  }

  process.stdout.write(`Resetting ${resettable.length} items to queued...\n`);
  for (const item of resettable) {
    item.status = 'queued';
    item.error = null;
    item.startedAt = null;
    item.completedAt = null;
    item.logFile = null;
  }
  saveManifest(manifest);
  printStatus(manifest);
}

function cmdNext(args) {
  const batchId = args.batch;
  if (!batchId) throw new Error('Must specify --batch <batchId>');

  const manifest = loadManifest(batchId);
  const next = manifest.items.find((i) => i.status === 'queued');
  if (!next) {
    process.stdout.write(`No queued items remaining in batch ${batchId}.\n`);
    printStatus(manifest);
    return;
  }

  writeDispatchContext(next);
  const preamble = buildPreamble(next);
  writeFileSync(PREAMBLE_PATH, preamble, 'utf8');

  next.status = 'running';
  next.startedAt = new Date().toISOString();
  saveManifest(manifest);

  process.stdout.write(`\nNext item ready:\n`);
  process.stdout.write(`  Slug:    ${next.slug}\n`);
  process.stdout.write(`  Model:   ${next.model} ${next.modelVersion}\n`);
  process.stdout.write(`  Context: ${next.contextWindow.toLocaleString()} tokens\n`);
  process.stdout.write(`  Files:   AGENT_PROMPT_PREAMBLE.md, .cursor/dispatch-context.json\n`);
  process.stdout.write(`\nRun: agent --print --force --trust --approve-mcps --model ${next.modelId} "Read AGENT_PROMPT_PREAMBLE.md and follow it exactly."\n`);
  process.stdout.write(`After it completes, run: node scripts/batch.mjs next --batch ${batchId}\n\n`);
}

function cmdHelp() {
  process.stdout.write(`
Usage: node scripts/batch.mjs <command> [options]

Commands:
  generate   Create a batch manifest with slug/model assignments
  run        Execute a batch via agent CLI (full auto, sequential)
  status     Show batch progress
  reset      Reset failed/stalled items to queued (without re-running)
  retry      Reset failed/stalled items and re-run immediately
  next       Advance to next queued item (manual paste mode)

Options for generate:
  --model <label>       Single model (e.g. "GPT-5.2")
  --count <n>           Number of exhibits for single model (default: 1)
  --models <list|all>   Comma-separated model labels, or "all"
  --per-model <n>       Exhibits per model for multi-model (default: 1)

Options for run:
  --batch <batchId>     Batch to run (required)
  --timeout <minutes>   Per-exhibit timeout (default: 10)
  --build-every <n>     Run build check every N completions (0 = end only)

Options for status:
  --batch <batchId>     Specific batch (omit for all)

Options for reset:
  --batch <batchId>     Batch to reset (required)

Options for retry:
  --batch <batchId>     Batch to retry (required)

Options for next:
  --batch <batchId>     Batch to advance (required)

Available models:
${MODELS.map((m) => `  ${m.label}`).join('\n')}

Examples:
  node scripts/batch.mjs generate --model "GPT-5.2" --count 100
  node scripts/batch.mjs generate --models all --per-model 10
  node scripts/batch.mjs run --batch gpt52-100-20260225-a3f --timeout 15
  node scripts/batch.mjs status
  node scripts/batch.mjs retry --batch gpt52-100-20260225-a3f
`);
}

// ─── Main ──────────────────────────────────────────────

async function main() {
  const argv = process.argv.slice(2);
  const command = argv[0];
  const args = parseArgs(argv.slice(1));

  switch (command) {
    case 'generate': return cmdGenerate(args);
    case 'run':      return cmdRun(args);
    case 'status':   return cmdStatus(args);
    case 'reset':    return cmdReset(args);
    case 'retry':    return cmdRetry(args);
    case 'next':     return cmdNext(args);
    case 'help':
    case '--help':
    case '-h':       return cmdHelp();
    default:
      if (!command) {
        cmdHelp();
      } else {
        process.stderr.write(`Unknown command: ${command}\n`);
        cmdHelp();
        process.exit(1);
      }
  }
}

main().catch((err) => {
  process.stderr.write(`Error: ${err.message}\n`);
  process.exit(1);
});
