#!/usr/bin/env node

/**
 * archive-logs.mjs
 *
 * Bundles the agent execution logs and related batch artifacts into a versioned
 * tarball for long-term archival (e.g., Zenodo).
 *
 * What gets included:
 *   .batch/logs/          - raw NDJSON agent logs (~239 MB, one file per exhibit)
 *   .batch/*.json         - batch manifests (slug, model, condition, preambleHash,
 *                           logFile, audit results)
 *   .batch/preambles/     - saved agent preamble files (SHA-256 hashed per item)
 *   .batch/audit/         - Batch 001 legacy per-exhibit audit JSON files
 *
 * Output:
 *   <outDir>/model-theory-logs-v<version>.tar.gz
 *   <outDir>/SHA256SUMS                           - sha256 of tarball + per-file manifest
 *
 * Usage:
 *   node scripts/archive-logs.mjs
 *   node scripts/archive-logs.mjs --out /path/to/output
 *   node scripts/archive-logs.mjs --dry-run
 *   node scripts/archive-logs.mjs --dry-run --out /path/to/output
 *   node scripts/archive-logs.mjs --version 1.2.0   (override; default: package.json version)
 *
 * Requirements:
 *   - Run on the machine where .batch/logs/ exists.
 *   - Requires `tar` and `shasum` (or `sha256sum`) to be on PATH, OR falls back
 *     to a pure-Node streaming tar implementation for the tarball and the
 *     built-in crypto module for checksums.
 *   - No npm dependencies beyond Node built-ins.
 *
 * Exit codes:
 *   0  success (or --dry-run completed)
 *   1  fatal error (missing logs dir, write failure, etc.)
 */

import {
  existsSync,
  mkdirSync,
  readdirSync,
  statSync,
  createReadStream,
  createWriteStream,
  readFileSync,
  writeFileSync,
  unlinkSync,
} from 'node:fs';
import { join, resolve, relative, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { createGzip } from 'node:zlib';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT = resolve(__dirname, '..');

// ─── Argument parsing ────────────────────────────────────

function parseArgs(argv) {
  const args = { dryRun: false, out: null, version: null };
  for (let i = 0; i < argv.length; i++) {
    const t = argv[i];
    if (t === '--dry-run') args.dryRun = true;
    else if (t === '--out' && argv[i + 1]) { args.out = argv[++i]; }
    else if (t === '--version' && argv[i + 1]) { args.version = argv[++i]; }
  }
  return args;
}

// ─── Helpers ─────────────────────────────────────────────

function fatal(msg) {
  process.stderr.write(`ERROR: ${msg}\n`);
  process.exit(1);
}

function getVersion(override) {
  if (override) return override;
  try {
    const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf-8'));
    return pkg.version ?? '0.0.0';
  } catch {
    return '0.0.0';
  }
}

/** Walk a directory recursively, yielding absolute file paths. */
function* walk(dir) {
  if (!existsSync(dir)) return;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(full);
    else if (entry.isFile()) yield full;
  }
}

/** Collect the files that go into the archive. */
function collectFiles(batchDir) {
  const files = [];

  // .batch/logs/ — all subdirectories recursively
  const logsDir = join(batchDir, 'logs');
  for (const f of walk(logsDir)) files.push(f);

  // .batch/*.json — top-level manifest files
  for (const entry of readdirSync(batchDir, { withFileTypes: true })) {
    if (entry.isFile() && entry.name.endsWith('.json')) {
      files.push(join(batchDir, entry.name));
    }
  }

  // .batch/preambles/ — saved preamble markdown files
  const preamblesDir = join(batchDir, 'preambles');
  for (const f of walk(preamblesDir)) files.push(f);

  // .batch/audit/ — Batch 001 legacy audit JSON files
  const auditDir = join(batchDir, 'audit');
  for (const f of walk(auditDir)) files.push(f);

  return files;
}

/** Compute sha256 of a file, returned as hex string. */
function sha256File(filePath) {
  const hash = createHash('sha256');
  hash.update(readFileSync(filePath));
  return hash.digest('hex');
}

/** Try to run `shasum -a 256 <file>` or `sha256sum <file>`, fall back to Node. */
function sha256Tarball(tarbPath) {
  for (const cmd of ['shasum', 'sha256sum']) {
    const args = cmd === 'shasum' ? ['-a', '256', tarbPath] : [tarbPath];
    const r = spawnSync(cmd, args, { encoding: 'utf-8' });
    if (r.status === 0 && r.stdout) {
      return r.stdout.trim().split(/\s+/)[0];
    }
  }
  // Pure Node fallback
  return sha256File(tarbPath);
}

/** Format bytes as human-readable string. */
function humanBytes(bytes) {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1)} GB`;
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${bytes} B`;
}

// ─── Tarball creation ────────────────────────────────────

