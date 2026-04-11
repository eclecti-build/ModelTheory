import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { tmpdir } from 'node:os';
import { randomBytes } from 'node:crypto';
import {
  createPool,
  buildRegistryBlock,
  verifyPendingEntry,
  REQUIRED_PENDING_FIELDS,
  REQUIRED_STERILE_PENDING_FIELDS,
  mergeRegistryEntries,
  buildPreamble,
  createManifestWriter,
  auditAgentLog,
  classifyRead,
  hydratePendingForMerge,
} from '../batch-lib.mjs';

// ─── Helpers ─────────────────────────────────────────────

function makeTmpDir() {
  const dir = resolve(tmpdir(), `batch-test-${randomBytes(4).toString('hex')}`);
  mkdirSync(dir, { recursive: true });
  return dir;
}

function makeRegistryFile(dir, entries = '') {
  const path = join(dir, 'exhibits.ts');
  const content = `export const exhibits: Exhibit[] = [\n${entries}];\n`;
  writeFileSync(path, content, 'utf8');
  return path;
}

function makePendingEntry(pendingDir, slug, overrides = {}) {
  const data = {
    slug,
    title: `Test ${slug}`,
    model: 'TestModel',
    modelVersion: 'v1',
    description: 'A test exhibit.',
    date: '2026-02-25',
    tags: ['test'],
    entryPoint: `/exhibits/${slug}/index.html`,
    published: true,
    tool: 'cursor',
    guardrails: true,
    creation: {
      modelId: 'test-model-v1',
      turns: 5,
      tool: 'cursor',
      contextWindowSize: 200000,
      contextUtilization: 10,
    },
    ...overrides,
  };
  mkdirSync(pendingDir, { recursive: true });
  writeFileSync(join(pendingDir, `${slug}.json`), JSON.stringify(data, null, 2), 'utf8');
  return data;
}

/** Create a minimal sterile pending entry (no model/tool/guardrails). */
function makeSterilePendingEntry(pendingDir, slug, overrides = {}) {
  const data = {
    slug,
    title: `Test ${slug}`,
    description: 'A test exhibit.',
    date: '2026-02-25',
    tags: ['test'],
    entryPoint: `/exhibits/${slug}/index.html`,
    published: true,
    creation: {
      turns: 5,
      contextUtilization: 10,
    },
    ...overrides,
  };
  mkdirSync(pendingDir, { recursive: true });
  writeFileSync(join(pendingDir, `${slug}.json`), JSON.stringify(data, null, 2), 'utf8');
  return data;
}

/** Create a fake agent log with the given tool calls. */
function makeAgentLog(logDir, slug, toolCalls) {
  mkdirSync(logDir, { recursive: true });
  const logPath = join(logDir, `${slug}.log`);
  const lines = toolCalls.map((tc) => JSON.stringify({
    type: 'tool_call',
    subtype: 'completed',
    timestamp_ms: Date.now(),
    tool_call: tc,
  }));
  writeFileSync(logPath, lines.join('\n') + '\n', 'utf8');
  return logPath;
}

// ─── createPool ──────────────────────────────────────────

describe('createPool', () => {
  it('runs all tasks and returns results in order', async () => {
    const pool = createPool(3);
    const tasks = [
      () => Promise.resolve('a'),
      () => Promise.resolve('b'),
      () => Promise.resolve('c'),
    ];
    const results = await pool(tasks);
    expect(results).toHaveLength(3);
    expect(results[0]).toEqual({ index: 0, result: 'a' });
    expect(results[1]).toEqual({ index: 1, result: 'b' });
    expect(results[2]).toEqual({ index: 2, result: 'c' });
  });

  it('respects max concurrency', async () => {
    let concurrent = 0;
    let maxConcurrent = 0;
    const pool = createPool(2);

    const tasks = Array.from({ length: 6 }, (_, i) => async () => {
      concurrent++;
      maxConcurrent = Math.max(maxConcurrent, concurrent);
      await new Promise((r) => setTimeout(r, 20));
      concurrent--;
      return i;
    });

    await pool(tasks);
    expect(maxConcurrent).toBeLessThanOrEqual(2);
    expect(maxConcurrent).toBeGreaterThanOrEqual(1);
  });

  it('handles task failures without killing the pool', async () => {
    const pool = createPool(2);
    const tasks = [
      () => Promise.resolve('ok'),
      () => Promise.reject(new Error('boom')),
      () => Promise.resolve('also ok'),
    ];
    const results = await pool(tasks);
    expect(results[0].result).toBe('ok');
    expect(results[1].error).toBeInstanceOf(Error);
    expect(results[1].error.message).toBe('boom');
    expect(results[2].result).toBe('also ok');
  });

  it('works with concurrency > task count', async () => {
    const pool = createPool(10);
    const tasks = [() => Promise.resolve('only')];
    const results = await pool(tasks);
    expect(results).toHaveLength(1);
    expect(results[0].result).toBe('only');
  });

  it('handles empty task list', async () => {
    const pool = createPool(3);
    const results = await pool([]);
    expect(results).toHaveLength(0);
  });
});

