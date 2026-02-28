#!/usr/bin/env node
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, createWriteStream, renameSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { randomBytes } from 'node:crypto';
import { execSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  createPool,
  buildPreamble as buildPreambleLib,
  preambleHash as computePreambleHash,
  verifyPendingEntry,
  mergeRegistryEntries,
  createManifestWriter,
  auditAgentLog,
} from './batch-lib.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const BATCH_DIR = resolve(ROOT, '.batch');
const PENDING_DIR = resolve(BATCH_DIR, 'pending');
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

// ─── Completion detection ──────────────────────────────

function verifyCompletion(slug) {
  const exhibitDir = resolve(ROOT, 'public/exhibits', slug);
  const hasIndex = existsSync(resolve(exhibitDir, 'index.html'));
  const pending = verifyPendingEntry(slug, PENDING_DIR);
  const hasPending = pending.valid;
  return { hasIndex, hasPending };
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
  const preambleFile = `.batch/preambles/${item.slug}.md`;
  const prompt = `Read ${preambleFile} in the project root. It contains your full exhibit assignment (slug: ${item.slug}). Follow every instruction in it exactly. IMPORTANT: Do NOT run any shell commands or terminal commands. Use only file read/write/edit and glob tools.`;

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

    child.stdout.on('data', (chunk) => {
      logStream.write(chunk);
    });
    child.stderr.on('data', (chunk) => {
      logStream.write(chunk);
    });

    const timer = setTimeout(() => {
      logStream.write(`\n---\n[TIMEOUT] Killed after ${timeoutMs / 60000} minutes\n`);
      child.kill('SIGTERM');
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

const VALID_CONDITIONS = ['A', 'B', 'C', 'D', 'E'];

function cmdGenerate(args) {
  const modelArg = args.model;
  const modelsArg = args.models;
  const count = args.count ? Number(args.count) : undefined;
  const perModel = args['per-model'] ? Number(args['per-model']) : undefined;
  const conditionArg = args.condition ? String(args.condition).toUpperCase() : undefined;

  if (conditionArg && !VALID_CONDITIONS.includes(conditionArg)) {
    throw new Error(`Invalid condition "${conditionArg}". Must be one of: ${VALID_CONDITIONS.join(', ')}`);
  }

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

    const item = {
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
    if (conditionArg) item.condition = conditionArg;
    return item;
  });

  // Generate batch ID (include condition letter when specified)
  const shortId = randomBytes(3).toString('hex').slice(0, 3);
  const modelTag = modelArg
    ? modelArg.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 12)
    : 'multi';
  const dateTag = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const condTag = conditionArg ? `-cond${conditionArg}` : '';
  const batchId = `${modelTag}${condTag}-${items.length}-${dateTag}-${shortId}`;

  const manifest = {
    batchId,
    created: new Date().toISOString(),
    config: {
      backend: 'cursor-agent',
      condition: conditionArg || null,
    },
    items,
  };

  saveManifest(manifest);

  process.stdout.write(`\nBatch generated: ${batchId}\n`);
  process.stdout.write(`  Items:     ${items.length}\n`);
  process.stdout.write(`  Models:    ${[...new Set(items.map((i) => `${i.model} ${i.modelVersion}`))].join(', ')}\n`);
  if (conditionArg) {
    process.stdout.write(`  Condition: ${conditionArg}\n`);
  }
  process.stdout.write(`  Path:      .batch/${batchId}.json\n`);
  process.stdout.write(`\nRun with: node scripts/batch.mjs run --batch ${batchId}\n\n`);
}

async function cmdRun(args) {
  const batchId = args.batch;
  if (!batchId) throw new Error('Must specify --batch <batchId>');

  const concurrency = args.concurrency ? Number(args.concurrency) : 3;
  const timeoutMin = args.timeout ? Number(args.timeout) : 10;
  const timeoutMs = timeoutMin * 60_000;

  checkAgentCli();

  const claudeMdPath = resolve(ROOT, 'CLAUDE.md');
  const claudeMdBackup = resolve(ROOT, '.CLAUDE.md.batch-backup');
  let claudeMdMoved = false;

  // Safety net: restore stale backup from a previous crashed run
  if (existsSync(claudeMdBackup) && !existsSync(claudeMdPath)) {
    renameSync(claudeMdBackup, claudeMdPath);
    process.stdout.write('Restored CLAUDE.md from stale backup (previous run crashed?).\n');
  }

  // Temporarily hide CLAUDE.md from agents
  if (existsSync(claudeMdPath)) {
    renameSync(claudeMdPath, claudeMdBackup);
    claudeMdMoved = true;
    process.stdout.write('CLAUDE.md temporarily hidden for batch isolation.\n');
  }

  try {
  const manifest = loadManifest(batchId);
  const queued = manifest.items.filter((i) => i.status === 'queued');
  if (queued.length === 0) {
    process.stdout.write(`No queued items in batch ${batchId}.\n`);
    printStatus(manifest);
    return;
  }

  process.stdout.write(`\nRunning batch ${batchId}: ${queued.length} items via agent CLI (concurrency: ${concurrency})\n`);
  process.stdout.write(`  Timeout per exhibit: ${timeoutMin} min\n\n`);

  // 1. Prepare all preambles up front and store their hashes
  mkdirSync(resolve(BATCH_DIR, 'preambles'), { recursive: true });
  mkdirSync(PENDING_DIR, { recursive: true });
  for (const item of queued) {
    const preamble = buildPreambleLib(item);
    const itemPreamblePath = resolve(BATCH_DIR, 'preambles', `${item.slug}.md`);
    writeFileSync(itemPreamblePath, preamble, 'utf8');
    item.preambleHash = computePreambleHash(preamble);
  }

  // 2. Create serialized manifest writer
  const manifestWriter = createManifestWriter();
  const batchFilePath = batchPath(batchId);

  // 3. Build task closures for the pool
  const completedSlugs = [];
  const tasks = queued.map((item) => async () => {
    // Mark running
    item.status = 'running';
    item.startedAt = new Date().toISOString();
    await manifestWriter(manifest, batchFilePath);

    process.stdout.write(`[start] ${item.slug} (${item.model} ${item.modelVersion})\n`);
    const logFile = agentLogPath(batchId, item.slug);

    try {
      await launchAgent(item, timeoutMs, batchId);

      // Verify the agent produced output
      const { hasIndex, hasPending } = verifyCompletion(item.slug);

      if (hasIndex && hasPending) {
        item.status = 'completed';
        completedSlugs.push(item.slug);
        process.stdout.write(`[done]  ${item.slug} -> completed\n`);
      } else {
        const missing = [];
        if (!hasIndex) missing.push('no index.html');
        if (!hasPending) missing.push('no pending JSON');
        item.status = 'failed';
        item.error = `Agent exited but: ${missing.join(', ')}`;
        process.stdout.write(`[done]  ${item.slug} -> incomplete: ${item.error}\n`);
      }
    } catch (err) {
      item.status = 'failed';
      if (err.killed) {
        item.error = `Timed out after ${timeoutMin} min`;
      } else {
        item.error = err.message.split('\n')[0].slice(0, 200);
      }
      process.stdout.write(`[done]  ${item.slug} -> failed: ${item.error}\n`);
    }

    // Post-run audit
    try {
      const audit = auditAgentLog(logFile, item.slug, ROOT);
      item.audit = {
        totalReads: audit.totalReads,
        classifications: audit.classifications,
        confoundFiles: audit.confoundFiles,
        violations: audit.violations,
        clean: audit.clean,
      };
      if (!audit.clean) {
        process.stdout.write(`[warn]  ${item.slug} -> isolation violation detected\n`);
      }
    } catch (auditErr) {
      item.audit = { error: auditErr.message };
    }

    item.completedAt = new Date().toISOString();
    item.logFile = logFile;
    await manifestWriter(manifest, batchFilePath);
  });

  // 4. Run pool
  const runPool = createPool(concurrency);
  await runPool(tasks);

  process.stdout.write(`\nBatch run complete.\n`);
  printStatus(manifest);

  // 5. Merge registry entries from pending JSON files
  if (completedSlugs.length > 0) {
    process.stdout.write(`\nMerging ${completedSlugs.length} exhibit(s) into registry...\n`);
    const mergeResult = mergeRegistryEntries(completedSlugs, REGISTRY_PATH, PENDING_DIR, { batchId: manifest.batchId });

    if (mergeResult.merged.length > 0) {
      process.stdout.write(`  Merged: ${mergeResult.merged.join(', ')}\n`);
    }
    if (mergeResult.skipped.length > 0) {
      process.stdout.write(`  Skipped (already registered): ${mergeResult.skipped.join(', ')}\n`);
    }
    for (const err of mergeResult.errors) {
      process.stdout.write(`  Error (${err.slug}): ${err.error}\n`);
    }
  }

  // 6. Final build
  if (completedSlugs.length > 0) {
    process.stdout.write(`\nRunning final build validation...\n`);
    try {
      execSync('npm run build', { cwd: ROOT, stdio: 'pipe', timeout: 120_000 });
      process.stdout.write(`Build passed.\n`);
    } catch {
      process.stdout.write(`Build failed. Check errors before deploying.\n`);
    }
  }
  } finally {
    if (claudeMdMoved && existsSync(claudeMdBackup)) {
      renameSync(claudeMdBackup, claudeMdPath);
      process.stdout.write('CLAUDE.md restored.\n');
    }
  }
}

async function cmdMerge(args) {
  const batchId = args.batch;
  const singleSlug = args.slug;

  let slugsToMerge = [];

  if (singleSlug) {
    slugsToMerge = [singleSlug];
  } else if (batchId) {
    const manifest = loadManifest(batchId);
    slugsToMerge = manifest.items
      .filter((i) => i.status === 'completed')
      .map((i) => i.slug);
  } else {
    // Merge all files in .batch/pending/
    if (existsSync(PENDING_DIR)) {
      slugsToMerge = readdirSync(PENDING_DIR)
        .filter((f) => f.endsWith('.json'))
        .map((f) => f.replace('.json', ''));
    }
  }

  if (slugsToMerge.length === 0) {
    process.stdout.write('No pending entries to merge.\n');
    return;
  }

  process.stdout.write(`Merging ${slugsToMerge.length} pending entry/entries into registry...\n`);
  const mergeOptions = batchId ? { batchId } : undefined;
  const result = mergeRegistryEntries(slugsToMerge, REGISTRY_PATH, PENDING_DIR, mergeOptions);

  if (result.merged.length > 0) {
    process.stdout.write(`  Merged: ${result.merged.join(', ')}\n`);
  }
  if (result.skipped.length > 0) {
    process.stdout.write(`  Skipped (already registered): ${result.skipped.join(', ')}\n`);
  }
  for (const err of result.errors) {
    process.stdout.write(`  Error (${err.slug}): ${err.error}\n`);
  }

  process.stdout.write(`\nDone. ${result.merged.length} merged, ${result.skipped.length} skipped, ${result.errors.length} errors.\n`);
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
  if (manifest.config?.condition) {
    process.stdout.write(`  Condition: ${manifest.config.condition}\n`);
  }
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
  const preamble = buildPreambleLib(next);
  const itemPreamblePath = resolve(BATCH_DIR, 'preambles', `${next.slug}.md`);
  mkdirSync(resolve(BATCH_DIR, 'preambles'), { recursive: true });
  writeFileSync(itemPreamblePath, preamble, 'utf8');
  writeFileSync(PREAMBLE_PATH, preamble, 'utf8');

  next.status = 'running';
  next.startedAt = new Date().toISOString();
  next.preambleHash = computePreambleHash(preamble);
  saveManifest(manifest);

  process.stdout.write(`\nNext item ready:\n`);
  process.stdout.write(`  Slug:    ${next.slug}\n`);
  process.stdout.write(`  Model:   ${next.model} ${next.modelVersion}\n`);
  process.stdout.write(`  Context: ${next.contextWindow.toLocaleString()} tokens\n`);
  process.stdout.write(`  Files:   AGENT_PROMPT_PREAMBLE.md, .cursor/dispatch-context.json\n`);
  process.stdout.write(`\nRun: agent --print --force --trust --approve-mcps --model ${next.modelId} "Read AGENT_PROMPT_PREAMBLE.md and follow it exactly."\n`);
  process.stdout.write(`After it completes, run: node scripts/batch.mjs merge --slug ${next.slug}\n`);
  process.stdout.write(`Then: node scripts/batch.mjs next --batch ${batchId}\n\n`);
}

function cmdHelp() {
  process.stdout.write(`
Usage: node scripts/batch.mjs <command> [options]

Commands:
  generate   Create a batch manifest with slug/model assignments
  run        Execute a batch via agent CLI (parallel, default concurrency 3)
  merge      Merge pending JSON entries into exhibits.ts registry
  status     Show batch progress
  reset      Reset failed/stalled items to queued (without re-running)
  retry      Reset failed/stalled items and re-run immediately
  next       Advance to next queued item (manual paste mode)

Options for generate:
  --model <label>       Single model (e.g. "GPT-5.2")
  --count <n>           Number of exhibits for single model (default: 1)
  --models <list|all>   Comma-separated model labels, or "all"
  --per-model <n>       Exhibits per model for multi-model (default: 1)
  --condition <A-E>     Experimental condition (A=control, B=stripped, C=anti-default, D=expanded, E=forced-iteration)

Options for run:
  --batch <batchId>     Batch to run (required)
  --concurrency <n>     Max simultaneous agents (default: 3)
  --timeout <minutes>   Per-exhibit timeout (default: 10)

Options for merge:
  --batch <batchId>     Merge all completed items from a batch
  --slug <slug>         Merge a single pending entry
  (no args)             Merge all files in .batch/pending/

Options for status:
  --batch <batchId>     Specific batch (omit for all)

Options for reset:
  --batch <batchId>     Batch to reset (required)

Options for retry:
  --batch <batchId>     Batch to retry (required)
  --concurrency <n>     Max simultaneous agents (default: 3)

Options for next:
  --batch <batchId>     Batch to advance (required)

Available models:
${MODELS.map((m) => `  ${m.label}`).join('\n')}

Examples:
  node scripts/batch.mjs generate --model "GPT-5.2" --count 10
  node scripts/batch.mjs run --batch gpt52-10-20260225-a3f --concurrency 5
  node scripts/batch.mjs merge --batch gpt52-10-20260225-a3f
  node scripts/batch.mjs merge --slug abc-123
  node scripts/batch.mjs status
  node scripts/batch.mjs retry --batch gpt52-10-20260225-a3f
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
    case 'merge':    return cmdMerge(args);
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
