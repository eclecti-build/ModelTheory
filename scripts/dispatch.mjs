#!/usr/bin/env node
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { randomBytes } from 'node:crypto';

const REGISTRY_PATH = resolve('src/lib/exhibits.ts');
const PREAMBLE_PATH = resolve('AGENT_PROMPT_PREAMBLE.md');
const CONTEXT_PATH = resolve('.cursor/dispatch-context.json');

// ─── Model Rolodex ─────────────────────────────────────
// Edit this array to add/remove models available in Cursor.

const MODELS = [
  { label: 'Claude Sonnet 4.6',  model: 'Claude',   modelVersion: 'Sonnet 4.6',  modelId: 'claude-sonnet-4-6',  contextWindow: 200000 },
  { label: 'Claude Haiku 4.5',   model: 'Claude',   modelVersion: 'Haiku 4.5',   modelId: 'claude-haiku-4-5',   contextWindow: 200000 },
  { label: 'Claude Opus 4.6',    model: 'Claude',   modelVersion: 'Opus 4.6',    modelId: 'claude-opus-4-6',    contextWindow: 200000 },
  //{ label: 'GPT-4o',             model: 'GPT',      modelVersion: '4o',           modelId: 'gpt-4o',            contextWindow: 128000 },
  { label: 'GPT-4.1',            model: 'GPT',      modelVersion: '4.1',          modelId: 'gpt-4.1',           contextWindow: 1000000 },
  { label: 'GPT-5.3 Codex',      model: 'GPT',      modelVersion: '5.3 Codex',    modelId: 'codex-5.3',         contextWindow: 1000000 },
  { label: 'GPT-5.2',            model: 'GPT',      modelVersion: '5.2',          modelId: 'gpt-5.2',           contextWindow: 1000000 },
  
  { label: 'Gemini 3 Pro',     model: 'Gemini',   modelVersion: '3 Pro',          modelId: 'gemini-3-pro',    contextWindow: 1000000 },
  { label: 'Gemini 3 Flash',     model: 'Gemini',   modelVersion: '3 Flash',          modelId: 'gemini-3-flash-high',    contextWindow: 200000 },

  //{ label: 'DeepSeek V3',        model: 'DeepSeek', modelVersion: 'V3',           modelId: 'deepseek-v3',       contextWindow: 128000 },
  { label: 'Kimi K2.5',          model: 'Kimi',     modelVersion: 'K2.5',         modelId: 'kimi-k2.5',         contextWindow: 131072 },
  { label: 'Cursor Composer',    model: 'Cursor',   modelVersion: 'Composer',     modelId: 'cursor-composer',   contextWindow: 200000 },
];

// ─── Arg parsing ───────────────────────────────────────