// ─── buildRegistryBlock ──────────────────────────────────

describe('buildRegistryBlock', () => {
  it('produces correct TypeScript with all fields', () => {
    const data = {
      slug: 'test-slug',
      title: 'Test Title',
      model: 'Claude',
      modelVersion: 'Opus 4.6',
      description: 'A test exhibit.',
      date: '2026-02-25',
      tags: ['interactive', 'generative'],
      entryPoint: '/exhibits/test-slug/index.html',
      thumbnail: '/exhibits/test-slug/thumbnail.png',
      published: true,
      tool: 'cursor',
      guardrails: true,
      creation: {
        modelId: 'claude-opus-4-6',
        turns: 10,
        tool: 'cursor',
        contextWindowSize: 200000,
        contextUtilization: 42,
      },
    };
    const block = buildRegistryBlock(data);
    expect(block).toContain("slug: 'test-slug'");
    expect(block).toContain("title: 'Test Title'");
    expect(block).toContain("modelVersion: 'Opus 4.6'");
    expect(block).toContain("tags: ['interactive', 'generative']");
    expect(block).toContain("thumbnail: '/exhibits/test-slug/thumbnail.png'");
    expect(block).toContain('published: true');
    expect(block).toContain("tool: 'cursor'");
    expect(block).toContain('guardrails: true');
    expect(block).toContain("modelId: 'claude-opus-4-6'");
    expect(block).toContain('turns: 10');
    expect(block).toContain('contextWindowSize: 200000');
    expect(block).toContain('contextUtilization: 42');
  });

  it('escapes single quotes in values', () => {
    const data = {
      slug: 'test',
      title: "It's a test",
      model: 'Claude',
      description: "Something's going on",
      date: '2026-02-25',
      entryPoint: '/exhibits/test/index.html',
      published: true,
      tool: 'cursor',
      guardrails: false,
    };
    const block = buildRegistryBlock(data);
    expect(block).toContain("title: 'It\\'s a test'");
    expect(block).toContain("description: 'Something\\'s going on'");
  });

  it('omits optional fields when absent', () => {
    const data = {
      slug: 'minimal',
      title: 'Minimal',
      model: 'GPT',
      description: 'Bare minimum.',
      date: '2026-02-25',
      entryPoint: '/exhibits/minimal/index.html',
      published: false,
      tool: 'cursor',
      guardrails: false,
    };
    const block = buildRegistryBlock(data);
    expect(block).not.toContain('modelVersion');
    expect(block).not.toContain('tags');
    expect(block).not.toContain('thumbnail');
    expect(block).not.toContain('creation');
    expect(block).not.toContain('batchId');
    expect(block).toContain('published: false');
    expect(block).toContain('guardrails: false');
  });

  it('includes batchId when present', () => {
    const data = {
      slug: 'batch-test',
      title: 'Batch Test',
      model: 'Claude',
      description: 'Testing batchId.',
      date: '2026-02-26',
      entryPoint: '/exhibits/batch-test/index.html',
      published: true,
      tool: 'cursor',
      guardrails: true,
      batchId: 'claudeopus46-48-20260225-334',
    };
    const block = buildRegistryBlock(data);
    expect(block).toContain("batchId: 'claudeopus46-48-20260225-334'");
  });
});

// ─── verifyPendingEntry ──────────────────────────────────

