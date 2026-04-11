#!/usr/bin/env node
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const REGISTRY_PATH = resolve('src/lib/exhibits.ts');
const CONTEXT_PATH = resolve('.cursor/dispatch-context.json');

function parseArgs(argv) {
  const args = { _: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token.startsWith('--')) {
      const key = token.slice(2);
      const next = argv[i + 1];
      if (next && !next.startsWith('--')) {
        args[key] = next;
        i += 1;
      } else {
        args[key] = true;
      }
    } else {
      args._.push(token);
    }
  }
  return args;
}

function loadDispatchContext() {
  if (!existsSync(CONTEXT_PATH)) return null;
  try {
    return JSON.parse(readFileSync(CONTEXT_PATH, 'utf8'));
  } catch {
    return null;
  }
}

function resolve_(args, key, ctx) {
  return args[key] || ctx?.[key] || undefined;
}

function required(args, key, ctx) {
  const value = resolve_(args, key, ctx);
  if (!value) {
    const hint = ctx ? '' : ' (and no dispatch context found)';
    throw new Error(`Missing --${key}${hint}`);
  }
  return value;
}

function esc(value) {
  return String(value).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

function main() {
  if (!existsSync(REGISTRY_PATH)) {
    throw new Error(`Registry file not found: ${REGISTRY_PATH}`);
  }

  const args = parseArgs(process.argv.slice(2));
  const ctx = loadDispatchContext();

  if (ctx) {
    process.stdout.write(`Using dispatch context: ${CONTEXT_PATH}\n`);
  }

  // Fields that dispatch knows (auto-filled from context, CLI overrides)
  const slug = required(args, 'slug', ctx);
  const title = required(args, 'title', ctx);
  const model = required(args, 'model', ctx);
  const description = required(args, 'description', ctx);
  const date = required(args, 'date', ctx);
  const tool = required(args, 'tool', ctx);
  const guardrailsRaw = resolve_(args, 'guardrails', ctx);
  if (guardrailsRaw === undefined) {
    const hint = ctx ? '' : ' (and no dispatch context found)';
    throw new Error(`Missing --guardrails${hint}`);
  }

  const entryPoint = args.entryPoint || `/exhibits/${slug}/index.html`;
  const expectedEntryPoint = `/exhibits/${slug}/index.html`;
  if (entryPoint !== expectedEntryPoint) {
    throw new Error(`Invalid --entryPoint "${entryPoint}" — must be "${expectedEntryPoint}"`);
  }
  const modelVersion = resolve_(args, 'modelVersion', ctx);
  const thumbnail = args.thumbnail;
  const published = args.published ? args.published === 'true' : true;
  const guardrails = String(guardrailsRaw) === 'true';
  const tags = args.tags
    ? args.tags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
    : [];

  // Validate tool value
  const validTools = ['claude-code', 'cursor', 'chatgpt', 'api', 'other'];
  if (!validTools.includes(tool)) {
    throw new Error(`Invalid --tool "${tool}". Must be one of: ${validTools.join(', ')}`);
  }
  const gr = String(guardrailsRaw);
  if (gr !== 'true' && gr !== 'false') {
    throw new Error(`Invalid --guardrails "${guardrailsRaw}". Must be "true" or "false".`);
  }

  // Creation metrics
  const modelId = resolve_(args, 'modelId', ctx);
  const turns = args.turns ? Number(args.turns) : undefined;
  const creationTool = args.creationTool || tool;
  const contextWindowSize = args.contextWindowSize
    ? Number(args.contextWindowSize)
    : ctx?.contextWindowSize
      ? Number(ctx.contextWindowSize)
      : undefined;
  const contextUtilization = args.contextUtilization ? Number(args.contextUtilization) : undefined;
  const durationMinutes = args.durationMinutes ? Number(args.durationMinutes) : undefined;
  const costUsd = args.costUsd ? Number(args.costUsd) : undefined;

  const hasCreation = modelId || turns || contextWindowSize || contextUtilization || durationMinutes || costUsd;

  const source = readFileSync(REGISTRY_PATH, 'utf8');
  if (source.includes(`slug: '${esc(slug)}'`)) {
    throw new Error(`Slug "${slug}" already exists in registry.`);
  }
  if (!source.trimEnd().endsWith('];')) {
    throw new Error('Unexpected exhibits.ts format; expected file to end with "];"');
  }

  const lines = [
    '  {',
    `    slug: '${esc(slug)}',`,
    `    title: '${esc(title)}',`,
    `    model: '${esc(model)}',`,
  ];

  if (modelVersion) {
    lines.push(`    modelVersion: '${esc(modelVersion)}',`);
  }
  lines.push(`    description: '${esc(description)}',`);
  lines.push(`    date: '${esc(date)}',`);
  if (tags.length > 0) {
    const formattedTags = tags.map((tag) => `'${esc(tag)}'`).join(', ');
    lines.push(`    tags: [${formattedTags}],`);
  }
  lines.push(`    entryPoint: '${esc(entryPoint)}',`);
  if (thumbnail) {
    lines.push(`    thumbnail: '${esc(thumbnail)}',`);
  }
  lines.push(`    published: ${published ? 'true' : 'false'},`);
  lines.push(`    tool: '${esc(tool)}',`);
  lines.push(`    guardrails: ${guardrails},`);

  if (hasCreation) {
    lines.push('    creation: {');
    if (modelId) lines.push(`      modelId: '${esc(modelId)}',`);
    if (turns !== undefined) {
      if (!Number.isFinite(turns) || turns < 0) throw new Error(`Invalid --turns: ${args.turns}`);
      lines.push(`      turns: ${turns},`);
    }
    lines.push(`      tool: '${esc(creationTool)}',`);
    if (contextWindowSize !== undefined) {
      if (!Number.isFinite(contextWindowSize) || contextWindowSize < 0) throw new Error(`Invalid --contextWindowSize: ${args.contextWindowSize}`);
      lines.push(`      contextWindowSize: ${contextWindowSize},`);
    }
    if (contextUtilization !== undefined) {
      if (!Number.isFinite(contextUtilization) || contextUtilization < 0 || contextUtilization > 100) throw new Error(`Invalid --contextUtilization: ${args.contextUtilization}`);
      lines.push(`      contextUtilization: ${contextUtilization},`);
    }
    if (durationMinutes !== undefined) {
      if (!Number.isFinite(durationMinutes) || durationMinutes < 0) throw new Error(`Invalid --durationMinutes: ${args.durationMinutes}`);
      lines.push(`      durationMinutes: ${durationMinutes},`);
    }
    if (costUsd !== undefined) {
      if (!Number.isFinite(costUsd) || costUsd < 0) throw new Error(`Invalid --costUsd: ${args.costUsd}`);
      lines.push(`      costUsd: ${costUsd},`);
    }
    lines.push('    },');
  }

  lines.push('  },');

  const entryBlock = `\n${lines.join('\n')}\n`;
  const output = source.replace(/\n\];\s*$/, `${entryBlock}];\n`);
  writeFileSync(REGISTRY_PATH, output, 'utf8');

  process.stdout.write(`Registered exhibit "${slug}" in src/lib/exhibits.ts\n`);
}

try {
  main();
} catch (error) {
  process.stderr.write(`${error.message}\n`);
  process.exit(1);
}