/**
 * Try to use the system `tar` binary (fastest, always correct).
 * Returns true on success.
 */
function tarWithSystem(files, rootDir, outPath) {
  // Write a file list so we don't exceed ARG_MAX
  const listFile = `${outPath}.filelist`;
  const relPaths = files.map((f) => relative(rootDir, f));
  writeFileSync(listFile, relPaths.join('\n'));

  const result = spawnSync(
    'tar',
    ['-czf', outPath, '-C', rootDir, '--files-from', listFile],
    { stdio: 'inherit', maxBuffer: 100 * 1024 * 1024 }
  );

  try { unlinkSync(listFile); } catch { /* ignore */ }

  return result.status === 0;
}

/**
 * Pure-Node tar.gz fallback, used only when the system `tar` binary is absent.
 * Implements a minimal POSIX ustar writer with no third-party dependencies.
 */
async function tarWithNode(files, rootDir, outPath) {
  await writeUstarGz(files, rootDir, outPath);
}

/**
 * Minimal streaming ustar tar.gz writer.
 * Handles regular files only (no symlinks, no special devices).
 */
async function writeUstarGz(files, rootDir, outPath) {
  const gzip = createGzip({ level: 6 });
  const out = createWriteStream(outPath);

  // We pipe manually: gzip -> out
  gzip.pipe(out);

  const BLOCK = 512;

  function makeHeader(relPath, size, mtime) {
    const h = Buffer.alloc(BLOCK, 0);
    // name (100)
    h.write(relPath.slice(0, 100), 0, 'ascii');
    // mode (8)
    h.write('0000644\0', 100, 'ascii');
    // uid/gid (8 each)
    h.write('0000000\0', 108, 'ascii');
    h.write('0000000\0', 116, 'ascii');
    // size (12) — octal
    h.write(size.toString(8).padStart(11, '0') + '\0', 124, 'ascii');
    // mtime (12)
    h.write(Math.floor(mtime / 1000).toString(8).padStart(11, '0') + '\0', 136, 'ascii');
    // typeflag: regular file
    h[156] = 0x30; // '0'
    // magic
    h.write('ustar  \0', 257, 'ascii');

    // checksum
    let sum = 0;
    for (let i = 0; i < BLOCK; i++) sum += (i >= 148 && i < 156) ? 32 : h[i];
    h.write(sum.toString(8).padStart(6, '0') + '\0 ', 148, 'ascii');
    return h;
  }

  async function writeChunk(chunk) {
    return new Promise((res, rej) => {
      const ok = gzip.write(chunk);
      if (ok) res();
      else gzip.once('drain', res);
      gzip.once('error', rej);
    });
  }

  for (const filePath of files) {
    const relPath = relative(rootDir, filePath);
    const st = statSync(filePath);
    const size = st.size;

    await writeChunk(makeHeader(relPath, size, st.mtimeMs));

    // Write file data in 512-byte blocks
    await new Promise((res, rej) => {
      const rs = createReadStream(filePath);
      rs.on('data', (chunk) => {
        const ok = gzip.write(chunk);
        if (!ok) rs.pause();
        gzip.once('drain', () => rs.resume());
      });
      const onGzipError = (e) => {
        gzip.removeListener('error', onGzipError);
        rej(e);
      };
      gzip.once('error', onGzipError);
      rs.on('end', async () => {
        // Pad to 512-byte boundary
        const rem = BLOCK - (size % BLOCK);
        if (rem < BLOCK) await writeChunk(Buffer.alloc(rem, 0));
        gzip.removeListener('error', onGzipError);
        res();
      });
      rs.on('error', (e) => {
        gzip.removeListener('error', onGzipError);
        rej(e);
      });
    });
  }

  // Two 512-byte zero blocks mark end of archive
  await writeChunk(Buffer.alloc(BLOCK * 2, 0));

  await new Promise((res, rej) => {
    gzip.end();
    out.on('finish', res);
    out.on('error', rej);
    gzip.on('error', rej);
  });
}

