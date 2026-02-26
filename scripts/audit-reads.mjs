#!/usr/bin/env node
import { writeFileSync, mkdirSync, existsSync, readdirSync, statSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { auditAgentLog } from './batch-lib.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const BATCH_DIR = resolve(ROOT, '.batch');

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

function getBatchIds() {
  const logsDir = resolve(BATCH_DIR, 'logs');
  if (!existsSync(logsDir)) return [];
  return readdirSync(logsDir).filter((d) => {
    try {
      return statSync(resolve(logsDir, d)).isDirectory();
    } catch {
      return false;
    }
  });
}

function auditBatch(batchId, slugFilter, verbose) {
  const logsDir = resolve(BATCH_DIR, 'logs', batchId);
  if (!existsSync(logsDir)) {
    process.stderr.write(`No logs directory for batch ${batchId}\n`);
    return null;
  }

  let logFiles = readdirSync(logsDir).filter((f) => f.endsWith('.log'));
  if (slugFilter) {
    logFiles = logFiles.filter((f) => f === `${slugFilter}.log`);
  }

  if (logFiles.length === 0) {
    process.stderr.write(`No log files found in ${logsDir}\n`);
    return null;
  }

  const auditDir = resolve(BATCH_DIR, 'audit', batchId);
  mkdirSync(auditDir, { recursive: true });

  const summary = {
    batchId,
    totalExhibits: logFiles.length,
    audited: 0,
    unauditable: 0,
    cleanExhibits: 0,
    contaminatedExhibits: 0,
    confoundedExhibits: 0,
    confoundBreakdown: {},
    contaminationBreakdown: {
      read_other_exhibit: 0,
      read_registry_entries: 0,
      grep_other_exhibit: 0,
    },
  };

  for (const logFile of logFiles) {
    const slug = logFile.replace('.log', '');
    const logPath = resolve(logsDir, logFile);

    let audit;
    try {
      audit = auditAgentLog(logPath, slug, ROOT);
    } catch (err) {
      process.stderr.write(`  [error] ${slug}: ${err.message}\n`);
      summary.unauditable++;
      continue;
    }

    // Check if auditable (at least some tool calls parsed)
    if (audit.totalReads === 0 && audit.totalEdits === 0 && audit.totalGlobs === 0 && audit.totalGreps === 0 && audit.unparseable > 0) {
      summary.unauditable++;
      continue;
    }

    summary.audited++;

    // Write per-exhibit JSON
    const exhibitAudit = { slug, batchId, ...audit };
    writeFileSync(resolve(auditDir, `${slug}.json`), JSON.stringify(exhibitAudit, null, 2) + '\n', 'utf8');

    // Update summary
    if (audit.clean) {
      summary.cleanExhibits++;
    } else {
      summary.contaminatedExhibits++;
    }

    if (audit.confoundFiles.length > 0) {
      summary.confoundedExhibits++;
      for (const cf of audit.confoundFiles) {
        summary.confoundBreakdown[cf] = (summary.confoundBreakdown[cf] || 0) + 1;
      }
    }

    // Categorize contamination types
    for (const r of audit.reads) {
      if (r.category === 'contamination') {
        if (r.path.startsWith('public/exhibits/')) {
          summary.contaminationBreakdown.read_other_exhibit++;
        } else if (r.path === 'src/lib/exhibits.ts') {
          summary.contaminationBreakdown.read_registry_entries++;
        }
      }
    }
    for (const g of audit.greps) {
      if (g.category === 'contamination') {
        if (g.path.startsWith('public/exhibits/')) {
          summary.contaminationBreakdown.grep_other_exhibit++;
        }
      }
    }

    if (verbose) {
      process.stdout.write(`  ${slug}: reads=${audit.totalReads} edits=${audit.totalEdits} ` +
        `clean=${audit.clean} confounds=[${audit.confoundFiles.join(', ')}]` +
        `${audit.violations.length > 0 ? ` VIOLATIONS=[${audit.violations.join(', ')}]` : ''}\n`);
    }
  }

  // Write summary
  writeFileSync(resolve(auditDir, '_summary.json'), JSON.stringify(summary, null, 2) + '\n', 'utf8');

  return summary;
}

function printSummary(summary) {
  process.stdout.write(`\nBatch: ${summary.batchId}\n`);
  process.stdout.write(`  Total: ${summary.totalExhibits}  |  Audited: ${summary.audited}  |  Unauditable: ${summary.unauditable}\n`);
  process.stdout.write(`  Clean: ${summary.cleanExhibits}  |  Contaminated: ${summary.contaminatedExhibits}  |  Confounded: ${summary.confoundedExhibits}\n`);

  if (Object.keys(summary.confoundBreakdown).length > 0) {
    process.stdout.write(`  Confound files:\n`);
    for (const [file, count] of Object.entries(summary.confoundBreakdown).sort((a, b) => b[1] - a[1])) {
      process.stdout.write(`    ${file}: ${count}\n`);
    }
  }

  const cb = summary.contaminationBreakdown;
  if (cb.read_other_exhibit > 0 || cb.read_registry_entries > 0 || cb.grep_other_exhibit > 0) {
    process.stdout.write(`  Contamination breakdown:\n`);
    if (cb.read_other_exhibit > 0) process.stdout.write(`    Read other exhibit: ${cb.read_other_exhibit}\n`);
    if (cb.read_registry_entries > 0) process.stdout.write(`    Read registry entries: ${cb.read_registry_entries}\n`);
    if (cb.grep_other_exhibit > 0) process.stdout.write(`    Grep other exhibit: ${cb.grep_other_exhibit}\n`);
  }
}

// Main
const args = parseArgs(process.argv.slice(2));
const verbose = !!args.verbose;

if (args.all) {
  const batchIds = getBatchIds();
  if (batchIds.length === 0) {
    process.stdout.write('No batch logs found.\n');
    process.exit(0);
  }

  process.stdout.write(`Auditing ${batchIds.length} batch(es)...\n`);
  let totalAudited = 0;
  let totalClean = 0;
  let totalContaminated = 0;
  let totalConfounded = 0;

  for (const batchId of batchIds) {
    process.stdout.write(`\nAuditing batch: ${batchId}\n`);
    const summary = auditBatch(batchId, null, verbose);
    if (summary) {
      printSummary(summary);
      totalAudited += summary.audited;
      totalClean += summary.cleanExhibits;
      totalContaminated += summary.contaminatedExhibits;
      totalConfounded += summary.confoundedExhibits;
    }
  }

  process.stdout.write(`\n--- Grand Total ---\n`);
  process.stdout.write(`  Audited: ${totalAudited}  |  Clean: ${totalClean}  |  Contaminated: ${totalContaminated}  |  Confounded: ${totalConfounded}\n`);
} else if (args.batch) {
  const summary = auditBatch(args.batch, args.slug, verbose);
  if (summary) printSummary(summary);
} else {
  process.stderr.write('Usage: node scripts/audit-reads.mjs --batch <batchId> [--slug <slug>] [--verbose]\n');
  process.stderr.write('       node scripts/audit-reads.mjs --all [--verbose]\n');
  process.exit(1);
}
