#!/usr/bin/env node
import { execSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const SESSION_PATH = resolve('.cursor/exhibit-session.json');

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

function run(command) {
  return execSync(command, { encoding: 'utf8' }).trim();
}

function getGitChanges() {
  const output = run('git status --porcelain --untracked-files=all');
  if (!output) return [];
  return output
    .split(/\r?\n/)
    .map((line) => line.trimEnd())
    .filter(Boolean)
    .map((line) => {
      const raw = line.slice(3);
      if (raw.includes(' -> ')) {
        const parts = raw.split(' -> ');
        return parts[parts.length - 1];
      }
      return raw;
    })
    .map((p) => p.replace(/\\/g, '/'));
}

function isAllowedPath(path, slug) {
  if (path === 'src/lib/exhibits.ts') return true;
  if (path.startsWith(`public/exhibits/${slug}/`)) return true;
  if (path === '.cursor/exhibit-session.json') return true;
  if (path === '.cursor/dispatch-context.json') return true;
  return false;
}

function requireSession() {
  if (!existsSync(SESSION_PATH)) {
    throw new Error(
      'No active exhibit session. Start one with: npm run exhibit:session:start -- --slug <slug>'
    );
  }
  return JSON.parse(readFileSync(SESSION_PATH, 'utf8'));
}

function saveSession(session) {
  writeFileSync(SESSION_PATH, `${JSON.stringify(session, null, 2)}\n`, 'utf8');
}

function ensureGitRepo() {
  run('git rev-parse --is-inside-work-tree');
}

function startSession(slug, force = false) {
  if (!slug) {
    throw new Error('Missing --slug. Example: npm run exhibit:session:start -- --slug prism-garden');
  }
  if (existsSync(SESSION_PATH)) {
    throw new Error('Session already active. Run: npm run exhibit:session:end');
  }
  const baseline = getGitChanges();
  const dirtyDisallowed = baseline.filter((p) => !isAllowedPath(p, slug));
  if (dirtyDisallowed.length > 0 && !force) {
    throw new Error(
      [
        `${dirtyDisallowed.length} dirty file(s) outside allowed scope:`,
        ...dirtyDisallowed.map((v) => `  - ${v}`),
        '',
        'These could mask in-session isolation violations.',
        'Commit or stash them first, or pass --force to proceed anyway.',
      ].join('\n')
    );
  }
  if (dirtyDisallowed.length > 0) {
    process.stderr.write(
      `Warning: ${dirtyDisallowed.length} pre-existing dirty file(s) outside allowed scope (--force used).\n`
    );
  }
  const session = {
    slug,
    startedAt: new Date().toISOString(),
    baseline,
  };
  saveSession(session);
  process.stdout.write(
    `Started exhibit session for "${slug}".\nBaseline tracked files: ${baseline.length}\n`
  );
}

function checkSession() {
  const session = requireSession();
  const current = getGitChanges();
  const baselineSet = new Set(session.baseline);
  const newChanges = current.filter((p) => !baselineSet.has(p));
  const violations = newChanges.filter((p) => !isAllowedPath(p, session.slug));

  if (violations.length > 0) {
    process.stderr.write(
      [
        `Isolation check failed for slug "${session.slug}".`,
        'These changed paths are outside the allowed scope:',
        ...violations.map((v) => `- ${v}`),
        '',
        `Allowed paths:`,
        `- public/exhibits/${session.slug}/**`,
        `- src/lib/exhibits.ts`,
      ].join('\n') + '\n'
    );
    process.exit(1);
  }

  process.stdout.write(
    [
      `Isolation check passed for slug "${session.slug}".`,
      `New in-session changes: ${newChanges.length}`,
    ].join('\n') + '\n'
  );
}

function endSession() {
  checkSession();
  unlinkSync(SESSION_PATH);
  process.stdout.write(`Ended exhibit session and removed ${dirname(SESSION_PATH).replace(/\\/g, '/')}/exhibit-session.json\n`);
}

function main() {
  ensureGitRepo();
  const args = parseArgs(process.argv.slice(2));
  const command = args._[0];

  if (!command) {
    throw new Error(
      'Missing command. Use one of: start, check, end.\nExample: npm run exhibit:session:start -- --slug prism-garden'
    );
  }

  if (command === 'start') {
    startSession(args.slug, !!args.force);
    return;
  }
  if (command === 'check') {
    checkSession();
    return;
  }
  if (command === 'end') {
    endSession();
    return;
  }

  throw new Error(`Unknown command "${command}". Use: start, check, end.`);
}

try {
  main();
} catch (error) {
  process.stderr.write(`${error.message}\n`);
  process.exit(1);
}
