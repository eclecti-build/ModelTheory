#!/usr/bin/env node
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, createWriteStream, renameSync, cpSync, copyFileSync, rmSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { randomBytes, createHash } from 'node:crypto';
import { execSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import {
  createPool,
  buildPreamble as buildPreambleLib,
  preambleHash as computePreambleHash,
  verifyPendingEntry,
  mergeRegistryEntries,
  hydratePendingForMerge,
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
const BATCH003_CONSTRAINTS_FILE = 'prompts/batch003-constraints.md';

// ─── Model Rolodex ─────────────────────────────────────
// `modelId` is the canonical research identifier stored in exhibit metadata.
// `cliModel` is the Cursor Agent CLI model name passed to `agent --model`.
//
// Pinning caveat (Batch 003):
//   These are floating aliases routed through the Cursor Agent CLI, not
//   provider-pinned snapshot IDs (e.g. claude-opus-4-6-20250514). The CLI
//   is an opaque intermediary; we cannot verify or control the exact
//   provider-side model endpoint it resolves to. For reproducibility we
//   record: (1) the cliModel string, (2) the Cursor CLI build version
//   (`config.cursorVersion`), and (3) per-item execution timestamps.
//   A future batch may use direct provider APIs to obtain date-pinned IDs.

const MODELS = [
  { label: 'Claude Sonnet 4.6',  model: 'Claude',   modelVersion: 'Sonnet 4.6',  modelId: 'sonnet-4.6',    cliModel: 'claude-4.6-sonnet-medium',  contextWindow: 200000  },
  { label: 'Claude Opus 4.6',    model: 'Claude',   modelVersion: 'Opus 4.6',    modelId: 'opus-4.6',      cliModel: 'claude-4.6-opus-high',      contextWindow: 200000  },
  { label: 'GPT-5.3 Codex',      model: 'GPT',      modelVersion: '5.3 Codex',   modelId: 'gpt-5.3-codex', cliModel: 'gpt-5.3-codex',             contextWindow: 1000000 },
  { label: 'GPT-5.2',            model: 'GPT',      modelVersion: '5.2',         modelId: 'gpt-5.2',       cliModel: 'gpt-5.2',                   contextWindow: 1000000 },
  { label: 'Gemini 3 Pro',       model: 'Gemini',   modelVersion: '3 Pro',       modelId: 'gemini-3-pro',  cliModel: 'gemini-3.1-pro',            contextWindow: 1000000 },
  { label: 'Gemini 3 Flash',     model: 'Gemini',   modelVersion: '3 Flash',     modelId: 'gemini-3-flash',cliModel: 'gemini-3-flash',            contextWindow: 200000  },
  { label: 'Kimi K2.5',          model: 'Kimi',     modelVersion: 'K2.5',        modelId: 'kimi-k2.5',     cliModel: 'kimi-k2.5',                 contextWindow: 131072  },
  { label: 'Grok',               model: 'Grok',     modelVersion: '',            modelId: 'grok',          cliModel: 'grok-4-20',                 contextWindow: 131072  },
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

// ─── Sterile Workspace (Batch 003+) ───────────────────

/**
 * Create a sterile temp workspace for a single agent.
 * Contains only the files the agent is allowed to see.
 *
 * Layout:
 *   <tempdir>/constraints.md        (copy of prompts/batch003-constraints.md)
 *   <tempdir>/prompt.md             (substituted frozen prompt)
 *   <tempdir>/exhibits/<slug>/      (empty, agent writes here)
 *   <tempdir>/pending/              (empty, agent writes <slug>.json here)
 *
 * @param {string} slug           Exhibit slug
 * @param {string} promptText     Already-substituted prompt text
 * @param {string} constraintsPath Absolute path to prompts/batch003-constraints.md
 * @returns {string} Absolute path to the temp workspace directory
 */
function createSterileWorkspace(slug, promptText, constraintsPath) {
  const hex = randomBytes(4).toString('hex');
  const wsDir = resolve(tmpdir(), `model-theory-batch003-${slug}-${hex}`);

  mkdirSync(wsDir, { recursive: true });

  // Copy constraints file (renamed for neutrality)
  copyFileSync(constraintsPath, resolve(wsDir, 'constraints.md'));

  // Write the substituted prompt
  writeFileSync(resolve(wsDir, 'prompt.md'), promptText, 'utf8');

  // Create empty exhibit directory
  mkdirSync(resolve(wsDir, 'exhibits', slug), { recursive: true });

  // Create empty pending directory
  mkdirSync(resolve(wsDir, 'pending'), { recursive: true });

  return wsDir;
}

/**
 * Copy results from sterile workspace back to the main repo.
 * Race-safe: each worker targets a unique slug directory, so no concurrent overlap.
 * @param {string} workspace  Absolute path to sterile workspace
 * @param {string} slug       Exhibit slug (unique per batch item, ensures no overlap)
 */
function copyResultsBack(workspace, slug) {
  const wsExhibitDir = resolve(workspace, 'exhibits', slug);
  const targetExhibitDir = resolve(ROOT, 'public', 'exhibits', slug);
  if (existsSync(wsExhibitDir)) {
    // Clear stale artifacts from prior runs before copying
    if (existsSync(targetExhibitDir)) {
      rmSync(targetExhibitDir, { recursive: true, force: true });
    }
    cpSync(wsExhibitDir, targetExhibitDir, { recursive: true });
    const fileCount = readdirSync(targetExhibitDir, { recursive: true }).length;
    process.stdout.write(`[copy]  ${slug}: ${fileCount} file(s) copied back\n`);
  }

  const wsPending = resolve(workspace, 'pending', `${slug}.json`);
  const targetPending = resolve(PENDING_DIR, `${slug}.json`);
  if (existsSync(wsPending)) {
    mkdirSync(PENDING_DIR, { recursive: true });
    copyFileSync(wsPending, targetPending);
  }
}

/**
 * Clean up sterile workspace with retry logic for Windows file locks.
 * @param {string} workspace  Absolute path to sterile workspace
 */
async function cleanupWorkspace(workspace) {
  const MAX_RETRIES = 3;
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      rmSync(workspace, { recursive: true, force: true });
      return;
    } catch (err) {
      if (attempt < MAX_RETRIES) {
        await new Promise((r) => setTimeout(r, 500 * Math.pow(2, attempt)));
      } else {
        process.stdout.write(`[warn] Could not clean workspace after ${MAX_RETRIES + 1} attempts: ${workspace}\n`);
        process.stdout.write(`[warn] Manual cleanup may be needed: ${err.message}\n`);
      }
    }
  }
}

// ─── Completion detection ──────────────────────────────

function verifyCompletion(slug, options) {
  const exhibitDir = resolve(ROOT, 'public/exhibits', slug);
  const hasIndex = existsSync(resolve(exhibitDir, 'index.html'));
  const pending = verifyPendingEntry(slug, PENDING_DIR, options);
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

function launchAgent(item, timeoutMs, batchId, workspace) {
  // In sterile mode, prompt is at <workspace>/prompt.md; otherwise project-relative preamble
  const prompt = workspace
    ? `Read prompt.md and follow it exactly. IMPORTANT: Do NOT run any shell commands or terminal commands. Use only file read/write/edit and glob tools.`
    : `Read .batch/preambles/${item.slug}.md in the project root. It contains your full exhibit assignment (slug: ${item.slug}). Follow every instruction in it exactly. IMPORTANT: Do NOT run any shell commands or terminal commands. Use only file read/write/edit and glob tools.`;

  const agentCwd = workspace || ROOT;

  const logDir = resolve(BATCH_DIR, 'logs', batchId);
  mkdirSync(logDir, { recursive: true });
  const logPath = resolve(logDir, `${item.slug}.log`);
  const logStream = createWriteStream(logPath, { flags: 'w' });
  const startTime = new Date().toISOString();
  const cliModel = item.cliModel || item.modelId;
  if (!/^[a-zA-Z0-9._:-]+$/.test(cliModel)) {
    logStream.end();
    throw new Error(`Invalid model ID "${cliModel}" — must match /^[a-zA-Z0-9._:-]+$/`);
  }
  if (!/^[a-z0-9-]+$/.test(item.slug)) {
    logStream.end();
    throw new Error(`Invalid slug "${item.slug}" — must match /^[a-z0-9-]+$/`);
  }
  logStream.write(`[${startTime}] agent --print --force --trust --approve-mcps --model ${cliModel}\n`);
  logStream.write(`[${startTime}] slug: ${item.slug} | timeout: ${timeoutMs / 60000}min | cwd: ${agentCwd}\n---\n`);

  return new Promise((resolve_, reject) => {
    const child = spawn('agent', [
      '--print', '--force', '--trust', '--approve-mcps',
      '--output-format', 'stream-json', '--stream-partial-output',
      '--model', cliModel, prompt,
    ], {
      cwd: agentCwd,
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

const VALID_CONDITIONS = ['A', 'B', 'C', 'D', 'E', 'Control-Sterile', 'Forced-Iteration'];

function cmdGenerate(args) {
  const modelArg = args.model;
  const modelsArg = args.models;
  const count = args.count ? Number(args.count) : undefined;
  const perModel = args['per-model'] ? Number(args['per-model']) : undefined;
  const promptArg = args.prompt; // path to frozen prompt file (Batch 003+)

  // Condition: preserve case for Batch 003 string labels, uppercase for legacy A-E
  let conditionArg = args.condition ? String(args.condition) : undefined;
  if (conditionArg && /^[a-eA-E]$/.test(conditionArg)) {
    conditionArg = conditionArg.toUpperCase();
  }

  if (conditionArg && !VALID_CONDITIONS.includes(conditionArg)) {
    throw new Error(`Invalid condition "${conditionArg}". Must be one of: ${VALID_CONDITIONS.join(', ')}`);
  }

  // Batch 003 conditions require --prompt to enable sterile mode
  const STERILE_CONDITIONS = ['Control-Sterile', 'Forced-Iteration'];
  if (conditionArg && STERILE_CONDITIONS.includes(conditionArg) && !promptArg) {
    throw new Error(
      `Batch 003 condition "${conditionArg}" requires --prompt <path>. ` +
      `Without it, legacy buildPreamble() runs instead, which includes model self-identification ` +
      `and shuffled tech lists that would invalidate experiment controls.`
    );
  }
  // Sterile mode (--prompt) requires --condition for downstream analysis
  if (promptArg && !conditionArg) {
    throw new Error(
      `--prompt requires --condition. Sterile batches without an explicit condition ` +
      `will have all exhibits rejected at merge time.`
    );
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
      cliModel: entry.cliModel || entry.modelId,
      contextWindow: entry.contextWindow,
      condition: conditionArg || null,
      status: 'queued',
      workspaceRoot: null,
      preambleHash: null,
      startedAt: null,
      completedAt: null,
      error: null,
    };
    return item;
  });

  // Generate batch ID (include condition tag when specified)
  const shortId = randomBytes(3).toString('hex').slice(0, 3);
  const modelTag = modelArg
    ? modelArg.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 12)
    : 'multi';
  const dateTag = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const condTag = conditionArg
    ? `-cond${conditionArg.replace(/[^a-zA-Z0-9-]/g, '')}`
    : '';
  const batchId = `${modelTag}${condTag}-${items.length}-${dateTag}-${shortId}`;

  // Build config
  const config = {
    backend: 'cursor-agent',
    condition: conditionArg || null,
  };

  // Sterile mode config (Batch 003+): when --prompt is provided
  if (promptArg) {
    const promptFullPath = resolve(ROOT, promptArg);
    if (!existsSync(promptFullPath)) {
      throw new Error(`Prompt file not found: ${promptArg}`);
    }
    const constraintsFile = BATCH003_CONSTRAINTS_FILE;
    const constraintsPath = resolve(ROOT, constraintsFile);
    if (!existsSync(constraintsPath)) {
      throw new Error(`Constraints file not found: ${constraintsFile}`);
    }

    const promptContent = readFileSync(promptFullPath, 'utf8');
    const constraintsContent = readFileSync(constraintsPath, 'utf8');
    const sha256 = (text) => createHash('sha256').update(text, 'utf8').digest('hex');

    config.promptFile = promptArg;
    config.promptHash = sha256(promptContent);
    config.constraintsFile = constraintsFile;
    config.constraintsHash = sha256(constraintsContent);
    config.sterile = true;
    config.batchVersion = 3;
    // Cursor Agent CLI version (best-effort; falls back if unavailable)
    try {
      config.cursorVersion = execSync('agent --version', { stdio: 'pipe', shell: true }).toString().trim();
    } catch {
      config.cursorVersion = 'unknown';
    }
    config.samplingNote = 'Cursor Agent CLI does not expose sampling parameters. Default sampling used for all exhibits.';
    // Model-pinning provenance: record the full rolodex snapshot so reviewers
    // can see exactly which aliases were available and which were selected.
    config.modelPinning = {
      method: 'cursor-cli-alias',
      note: 'Model IDs are floating aliases routed through the Cursor Agent CLI. '
          + 'We cannot verify the provider-side snapshot these resolve to. '
          + 'Cursor CLI version and per-item timestamps are the best available provenance.',
      rolodex: selectedModels.map((m) => ({
        label: m.label,
        modelId: m.modelId,
        cliModel: m.cliModel,
        contextWindow: m.contextWindow,
      })),
    };
    // Extractor hash for provenance
    const extractorPath = resolve(ROOT, 'scripts', 'analyze-exhibit.mjs');
    if (existsSync(extractorPath)) {
      config.extractorHash = sha256(readFileSync(extractorPath, 'utf8'));
    }
  }

  const manifest = {
    batchId,
    created: new Date().toISOString(),
    config,
    items,
  };

  saveManifest(manifest);

  process.stdout.write(`\nBatch generated: ${batchId}\n`);
  process.stdout.write(`  Items:     ${items.length}\n`);
  process.stdout.write(`  Models:    ${[...new Set(items.map((i) => `${i.model} ${i.modelVersion}`))].join(', ')}\n`);
  if (conditionArg) {
    process.stdout.write(`  Condition: ${conditionArg}\n`);
  }
  if (promptArg) {
    process.stdout.write(`  Prompt:    ${promptArg}\n`);
    process.stdout.write(`  Mode:      sterile\n`);
    process.stdout.write(`  Prompt hash:  ${config.promptHash.slice(0, 12)}...\n`);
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

  const manifest = loadManifest(batchId);
  const sterile = !!manifest.config?.sterile;
  const today = new Date().toISOString().slice(0, 10);

  const claudeMdPath = resolve(ROOT, 'CLAUDE.md');
  const claudeMdBackup = resolve(ROOT, '.CLAUDE.md.batch-backup');
  let claudeMdMoved = false;

  // Safety net: restore stale backup from a previous crashed run
  if (existsSync(claudeMdBackup) && !existsSync(claudeMdPath)) {
    renameSync(claudeMdBackup, claudeMdPath);
    process.stdout.write('Restored CLAUDE.md from stale backup (previous run crashed?).\n');
  }

  // Temporarily hide CLAUDE.md from agents (belt+suspenders even in sterile mode)
  if (existsSync(claudeMdPath)) {
    renameSync(claudeMdPath, claudeMdBackup);
    claudeMdMoved = true;
    process.stdout.write('CLAUDE.md temporarily hidden for batch isolation.\n');
  }

  // Also hide .cursorrules (Cursor Agent CLI may auto-load from project root regardless of cwd)
  const cursorrulePath = resolve(ROOT, '.cursorrules');
  const cursorruleBackup = resolve(ROOT, '.cursorrules.batch-backup');
  let cursorruleMoved = false;
  if (existsSync(cursorruleBackup) && !existsSync(cursorrulePath)) {
    renameSync(cursorruleBackup, cursorrulePath);
    process.stdout.write('Restored .cursorrules from stale backup.\n');
  }
  if (existsSync(cursorrulePath)) {
    renameSync(cursorrulePath, cursorruleBackup);
    cursorruleMoved = true;
    process.stdout.write('.cursorrules temporarily hidden for batch isolation.\n');
  }

  try {
  const queued = manifest.items.filter((i) => i.status === 'queued');
  if (queued.length === 0) {
    process.stdout.write(`No queued items in batch ${batchId}.\n`);
    printStatus(manifest);
    return;
  }

  process.stdout.write(`\nRunning batch ${batchId}: ${queued.length} items via agent CLI (concurrency: ${concurrency})\n`);
  process.stdout.write(`  Timeout per exhibit: ${timeoutMin} min\n`);
  if (sterile) process.stdout.write(`  Mode: sterile workspace\n`);
  process.stdout.write('\n');

  // Load frozen prompt template for sterile mode
  const constraintsPath = resolve(ROOT, BATCH003_CONSTRAINTS_FILE);
  let verifiedPromptTemplate = null;
  if (sterile) {
    const promptFile = manifest.config.promptFile;
    if (!promptFile) throw new Error('Sterile batch missing config.promptFile');
    // Validate prompt file exists (read is deferred to per-item substitution)
    if (!existsSync(resolve(ROOT, promptFile))) {
      throw new Error(`Prompt file not found: ${promptFile}`);
    }

    // Verify prompt and constraints haven't changed since manifest generation
    const sha256 = (text) => createHash('sha256').update(text, 'utf8').digest('hex');
    const promptContent = readFileSync(resolve(ROOT, promptFile), 'utf8');
    const currentPromptHash = sha256(promptContent);
    // Cache verified template for per-item substitution (prevents mid-run prompt drift)
    verifiedPromptTemplate = promptContent;
    if (currentPromptHash !== manifest.config.promptHash) {
      throw new Error(
        `Prompt file has changed since manifest was generated.\n` +
        `  Expected hash: ${manifest.config.promptHash.slice(0, 16)}...\n` +
        `  Current hash:  ${currentPromptHash.slice(0, 16)}...\n` +
        `Re-generate the manifest or restore the original prompt file.`
      );
    }
    const constraintsFile = manifest.config.constraintsFile;
    if (!constraintsFile) throw new Error('Sterile batch missing config.constraintsFile');
    const constraintsFullPath = resolve(ROOT, constraintsFile);
    if (!existsSync(constraintsFullPath)) {
      throw new Error(`Constraints file not found: ${constraintsFile}`);
    }
    const currentConstraintsHash = sha256(readFileSync(constraintsFullPath, 'utf8'));
    if (currentConstraintsHash !== manifest.config.constraintsHash) {
      throw new Error(
        `Constraints file has changed since manifest was generated.\n` +
        `  Expected hash: ${manifest.config.constraintsHash.slice(0, 16)}...\n` +
        `  Current hash:  ${currentConstraintsHash.slice(0, 16)}...\n` +
        `Re-generate the manifest or restore the original constraints file.`
      );
    }
  }

  // ── Sterile vs. Legacy mode ──────────────────────────────
  // Sterile (Batch 003+): agents run in isolated temp workspaces with frozen prompts.
  //   cmdRun produces + audits only; cmdMerge handles registry integration separately.
  // Legacy (Batch 001-002): agents run in the project root with dynamic preambles.
  //   cmdRun produces, merges, and builds in one pass.
  // See docs/batch-003-implementation.md for design rationale.

  // Prepare preambles (legacy mode) or ensure pending dir exists (sterile mode)
  mkdirSync(resolve(BATCH_DIR, 'preambles'), { recursive: true });
  mkdirSync(PENDING_DIR, { recursive: true });

  if (!sterile) {
    // Legacy: generate preambles up front
    for (const item of queued) {
      const preamble = buildPreambleLib(item);
      const itemPreamblePath = resolve(BATCH_DIR, 'preambles', `${item.slug}.md`);
      writeFileSync(itemPreamblePath, preamble, 'utf8');
      item.preambleHash = computePreambleHash(preamble);
    }
  }

  // Create serialized manifest writer
  const manifestWriter = createManifestWriter();
  const batchFilePath = batchPath(batchId);

  // Build task closures for the pool
  const tasks = queued.map((item) => async () => {
    // Mark running
    item.status = 'running';
    item.startedAt = new Date().toISOString();

    let workspace = null;

    if (sterile) {
      // Substitute slug/date into cached (hash-verified) prompt template
      const substituted = verifiedPromptTemplate.replaceAll('{{slug}}', item.slug).replaceAll('{{date}}', today);
      item.preambleHash = computePreambleHash(substituted);

      // Also write to .batch/preambles/ for archival
      const archivePath = resolve(BATCH_DIR, 'preambles', `${item.slug}.md`);
      writeFileSync(archivePath, substituted, 'utf8');
      writeFileSync(resolve(BATCH_DIR, 'preambles', `${item.slug}.hash`), item.preambleHash, 'utf8');

      // Create sterile workspace
      workspace = createSterileWorkspace(item.slug, substituted, constraintsPath);
      item.workspaceRoot = workspace;
    }

    await manifestWriter(manifest, batchFilePath);

    process.stdout.write(`[start] ${item.slug} (${item.model} ${item.modelVersion})\n`);
    const logFile = agentLogPath(batchId, item.slug);

    try {
      await launchAgent(item, timeoutMs, batchId, workspace);

      // In sterile mode, copy results back before verification
      if (workspace) {
        copyResultsBack(workspace, item.slug);
      }

      // Verify the agent produced output
      const { hasIndex, hasPending } = verifyCompletion(item.slug, { sterile });

      if (hasIndex && hasPending) {
        item.status = 'completed';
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
      // Still try to copy results even on failure (partial output)
      if (workspace) {
        try {
          copyResultsBack(workspace, item.slug);
        } catch (copyErr) {
          process.stdout.write(`[warn] ${item.slug}: could not copy partial results: ${copyErr.message}\n`);
        }
      }
      item.status = 'failed';
      if (err.killed) {
        item.error = `Timed out after ${timeoutMin} min`;
      } else {
        item.error = err.message.split('\n')[0].slice(0, 200);
      }
      process.stdout.write(`[done]  ${item.slug} -> failed: ${item.error}\n`);
    } finally {
      // Clean up sterile workspace
      if (workspace) await cleanupWorkspace(workspace);
    }

    // Post-run audit
    try {
      const auditOpts = {};
      if (item.workspaceRoot) auditOpts.workspaceRoot = item.workspaceRoot;
      const audit = auditAgentLog(logFile, item.slug, ROOT, auditOpts);
      item.audit = {
        totalReads: audit.totalReads,
        classifications: audit.classifications,
        confoundFiles: audit.confoundFiles,
        violations: audit.violations,
        clean: audit.clean,
        strictClean: audit.strictClean,
      };
      if (sterile && !audit.strictClean) {
        process.stdout.write(`[warn]  ${item.slug} -> not strict-clean (confounds: ${audit.confoundFiles.length}, violations: ${audit.violations.length})\n`);
      } else if (!audit.clean) {
        process.stdout.write(`[warn]  ${item.slug} -> isolation violation detected\n`);
      }
    } catch (auditErr) {
      item.audit = { error: auditErr.message };
    }

    item.completedAt = new Date().toISOString();
    item.logFile = logFile;
    await manifestWriter(manifest, batchFilePath);
  });

  // Run pool
  const runPool = createPool(concurrency);
  await runPool(tasks);

  process.stdout.write(`\nBatch run complete.\n`);
  printStatus(manifest);

  // For sterile batches: cmdRun is a producer and auditor only.
  // No merge, no build. Use `cmdMerge --batch <id>` separately.
  if (sterile) {
    const completed = manifest.items.filter((i) => i.status === 'completed');
    const strictCleanCount = completed.filter((i) => i.audit?.strictClean).length;
    process.stdout.write(`\nSterile mode: ${completed.length} completed, ${strictCleanCount} strict-clean.\n`);
    process.stdout.write(`Run merge separately: node scripts/batch.mjs merge --batch ${batchId}\n`);
  } else {
    // Legacy behavior: auto-merge and build
    const completedSlugs = manifest.items
      .filter((i) => i.status === 'completed')
      .map((i) => i.slug);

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

      process.stdout.write(`\nRunning final build validation...\n`);
      try {
        execSync('npm run build', { cwd: ROOT, stdio: 'pipe', timeout: 120_000 });
        process.stdout.write(`Build passed.\n`);
      } catch {
        process.stdout.write(`Build failed. Check errors before deploying.\n`);
      }
    }
  }
  } finally {
    if (claudeMdMoved && existsSync(claudeMdBackup)) {
      try {
        renameSync(claudeMdBackup, claudeMdPath);
        process.stdout.write('CLAUDE.md restored.\n');
      } catch (err) {
        process.stderr.write(`[CRITICAL] Failed to restore CLAUDE.md from backup: ${err.message}\n`);
        process.stderr.write(`  Backup location: ${claudeMdBackup}\n`);
        process.stderr.write(`  Restore manually: rename .CLAUDE.md.batch-backup -> CLAUDE.md\n`);
      }
    }
    if (cursorruleMoved && existsSync(cursorruleBackup)) {
      try {
        renameSync(cursorruleBackup, cursorrulePath);
        process.stdout.write('.cursorrules restored.\n');
      } catch (err) {
        process.stderr.write(`[CRITICAL] Failed to restore .cursorrules from backup: ${err.message}\n`);
        process.stderr.write(`  Backup location: ${cursorruleBackup}\n`);
        process.stderr.write(`  Restore manually: rename .cursorrules.batch-backup -> .cursorrules\n`);
      }
    }
  }
}

async function cmdMerge(args) {
  const batchId = args.batch;
  const singleSlug = args.slug;

  let manifest = null;
  let slugsToMerge = [];
  let skippedNotClean = [];

  if (singleSlug) {
    if (batchId) {
      manifest = loadManifest(batchId);
      // Enforce strict-clean gate for sterile batches even on single-slug merge
      if (manifest.config?.sterile) {
        const item = manifest.items.find((i) => i.slug === singleSlug);
        if (item && !item.audit?.strictClean) {
          process.stdout.write(`Rejected: ${singleSlug} is not strict-clean. Use batch-level merge or inspect audit.\n`);
          return;
        }
      }
    }
    slugsToMerge = [singleSlug];
  } else if (batchId) {
    manifest = loadManifest(batchId);
    const sterile = !!manifest.config?.sterile;

    // For sterile batches, only merge strict-clean completed items
    slugsToMerge = [];
    for (const item of manifest.items) {
      if (item.status !== 'completed') continue;
      if (sterile && !item.audit?.strictClean) {
        skippedNotClean.push(item.slug);
        continue;
      }
      slugsToMerge.push(item.slug);
    }
  } else {
    // Merge all files in .batch/pending/ (legacy/manual mode, no hydration)
    if (existsSync(PENDING_DIR)) {
      slugsToMerge = readdirSync(PENDING_DIR)
        .filter((f) => f.endsWith('.json'))
        .map((f) => f.replace('.json', ''));
    }
  }

  if (skippedNotClean.length > 0) {
    process.stdout.write(`Skipped (not strict-clean): ${skippedNotClean.length} exhibit(s)\n`);
    for (const s of skippedNotClean) {
      process.stdout.write(`  ${s}\n`);
    }
  }

  if (slugsToMerge.length === 0) {
    process.stdout.write('No pending entries to merge.\n');
    return;
  }

  // Hydrate pending entries from manifest metadata (Batch 003+)
  if (manifest?.config?.sterile) {
    const itemMap = new Map(manifest.items.map((i) => [i.slug, i]));
    const conditionRejected = [];
    const hydrationFailed = [];
    for (const slug of slugsToMerge) {
      const pendingPath = resolve(PENDING_DIR, `${slug}.json`);
      if (!existsSync(pendingPath)) continue;
      let data;
      try {
        data = JSON.parse(readFileSync(pendingPath, 'utf8'));
      } catch (err) {
        process.stderr.write(`[error] Corrupted pending JSON for ${slug}: ${err.message}\n`);
        hydrationFailed.push(slug);
        continue;
      }
      const item = itemMap.get(slug);
      if (item) {
        hydratePendingForMerge(data, item, manifest.config);
        if (!data.condition) {
          conditionRejected.push(slug);
        }
        writeFileSync(pendingPath, JSON.stringify(data, null, 2) + '\n', 'utf8');
      } else {
        process.stdout.write(`[warn] No manifest entry found for ${slug}, skipping hydration\n`);
      }
    }
    if (hydrationFailed.length > 0) {
      slugsToMerge = slugsToMerge.filter((s) => !hydrationFailed.includes(s));
      process.stdout.write(`Skipped ${hydrationFailed.length} exhibit(s) with corrupted pending JSON: ${hydrationFailed.join(', ')}\n`);
    }
    // Reject exhibits with missing condition (critical for downstream analysis)
    if (conditionRejected.length > 0) {
      slugsToMerge = slugsToMerge.filter((s) => !conditionRejected.includes(s));
      process.stdout.write(`Rejected ${conditionRejected.length} exhibit(s) with missing condition: ${conditionRejected.join(', ')}\n`);
    }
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

  // Sterile batches must use cmdRun, not manual paste mode
  if (manifest.config?.sterile) {
    throw new Error(
      `Manual paste mode (next) is not supported for sterile batches.\n` +
      `Sterile batches require isolated workspaces that only cmdRun provides.\n` +
      `Use: node scripts/batch.mjs run --batch ${batchId}`
    );
  }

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
  process.stdout.write(`\nRun: agent --print --force --trust --approve-mcps --model ${next.cliModel || next.modelId} "Read AGENT_PROMPT_PREAMBLE.md and follow it exactly."\n`);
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
  --model <label>       Single model (e.g. "GPT-5.3 Codex")
  --count <n>           Number of exhibits for single model (default: 1)
  --models <list|all>   Comma-separated model labels, or "all"
  --per-model <n>       Exhibits per model for multi-model (default: 1)
  --condition <label>   Experimental condition (A-E for Batch 002, or Control-Sterile / Forced-Iteration for Batch 003)
  --prompt <path>       Path to frozen prompt file (enables sterile mode, Batch 003+)

Options for run:
  --batch <batchId>     Batch to run (required)
  --concurrency <n>     Max simultaneous agents (default: 3)
  --timeout <minutes>   Per-exhibit timeout (default: 10)
                        (sterile batches skip auto-merge and build; use merge separately)

Options for merge:
  --batch <batchId>     Merge all completed items from a batch
                        (sterile batches: only strict-clean exhibits are merged)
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
${MODELS.map((m) => `  ${m.label.padEnd(22)} (${m.modelId})`).join('\n')}

Batch 003 examples (sterile mode):
  node scripts/batch.mjs generate \\
    --models "Claude Opus 4.6,GPT-5.3 Codex,Gemini 3 Pro" \\
    --per-model 60 \\
    --condition Control-Sterile \\
    --prompt prompts/batch003-control-v1.md

  node scripts/batch.mjs generate \\
    --models "Claude Opus 4.6,GPT-5.3 Codex,Gemini 3 Pro" \\
    --per-model 60 \\
    --condition Forced-Iteration \\
    --prompt prompts/batch003-iteration-v1.md

  node scripts/batch.mjs run --batch <id> --concurrency 3 --timeout 15
  node scripts/batch.mjs merge --batch <id>

Legacy examples:
  node scripts/batch.mjs generate --model "GPT-5.3 Codex" --count 10
  node scripts/batch.mjs run --batch gpt53codex-10-20260407-a3f --concurrency 5
  node scripts/batch.mjs merge --slug abc-123
  node scripts/batch.mjs status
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
