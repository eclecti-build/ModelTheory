#!/usr/bin/env node
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const REGISTRY_PATH = resolve('src/lib/exhibits.ts');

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

function required(args, key) {
  const value = args[key];
  if (!value) {
    throw new Error(`Missing --${key}`);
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
  const slug = required(args, 'slug');
  const title = required(args, 'title');
  const model = required(args, 'model');
  const description = required(args, 'description');
  const date = required(args, 'date');
  const entryPoint = args.entryPoint || `/exhibits/${slug}/index.html`;
  const modelVersion = args.modelVersion;
  const thumbnail = args.thumbnail;
  const published = args.published ? args.published === 'true' : true;
  const tags = args.tags
    ? args.tags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
    : [];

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