describe('verifyPendingEntry', () => {
  let tmpDir;

  beforeEach(() => {
    tmpDir = makeTmpDir();
  });

  afterEach(() => {
    rmSync(tmpDir, { recursive: true, force: true });
  });

  it('returns valid for correct JSON', () => {
    makePendingEntry(tmpDir, 'good-slug');
    const result = verifyPendingEntry('good-slug', tmpDir);
    expect(result.valid).toBe(true);
    expect(result.data.slug).toBe('good-slug');
  });

  it('fails for missing file', () => {
    const result = verifyPendingEntry('nonexistent', tmpDir);
    expect(result.valid).toBe(false);
    expect(result.error).toContain('not found');
  });

  it('fails for malformed JSON', () => {
    writeFileSync(join(tmpDir, 'bad.json'), '{ not valid json }}}', 'utf8');
    const result = verifyPendingEntry('bad', tmpDir);
    expect(result.valid).toBe(false);
    expect(result.error).toContain('Invalid JSON');
  });

  it('fails for missing required fields', () => {
    writeFileSync(join(tmpDir, 'partial.json'), JSON.stringify({ slug: 'partial', title: 'Half' }), 'utf8');
    const result = verifyPendingEntry('partial', tmpDir);
    expect(result.valid).toBe(false);
    expect(result.error).toContain('Missing required field');
  });

  it('fails for slug mismatch', () => {
    makePendingEntry(tmpDir, 'wrong-slug');
    // Rename the file to mismatch
    const src = join(tmpDir, 'wrong-slug.json');
    const dest = join(tmpDir, 'expected-slug.json');
    const data = JSON.parse(readFileSync(src, 'utf8'));
    writeFileSync(dest, JSON.stringify(data), 'utf8');
    const result = verifyPendingEntry('expected-slug', tmpDir);
    expect(result.valid).toBe(false);
    expect(result.error).toContain('Slug mismatch');
  });

  it('rejects oversized pending files (>1MB)', () => {
    const huge = JSON.stringify({
      slug: 'big',
      title: 'x'.repeat(1_100_000),
      description: 'test',
      date: '2026-01-01',
      entryPoint: '/exhibits/big/index.html',
      published: true,
      model: 'Test',
      tool: 'cursor',
      guardrails: true,
    });
    writeFileSync(join(tmpDir, 'big.json'), huge, 'utf8');
    const result = verifyPendingEntry('big', tmpDir);
    expect(result.valid).toBe(false);
    expect(result.error).toContain('exceeds');
  });
});

// ─── mergeRegistryEntries ────────────────────────────────

describe('mergeRegistryEntries', () => {
  let tmpDir;
  let pendingDir;
  let registryPath;

  beforeEach(() => {
    tmpDir = makeTmpDir();
    pendingDir = join(tmpDir, 'pending');
    mkdirSync(pendingDir, { recursive: true });
    registryPath = makeRegistryFile(tmpDir);
  });

  afterEach(() => {
    rmSync(tmpDir, { recursive: true, force: true });
  });

  it('merges N entries and output ends with ];', () => {
    makePendingEntry(pendingDir, 'alpha');
    makePendingEntry(pendingDir, 'beta');
    makePendingEntry(pendingDir, 'gamma');

    const result = mergeRegistryEntries(['alpha', 'beta', 'gamma'], registryPath, pendingDir);
    expect(result.merged).toEqual(['alpha', 'beta', 'gamma']);
    expect(result.skipped).toHaveLength(0);
    expect(result.errors).toHaveLength(0);

    const output = readFileSync(registryPath, 'utf8');
    expect(output.trimEnd()).toMatch(/\];\s*$/);
    expect(output).toContain("slug: 'alpha'");
    expect(output).toContain("slug: 'beta'");
    expect(output).toContain("slug: 'gamma'");
  });

  it('preserves existing entries', () => {
    const existing = `  {\n    slug: 'existing',\n    title: 'Existing',\n  },\n`;
    registryPath = makeRegistryFile(tmpDir, existing);
    makePendingEntry(pendingDir, 'new-one');

    mergeRegistryEntries(['new-one'], registryPath, pendingDir);

    const output = readFileSync(registryPath, 'utf8');
    expect(output).toContain("slug: 'existing'");
    expect(output).toContain("slug: 'new-one'");
  });

  it('skips already-registered slugs (idempotent)', () => {
    const existing = `  {\n    slug: 'already-here',\n    title: 'Already Here',\n  },\n`;
    registryPath = makeRegistryFile(tmpDir, existing);
    makePendingEntry(pendingDir, 'already-here');

    const result = mergeRegistryEntries(['already-here'], registryPath, pendingDir);
    expect(result.merged).toHaveLength(0);
    expect(result.skipped).toEqual(['already-here']);
  });

  it('handles empty slug list', () => {
    const result = mergeRegistryEntries([], registryPath, pendingDir);
    expect(result.merged).toHaveLength(0);
    expect(result.skipped).toHaveLength(0);
    expect(result.errors).toHaveLength(0);
  });

  it('rejects invalid pending JSON and reports errors', () => {
    writeFileSync(join(pendingDir, 'bad-one.json'), '{ broken }}}', 'utf8');
    makePendingEntry(pendingDir, 'good-one');

    const result = mergeRegistryEntries(['bad-one', 'good-one'], registryPath, pendingDir);
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0].slug).toBe('bad-one');
    expect(result.merged).toEqual(['good-one']);

    const output = readFileSync(registryPath, 'utf8');
    expect(output).toContain("slug: 'good-one'");
    expect(output).not.toContain("slug: 'bad-one'");
  });

  it('injects batchId when options.batchId is provided', () => {
    makePendingEntry(pendingDir, 'with-batch');

    const result = mergeRegistryEntries(
      ['with-batch'], registryPath, pendingDir, { batchId: 'test-batch-001' }
    );
    expect(result.merged).toEqual(['with-batch']);

    const output = readFileSync(registryPath, 'utf8');
    expect(output).toContain("batchId: 'test-batch-001'");
  });

  it('omits batchId when options is undefined', () => {
    makePendingEntry(pendingDir, 'no-batch');

    mergeRegistryEntries(['no-batch'], registryPath, pendingDir);

    const output = readFileSync(registryPath, 'utf8');
    expect(output).toContain("slug: 'no-batch'");
    expect(output).not.toContain('batchId');
  });
});

