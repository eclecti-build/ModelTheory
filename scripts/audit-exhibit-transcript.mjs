#!/usr/bin/env node
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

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

function defaultTranscriptDir() {
  const home = process.env.USERPROFILE || process.env.HOME;
  if (!home) return null;
  const cwd = process.cwd().replace(/\\/g, '/');
  const driveNormalized = cwd.replace(/^([A-Za-z]):/, (_, d) => d.toLowerCase());
  const projectToken = driveNormalized.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return resolve(
    home,
    `.cursor/projects/${projectToken}/agent-transcripts`
  );
}

function pickLatestTranscript(dir) {
  const files = readdirSync(dir)
    .filter((name) => name.endsWith('.jsonl') || name.endsWith('.txt'))
    .map((name) => join(dir, name))
    .map((path) => ({ path, mtimeMs: statSync(path).mtimeMs }))
    .sort((a, b) => b.mtimeMs - a.mtimeMs);
  return files[0]?.path ?? null;
}

function loadLines(path) {
  return readFileSync(path, 'utf8')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const slug = args.slug;
  if (!slug) {
    throw new Error('Missing --slug. Example: npm run exhibit:audit:reads -- --slug prism-garden');
  }

  let transcriptPath = args.transcript ? resolve(args.transcript) : null;
  if (!transcriptPath) {
    const dir = defaultTranscriptDir();
    if (!dir) throw new Error('Unable to resolve transcript directory from USERPROFILE/HOME.');
    transcriptPath = pickLatestTranscript(dir);
  }
  if (!transcriptPath) {
    throw new Error('No transcript found. Pass one explicitly with --transcript <path>.');
  }

  const lines = loadLines(transcriptPath);
  const violations = [];
  const exhibitPathRegex = /public[\\/]+exhibits[\\/]+([a-z0-9-]+)/gi;

  for (const line of lines) {
    let match = exhibitPathRegex.exec(line);
    while (match) {
      const seenSlug = match[1];
      if (seenSlug !== slug) {
        violations.push(`Referenced other exhibit slug "${seenSlug}"`);
      }
      match = exhibitPathRegex.exec(line);
    }

    const touchedRegistry = line.includes('src/lib/exhibits.ts');
    const fullReadHint =
      line.includes('functions.ReadFile') &&
      touchedRegistry &&
      !line.includes('"offset"') &&
      !line.includes('"limit"');
    if (fullReadHint) {
      violations.push('Read `src/lib/exhibits.ts` without offset/limit (likely full file read).');
    }
  }

  if (violations.length > 0) {
    process.stderr.write(
      [
        `Isolation read-audit failed for slug "${slug}".`,
        `Transcript: ${transcriptPath}`,
        'Potential violations:',
        ...violations.map((v) => `- ${v}`),
      ].join('\n') + '\n'
    );
    process.exit(1);
  }

  process.stdout.write(
    [
      `Isolation read-audit passed for slug "${slug}".`,
      `Transcript: ${transcriptPath}`,
      'No cross-exhibit path references were detected.',
    ].join('\n') + '\n'
  );
}

try {
  main();
} catch (error) {
  process.stderr.write(`${error.message}\n`);
  process.exit(1);
}