// ─── Main ────────────────────────────────────────────────

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const version = getVersion(args.version);
  const batchDir = resolve(ROOT, '.batch');
  const logsDir = join(batchDir, 'logs');
  const outDir = args.out ? resolve(args.out) : resolve(ROOT, 'dist', 'archive');
  const tarbName = `model-theory-logs-v${version}.tar.gz`;
  const tarbPath = join(outDir, tarbName);
  const tarbSumName = `${tarbName}.sha256`;
  const tarbSumPath = join(outDir, tarbSumName);
  const sumsPath = join(outDir, 'SHA256SUMS');

  console.log('Model Theory Log Archiver');
  console.log('─'.repeat(40));
  console.log(`Version : ${version}`);
  console.log(`Root    : ${ROOT}`);
  console.log(`Out dir : ${outDir}`);
  if (args.dryRun) console.log('Mode    : DRY RUN (no files written)');
  console.log('');

  // Guard: .batch/logs/ must exist
  if (!existsSync(logsDir)) {
    fatal(
      `.batch/logs/ not found at ${logsDir}\n` +
      'Run this script on the machine where agent logs are stored.'
    );
  }

  // Collect files
  console.log('Collecting files...');
  const files = collectFiles(batchDir);

  if (files.length === 0) {
    fatal('No files found to archive. Check that .batch/logs/ is non-empty.');
  }

  // .batch/logs/ can exist but be empty (wrong machine or partial checkout).
  // collectFiles() would still return manifests, so check the logs tree
  // specifically and refuse to publish an archive with no actual logs.
  if ([...walk(logsDir)].length === 0) {
    fatal(
      `.batch/logs/ exists but contains no log files at ${logsDir}\n` +
      'Run this on the machine where the agent logs are stored.'
    );
  }

  let totalBytes = 0;
  for (const f of files) {
    try { totalBytes += statSync(f).size; } catch { /* skip */ }
  }

  console.log(`  Files found : ${files.length}`);
  console.log(`  Total size  : ${humanBytes(totalBytes)}`);
  console.log('');

  if (args.dryRun) {
    console.log('DRY RUN: files that would be included:');
    for (const f of files.slice(0, 20)) {
      console.log(`  ${relative(ROOT, f)}`);
    }
    if (files.length > 20) {
      console.log(`  ... and ${files.length - 20} more`);
    }
    console.log('');
    console.log(`Would write: ${tarbPath}`);
    console.log(`Would write: ${tarbSumPath}`);
    console.log(`Would write: ${sumsPath}`);
    console.log('');
    console.log('Dry run complete. No files written (checksums skipped in dry run).');
    return;
  }

  // Create output directory (idempotent)
  mkdirSync(outDir, { recursive: true });

  // Create tarball
  console.log(`Creating tarball: ${tarbName}`);
  const usedSystem = tarWithSystem(files, ROOT, tarbPath);
  if (!usedSystem) {
    console.log('  (system tar unavailable, using Node fallback)');
    await tarWithNode(files, ROOT, tarbPath);
  }

  const tarbStat = statSync(tarbPath);
  console.log(`  Wrote: ${tarbPath}`);
  console.log(`  Size : ${humanBytes(tarbStat.size)}`);
  console.log('');

  // Compute tarball sha256 and write a standalone checksum beside it. Bare
  // basename so `shasum -a 256 -c <tarball>.sha256` verifies from the directory
  // holding the downloaded tarball (Zenodo-style verification).
  console.log('Computing tarball SHA-256...');
  const tarbHash = sha256Tarball(tarbPath);
  console.log(`  ${tarbHash}  ${tarbName}`);
  writeFileSync(tarbSumPath, `${tarbHash}  ${tarbName}\n`);
  console.log(`Wrote: ${tarbSumPath}`);
  console.log('');

  // Per-file manifest, computed here (after the dry-run early-exit) so
  // `--dry-run` never reads the full corpus. Paths are repo-root-relative,
  // matching the layout inside the tarball.
  console.log('Computing per-file checksums...');
  const perFileLines = [];
  let done = 0;
  for (const f of files) {
    perFileLines.push(`${sha256File(f)}  ${relative(ROOT, f)}`);
    done++;
    if (done % 100 === 0) process.stdout.write(`  ${done}/${files.length}\r`);
  }
  console.log(`  ${done}/${files.length} files checksummed    `);
  console.log('');

  // SHA256SUMS holds only the per-file manifest. The tarball hash lives in
  // <tarball>.sha256 because the two checks need different working directories
  // and cannot be verified by one `shasum -c` invocation.
  const sumsContent = [
    `# Model Theory log archive per-file manifest`,
    `# Version: ${version}`,
    `# Generated: ${new Date().toISOString()}`,
    `# Verify after extraction: cd <extraction-root> && shasum -a 256 -c SHA256SUMS`,
    ``,
    ...perFileLines,
    '',
  ].join('\n');

  writeFileSync(sumsPath, sumsContent);
  console.log(`Wrote: ${sumsPath}`);
  console.log('');

  console.log('─'.repeat(40));
  console.log('Archive complete.');
  console.log(`  Tarball     : ${tarbPath}`);
  console.log(`  Tarball SHA : ${tarbHash}`);
  console.log(`  Tarball sum : ${tarbSumPath}`);
  console.log(`  Manifest    : ${sumsPath}`);
  console.log(`  File count  : ${files.length}`);
  console.log(`  Source size : ${humanBytes(totalBytes)}`);
  console.log(`  Archive size: ${humanBytes(tarbStat.size)}`);
}

main().catch((err) => {
  process.stderr.write(`FATAL: ${err.message ?? err}\n`);
  process.exit(1);
});