function parseArgs(argv) {
  const args = {};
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

function generateUniqueSlug(existing) {
  for (let attempt = 0; attempt < 100; attempt++) {
    const slug = randomSlug();
    if (!existing.has(slug)) return slug;
  }
  throw new Error('Failed to generate a unique slug after 100 attempts');
}

// ─── Dispatch context file ────────────────────────────

function writeDispatchContext(slug, entry) {
  const today = new Date().toISOString().slice(0, 10);
  const ctx = {
    slug,
    model: entry.model,
    modelVersion: entry.modelVersion,
    modelId: entry.modelId,
    date: today,
    contextWindowSize: entry.contextWindow,
    tool: 'cursor',
    guardrails: true,
  };
  mkdirSync(dirname(CONTEXT_PATH), { recursive: true });
  writeFileSync(CONTEXT_PATH, `${JSON.stringify(ctx, null, 2)}\n`, 'utf8');
}

// ─── Preamble template ────────────────────────────────

function buildPreamble(slug, entry) {
  const today = new Date().toISOString().slice(0, 10);
  const ctxK = Math.round(entry.contextWindow / 1000);
  return `You are creating one new exhibit in this repo.

Required first step:
1) Read \`AGENTS.md\` and follow it exactly.

Assigned slug: \`${slug}\`
Model: ${entry.model}
Model version: ${entry.modelVersion}
Model ID: ${entry.modelId}
Tool: cursor
Guardrails: true
Date: ${today}
Context window: ${entry.contextWindow.toLocaleString()} tokens (~${ctxK}k)

Rules:
- Do not read/search any other exhibit directories.
- Only modify:
  - \`public/exhibits/${slug}/**\`
  - \`src/lib/exhibits.ts\` (or use the register command/tool)
- If any guardrail fails, stop and report.

## Workflow

### If you have \`exhibit_*\` MCP tools (primary path):

1) \`exhibit_start_session\` (no args needed, slug comes from dispatch context)
2) Build exhibit at \`public/exhibits/${slug}/\`
3) \`exhibit_register\` with: title, description, tags, turns, contextUtilization
4) \`exhibit_check_session\`
5) \`exhibit_audit_reads\`
6) \`npm run build\`
7) \`exhibit_end_session\`

### Otherwise (CLI fallback):

1) \`npm run exhibit:session:start -- --slug ${slug}\`
2) Build exhibit at \`public/exhibits/${slug}/\`
3) Register: \`npm run exhibit:register -- --title "..." --description "..." --tags "..." --turns <n> --contextUtilization <n>\`
   Slug, model, modelId, date, tool, guardrails are auto-filled from \`.cursor/dispatch-context.json\`.
4) \`npm run exhibit:session:check\`
5) \`npm run exhibit:audit:reads -- --slug ${slug}\`
6) \`npm run build\`
7) \`npm run exhibit:session:end\`

## Context utilization

Estimate \`contextUtilization\`: what percentage (0-100) of your ${entry.contextWindow.toLocaleString()}-token context window you have used by the time you register. This is your self-reported estimate. For example, if you've used roughly half your context, pass 50.

Output format:
- What you built
- Validation results for each command
- Any residual risks
`;
}

// ─── Main ──────────────────────────────────────────────

function main() {
  const args = parseArgs(process.argv.slice(2));
  const dryRun = args['dry-run'] === true;

  // Pick model
  let entry;
  if (args.model) {
    entry = MODELS.find((m) => m.label === args.model);
    if (!entry) {
      const available = MODELS.map((m) => m.label).join(', ');
      throw new Error(`Unknown model "${args.model}". Available: ${available}`);
    }
  } else {
    const bytes = randomBytes(4);
    const index = bytes.readUInt32BE(0) % MODELS.length;
    entry = MODELS[index];
  }

  // Pick slug
  let slug;
  if (args.slug) {
    if (!/^[a-z0-9]{3}-[a-z0-9]{3}$/.test(args.slug)) {
      throw new Error(`Invalid slug format "${args.slug}". Expected xxx-xxx (3 alphanumeric, hyphen, 3 alphanumeric).`);
    }
    const existing = getExistingSlugs();
    if (existing.has(args.slug)) {
      throw new Error(`Slug "${args.slug}" already exists in the registry.`);
    }
    slug = args.slug;
  } else {
    const existing = getExistingSlugs();
    slug = generateUniqueSlug(existing);
  }

  // Build preamble
  const preamble = buildPreamble(slug, entry);

  if (dryRun) {
    process.stdout.write(`--- DRY RUN (no file written) ---\n\n`);
    process.stdout.write(preamble);
    process.stdout.write(`\n--- end ---\n\n`);
  } else {
    writeFileSync(PREAMBLE_PATH, preamble, 'utf8');
    writeDispatchContext(slug, entry);
  }

  process.stdout.write(`\nDispatch ready:\n`);
  process.stdout.write(`  Slug:    ${slug}\n`);
  process.stdout.write(`  Model:   ${entry.label} (select this in Cursor)\n`);
  process.stdout.write(`  Context: ${entry.contextWindow.toLocaleString()} tokens\n`);
  if (!dryRun) {
    process.stdout.write(`  File:    USER_PROMPT_PREAMBLE.md\n`);
    process.stdout.write(`  Context: .cursor/dispatch-context.json\n`);
  }
  process.stdout.write(`\nPaste the preamble contents into Cursor and select "${entry.label}" as the model.\n`);
}

try {
  main();
} catch (error) {
  process.stderr.write(`Error: ${error.message}\n`);
  process.exit(1);
}