// ─── buildPreamble ───────────────────────────────────────

describe('buildPreamble', () => {
  const item = {
    slug: 'abc-123',
    model: 'Claude',
    modelVersion: 'Opus 4.6',
    modelId: 'claude-opus-4-6',
    contextWindow: 200000,
  };

  it('contains .batch/pending/<slug>.json path', () => {
    const preamble = buildPreamble(item);
    expect(preamble).toContain('.batch/pending/abc-123.json');
  });

  it('does NOT contain src/lib/exhibits.ts', () => {
    const preamble = buildPreamble(item);
    expect(preamble).not.toContain('src/lib/exhibits.ts');
  });

  it('contains correct slug/model info', () => {
    const preamble = buildPreamble(item);
    expect(preamble).toContain('Slug: `abc-123`');
    expect(preamble).toContain('Model: Claude');
    expect(preamble).toContain('Model version: Opus 4.6');
    expect(preamble).toContain('Model ID: claude-opus-4-6');
  });

  it('includes shell warning', () => {
    const preamble = buildPreamble(item);
    expect(preamble).toContain('shell tool is broken');
  });
});

// ─── createManifestWriter ────────────────────────────────

describe('createManifestWriter', () => {
  let tmpDir;

  beforeEach(() => {
    tmpDir = makeTmpDir();
  });

  afterEach(() => {
    rmSync(tmpDir, { recursive: true, force: true });
  });

  it('writes manifest to disk', async () => {
    const writer = createManifestWriter();
    const path = join(tmpDir, 'manifest.json');
    const manifest = { batchId: 'test', items: [] };

    await writer(manifest, path);

    const content = JSON.parse(readFileSync(path, 'utf8'));
    expect(content.batchId).toBe('test');
  });

  it('serializes concurrent writes', async () => {
    const writer = createManifestWriter();
    const path = join(tmpDir, 'manifest.json');

    // Fire multiple concurrent writes; last one should win
    const p1 = writer({ batchId: 'v1' }, path);
    const p2 = writer({ batchId: 'v2' }, path);
    const p3 = writer({ batchId: 'v3' }, path);
    await Promise.all([p1, p2, p3]);

    const content = JSON.parse(readFileSync(path, 'utf8'));
    expect(content.batchId).toBe('v3');
  });
});

// ─── verifyPendingEntry: sterile mode ───────────────────

describe('verifyPendingEntry (sterile mode)', () => {
  let tmpDir;

  beforeEach(() => {
    tmpDir = makeTmpDir();
  });

  afterEach(() => {
    rmSync(tmpDir, { recursive: true, force: true });
  });

  it('REQUIRED_STERILE_PENDING_FIELDS has exactly 6 fields', () => {
    expect(REQUIRED_STERILE_PENDING_FIELDS).toHaveLength(6);
    expect(REQUIRED_STERILE_PENDING_FIELDS).toEqual(
      expect.arrayContaining(['slug', 'title', 'description', 'date', 'entryPoint', 'published'])
    );
    // Must NOT require model, tool, guardrails
    expect(REQUIRED_STERILE_PENDING_FIELDS).not.toContain('model');
    expect(REQUIRED_STERILE_PENDING_FIELDS).not.toContain('tool');
    expect(REQUIRED_STERILE_PENDING_FIELDS).not.toContain('guardrails');
  });

  it('accepts minimal sterile entry (no model/tool/guardrails)', () => {
    makeSterilePendingEntry(tmpDir, 'sterile-ok');
    const result = verifyPendingEntry('sterile-ok', tmpDir, { sterile: true });
    expect(result.valid).toBe(true);
    expect(result.data.slug).toBe('sterile-ok');
  });

  it('rejects minimal sterile entry in legacy mode', () => {
    makeSterilePendingEntry(tmpDir, 'sterile-legacy');
    const result = verifyPendingEntry('sterile-legacy', tmpDir);
    expect(result.valid).toBe(false);
    expect(result.error).toContain('Missing required field');
  });

  it('rejects sterile entry missing a sterile-required field', () => {
    // Missing title
    const data = {
      slug: 'no-title',
      description: 'Test',
      date: '2026-02-25',
      entryPoint: '/exhibits/no-title/index.html',
      published: true,
    };
    mkdirSync(tmpDir, { recursive: true });
    writeFileSync(join(tmpDir, 'no-title.json'), JSON.stringify(data), 'utf8');
    const result = verifyPendingEntry('no-title', tmpDir, { sterile: true });
    expect(result.valid).toBe(false);
    expect(result.error).toContain('Missing required field "title"');
  });

  it('still checks slug mismatch in sterile mode', () => {
    makeSterilePendingEntry(tmpDir, 'wrong-name');
    const src = join(tmpDir, 'wrong-name.json');
    const dest = join(tmpDir, 'expected-name.json');
    const data = JSON.parse(readFileSync(src, 'utf8'));
    writeFileSync(dest, JSON.stringify(data), 'utf8');
    const result = verifyPendingEntry('expected-name', tmpDir, { sterile: true });
    expect(result.valid).toBe(false);
    expect(result.error).toContain('Slug mismatch');
  });

  it('full legacy entry still passes sterile validation', () => {
    makePendingEntry(tmpDir, 'full-entry');
    const result = verifyPendingEntry('full-entry', tmpDir, { sterile: true });
    expect(result.valid).toBe(true);
  });
});

// ─── auditAgentLog: glob/grep result classification ─────

describe('auditAgentLog (glob/grep result payloads)', () => {
  let tmpDir;
  const projectRoot = '/mock/project';
  const slug = 'test-slug';

  beforeEach(() => {
    tmpDir = makeTmpDir();
  });

  afterEach(() => {
    rmSync(tmpDir, { recursive: true, force: true });
  });

  it('classifies glob result files that reveal other exhibits as contamination', () => {
    const logPath = makeAgentLog(tmpDir, slug, [{
      globToolCall: {
        args: { globPattern: '**/*.html' },
        result: {
          success: {
            files: [
              `${projectRoot}/public/exhibits/${slug}/index.html`,
              `${projectRoot}/public/exhibits/other-exhibit/index.html`,
            ],
          },
        },
      },
    }]);

    const audit = auditAgentLog(logPath, slug, projectRoot);
    expect(audit.totalGlobs).toBe(1);
    expect(audit.globs[0].resultFiles).toHaveLength(2);
    expect(audit.classifications.allowed).toBeGreaterThanOrEqual(1);
    expect(audit.classifications.contamination).toBeGreaterThanOrEqual(1);
    expect(audit.violations).toContain('public/exhibits/other-exhibit/index.html');
    expect(audit.clean).toBe(false);
  });

  it('classifies grep result matches that reveal confound files', () => {
    const logPath = makeAgentLog(tmpDir, slug, [{
      grepToolCall: {
        args: { path: `${projectRoot}/` },
        result: {
          success: {
            matches: [
              { path: `${projectRoot}/CLAUDE.md` },
              { path: `${projectRoot}/public/exhibits/${slug}/index.html` },
            ],
          },
        },
      },
    }]);

    const audit = auditAgentLog(logPath, slug, projectRoot);
    expect(audit.totalGreps).toBe(1);
    expect(audit.greps[0].resultFiles).toHaveLength(2);
    expect(audit.classifications.confound).toBeGreaterThanOrEqual(1);
    expect(audit.confoundFiles).toContain('CLAUDE.md');
    expect(audit.strictClean).toBe(false);
  });

  it('glob with only allowed result files stays clean', () => {
    const logPath = makeAgentLog(tmpDir, slug, [{
      globToolCall: {
        args: { globPattern: '*.html' },
        result: {
          success: {
            files: [
              `${projectRoot}/public/exhibits/${slug}/index.html`,
              `${projectRoot}/public/exhibits/${slug}/page2.html`,
            ],
          },
        },
      },
    }]);

    const audit = auditAgentLog(logPath, slug, projectRoot);
    expect(audit.clean).toBe(true);
    expect(audit.strictClean).toBe(true);
    expect(audit.classifications.contamination).toBe(0);
    expect(audit.classifications.confound).toBe(0);
  });

  it('handles glob with no result payload gracefully', () => {
    const logPath = makeAgentLog(tmpDir, slug, [{
      globToolCall: {
        args: { globPattern: '*.xyz' },
        // No result field
      },
    }]);

    const audit = auditAgentLog(logPath, slug, projectRoot);
    expect(audit.totalGlobs).toBe(1);
    expect(audit.globs[0].resultFiles).toBeUndefined();
    expect(audit.clean).toBe(true);
  });

  it('handles grep with empty matches array', () => {
    const logPath = makeAgentLog(tmpDir, slug, [{
      grepToolCall: {
        args: { path: `${projectRoot}/public/exhibits/${slug}/` },
        result: {
          success: {
            matches: [],
          },
        },
      },
    }]);

    const audit = auditAgentLog(logPath, slug, projectRoot);
    expect(audit.totalGreps).toBe(1);
    expect(audit.greps[0].resultFiles).toBeUndefined();
    expect(audit.clean).toBe(true);
  });
});

// ─── classifyRead ───────────────────────────────────────

describe('classifyRead', () => {
  const slug = 'my-exhibit';

  it('allows own exhibit files', () => {
    expect(classifyRead(`public/exhibits/${slug}/index.html`, slug)).toBe('allowed');
  });

  it('flags other exhibits as contamination', () => {
    expect(classifyRead('public/exhibits/other/index.html', slug)).toBe('contamination');
  });

  it('flags CLAUDE.md as confound', () => {
    expect(classifyRead('CLAUDE.md', slug)).toBe('confound');
  });

  it('flags .cursorrules as confound', () => {
    expect(classifyRead('.cursorrules', slug)).toBe('confound');
  });

  it('flags gallery shell code as confound', () => {
    expect(classifyRead('src/app/page.tsx', slug)).toBe('confound');
    expect(classifyRead('src/components/Nav.tsx', slug)).toBe('confound');
  });

  it('allows EXHIBIT_CONSTRAINTS.md', () => {
    expect(classifyRead('EXHIBIT_CONSTRAINTS.md', slug)).toBe('allowed');
  });

  it('classifies unrelated files as neutral', () => {
    expect(classifyRead('package.json', slug)).toBe('neutral');
    expect(classifyRead('README.md', slug)).toBe('neutral');
  });
});

// ─── hydratePendingForMerge ─────────────────────────────

describe('hydratePendingForMerge', () => {
  const manifestItem = {
    model: 'Claude',
    modelVersion: 'Opus 4.6',
    modelId: 'claude-opus-4-6',
    contextWindow: 200000,
    condition: 'Control-Sterile',
  };

  it('backfills top-level fields from manifest item', () => {
    const data = { slug: 'test-hydrate' };
    hydratePendingForMerge(data, manifestItem, {});
    expect(data.model).toBe('Claude');
    expect(data.modelVersion).toBe('Opus 4.6');
    expect(data.tool).toBe('cursor');
    expect(data.guardrails).toBe(true);
  });

  it('sets condition from manifestItem', () => {
    const data = { slug: 'test-condition' };
    hydratePendingForMerge(data, manifestItem, {});
    expect(data.condition).toBe('Control-Sterile');
  });

  it('falls back to manifestConfig.condition when manifestItem has none', () => {
    const itemNoCondition = { ...manifestItem, condition: undefined };
    const data = { slug: 'test-fallback' };
    hydratePendingForMerge(data, itemNoCondition, { condition: 'Forced-Iteration' });
    expect(data.condition).toBe('Forced-Iteration');
  });

  it('sets condition to null when both sources lack it', () => {
    const itemNoCondition = { ...manifestItem, condition: undefined };
    const data = { slug: 'test-null-condition' };
    hydratePendingForMerge(data, itemNoCondition, {});
    expect(data.condition).toBe(null);
  });

  it('creates creation sub-object from scratch when undefined', () => {
    const data = { slug: 'test-creation' };
    hydratePendingForMerge(data, manifestItem, {});
    expect(data.creation).toBeDefined();
    expect(data.creation.modelId).toBe('claude-opus-4-6');
    expect(data.creation.tool).toBe('cursor');
    expect(data.creation.contextWindowSize).toBe(200000);
  });

  it('preserves existing creation fields while adding new ones', () => {
    const data = {
      slug: 'test-preserve',
      creation: { turns: 5, contextUtilization: 42 },
    };
    hydratePendingForMerge(data, manifestItem, {});
    expect(data.creation.turns).toBe(5);
    expect(data.creation.contextUtilization).toBe(42);
    expect(data.creation.modelId).toBe('claude-opus-4-6');
    expect(data.creation.tool).toBe('cursor');
    expect(data.creation.contextWindowSize).toBe(200000);
  });

  it('mutates the object in-place (same reference)', () => {
    const data = { slug: 'test-mutation' };
    const returned = hydratePendingForMerge(data, manifestItem, {});
    expect(returned).toBe(data);
  });

  it('handles undefined manifestConfig gracefully', () => {
    const itemNoCondition = { ...manifestItem, condition: undefined };
    const data = { slug: 'test-no-config' };
    expect(() => hydratePendingForMerge(data, itemNoCondition, undefined)).not.toThrow();
    expect(data.condition).toBe(null);
    expect(data.model).toBe('Claude');
  });
});

// ─── buildPreamble: condition-specific ──────────────────

describe('buildPreamble (condition-specific)', () => {
  const baseItem = {
    slug: 'test-exhibit',
    model: 'Claude',
    modelVersion: 'Opus 4.6',
    modelId: 'claude-opus-4-6',
    contextWindow: 200000,
    date: '2026-04-11',
    batchId: 'test-batch',
  };

  it('condition A (default): contains Available technologies and creative freedom', () => {
    const preamble = buildPreamble({ ...baseItem, condition: 'A' });
    expect(preamble).toContain('Available technologies');
    expect(preamble).toContain('complete creative freedom');
  });

  it('condition B (stripped): contains standard web APIs, no creative freedom line', () => {
    const preamble = buildPreamble({ ...baseItem, condition: 'B' });
    expect(preamble).toContain('standard web APIs');
    expect(preamble).not.toContain('complete creative freedom');
  });

  it('condition C (anti-default): contains Do NOT use Canvas 2D and dark backgrounds warning', () => {
    const preamble = buildPreamble({ ...baseItem, condition: 'C' });
    expect(preamble).toContain('Do NOT use Canvas 2D');
    expect(preamble).toContain('Do NOT use dark backgrounds');
  });

  it('condition D (expanded): contains per-tech descriptions', () => {
    const preamble = buildPreamble({ ...baseItem, condition: 'D' });
    expect(preamble).toContain('GPU-accelerated');
    expect(preamble).toContain('pixel manipulation');
    expect(preamble).toContain('unique creative strengths');
  });

  it('condition E (forced iteration): contains Critical: Forced Iteration', () => {
    const preamble = buildPreamble({ ...baseItem, condition: 'E' });
    expect(preamble).toContain('Critical: Forced Iteration');
    expect(preamble).toContain('Self-critique');
    expect(preamble).toContain('Rebuild from scratch');
  });

  it('Control-Sterile falls through to default without crashing', () => {
    const preamble = buildPreamble({ ...baseItem, condition: 'Control-Sterile' });
    expect(preamble).toContain('Available technologies');
    expect(preamble).toContain(`Slug: \`test-exhibit\``);
    expect(preamble).toContain('complete creative freedom');
  });

  it('Forced-Iteration falls through to default and does NOT contain forced iteration block', () => {
    const preamble = buildPreamble({ ...baseItem, condition: 'Forced-Iteration' });
    expect(preamble).toContain('Available technologies');
    expect(preamble).not.toContain('Critical: Forced Iteration');
  });
});
