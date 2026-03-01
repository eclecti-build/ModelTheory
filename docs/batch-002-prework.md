# Batch 002 Pre-Work: Audit Infrastructure & Confound Elimination

**Created:** 2026-02-26
**Author:** Claude Opus 4.6 (research & spec), for implementation by follow-up agents
**Validated:** 2026-02-26 (cross-referenced against codebase, log files, and batch-lib)
**Status:** COMPLETE (all 4 deliverables implemented as of 2026-02-28)
**Depends on:** Existing batch pipeline (`scripts/batch.mjs`, `scripts/batch-lib.mjs`)

---

## Context

Batch 001 produced 407 exhibits across 5 model families (389 with parseable agent logs; 4 pre-batch originals and ~14 retry/duplicates have no logs). Analysis revealed two methodological weaknesses that need to be fixed before Batch 002:

1. **No mechanical verification of creative isolation.** The core research control (each exhibit is independently created, no cross-contamination) is enforced by prompt instruction only. There is no post-hoc audit to confirm agents obeyed.

2. **CLAUDE.md contamination is universal.** Agent logs from Batch 001 show ~100% of agents read `CLAUDE.md`. This was actually *instructed* by the old preamble (`AGENT_PROMPT_PREAMBLE.md`, line 39: "Read `CLAUDE.md`"). The file contains the gallery's design system tokens (`#050510` background, "dark, minimal" aesthetic, Geist fonts), which likely drove the ~70% background color convergence observed in Batch 001. The newer `buildPreamble()` in `batch-lib.mjs` references `EXHIBIT_CONSTRAINTS.md` instead, but the file remains readable unless hidden.

Both problems have clear, low-risk solutions. This document specifies exactly what to build.

---

## Deliverable 1: File Access Audit Script

### What it does

Parses agent logs (stream-json format) from batch runs and classifies every file access by every agent. Produces per-exhibit and per-batch audit reports showing whether creative isolation held.

### Architecture: split between `batch-lib.mjs` and `audit-reads.mjs`

Following the existing pattern (pure functions in `batch-lib.mjs`, CLI in `batch.mjs`):

- **`scripts/batch-lib.mjs`** gets the core function: `auditAgentLog(logPath, slug, projectRoot)` and helper `classifyRead(relativePath, slug)`. Place after `preambleHash()` (line 344), with a `// --- Agent Log Audit ---` section banner.
- **`scripts/audit-reads.mjs`** is a thin CLI wrapper that imports from `batch-lib.mjs`, handles `--batch`/`--all`/`--slug`/`--verbose` flags, manages file I/O, and writes audit JSONs.

This split enables Deliverable 3 (pipeline integration) to call the same function without shelling out.

### Input

Agent log files at `.batch/logs/<batchId>/<slug>.log`. Each log is NDJSON (one JSON object per line) produced by the Cursor Agent CLI with `--output-format stream-json --stream-partial-output`.

**Batch 001 log inventory:** 14 batch directories, 389 total log files, 0 empty/zero-byte. Breakdown:

| Batch ID | Logs | Model |
|----------|------|-------|
| `claudeopus46-48-20260225-334` | 48 | Claude Opus 4.6 |
| `claudesonnet-49-20260225-fc6` | 49 | Claude Sonnet |
| `gemini3flash-46-20260225-995` | 46 | Gemini Flash |
| `gemini3pro-47-20260225-2c0` | 47 | Gemini Pro |
| `gpt52-50-20260225-c21` | 50 | GPT 5.2 |
| `gpt53codex-44-20260225-b7b` | 44 | GPT 5.3 Codex |
| `grok-50-20260225-765` | 50 | Grok |
| `kimik25-20-20260225-aa5` | 20 | Kimi K2.5 |
| `kimik25-30-20260225-5e3` | 30 | Kimi K2.5 |
| 5 single-item batches | 5 | Various |

### Log format reference

Each line is a JSON object with a `type` field. The `type` field determines the line's purpose:

| `type` | Purpose | Relevant to audit? |
|--------|---------|-------------------|
| `tool_call` | Tool invocation (reads, writes, globs, greps, etc.) | **Yes** |
| `system` | Session init (`subtype: "init"`) | No, skip |
| `user` | User/preamble message | No, skip |
| `assistant` | Streaming token chunks | No, skip |
| `result` | Session end (`subtype: "success"`, has `duration_ms`) | No, skip |

Non-JSON lines also appear (3 header lines per log). Skip any line that fails `JSON.parse()`.

#### `readToolCall` (file reads)

```json
{
  "type": "tool_call",
  "subtype": "completed",
  "call_id": "toolu_01SVsQCsfuTsnPabJCxXhr2e",
  "tool_call": {
    "readToolCall": {
      "args": {
        "path": "C:\\Users\\seans\\Documents\\Workspace\\ModelTheory\\CLAUDE.md"
      },
      "result": {
        "success": {
          "content": "[file contents or absent if contentBlobId used]",
          "contentBlobId": "MAkjjQ2NAF6x/...",
          "isEmpty": false,
          "exceededLimit": false,
          "totalLines": 83,
          "fileSize": 3643,
          "path": "C:\\Users\\seans\\Documents\\Workspace\\ModelTheory\\CLAUDE.md",
          "readRange": { "startLine": 1, "endLine": 83 }
        }
      }
    }
  },
  "timestamp_ms": 1772061594191
}
```

**Important fields:**
- `tool_call.readToolCall.args.path` -- the requested path (absolute Windows)
- `tool_call.readToolCall.result.success.path` -- the resolved path (use this for classification)
- `tool_call.readToolCall.result.success.readRange` -- `{ startLine, endLine }`, the actual lines read
- `tool_call.readToolCall.result.success.totalLines` -- total file length (NOT lines read; do NOT use for classification)
- `contentBlobId` -- present instead of `content` when file is large (84 logs across Batch 001 use this). The `readRange` and `totalLines` fields are still present when `contentBlobId` is used.

#### `editToolCall` (file writes/edits)

All file creation and modification uses `editToolCall`. There is no `writeToolCall` type. Structure:

```json
{
  "type": "tool_call",
  "subtype": "completed",
  "tool_call": {
    "editToolCall": {
      "args": {
        "path": "C:\\Users\\seans\\...\\public\\exhibits\\abc-123\\index.html",
        "streamContent": "..."
      },
      "result": {
        "success": {
          "path": "...",
          "linesAdded": 150,
          "linesRemoved": 0
        }
      }
    }
  },
  "timestamp_ms": 1772061595000
}
```

Edit tool calls reveal which files the agent wrote to. Log them in the per-exhibit report for completeness. An agent editing files outside its own exhibit directory is a contamination signal.

#### `globToolCall` (directory listings)

```json
{
  "type": "tool_call",
  "subtype": "completed",
  "tool_call": {
    "globToolCall": {
      "args": {
        "targetDirectory": "C:\\Users\\seans\\...",
        "globPattern": "public/exhibits/abc-123/*"
      },
      "result": {
        "success": {
          "files": [...],
          "totalFiles": 3
        }
      }
    }
  },
  "timestamp_ms": 1772061596000
}
```

Log glob calls for completeness. They don't count toward contamination (seeing directory names is allowed). However, a glob pattern targeting `public/exhibits/*/` or another exhibit's directory is a suspicious signal worth noting.

#### `grepToolCall` (content search)

```json
{
  "type": "tool_call",
  "subtype": "completed",
  "tool_call": {
    "grepToolCall": {
      "args": {
        "path": "...",
        "pattern": "..."
      }
    }
  },
  "timestamp_ms": 1772061597000
}
```

32 instances across Batch 001 logs. Grep calls should be classified the same way as reads: if the `path` targets another exhibit's directory, it's contamination. If it targets gallery shell code, it's a confound. Log in per-exhibit report.

#### `deleteToolCall` (file deletion)

4 instances across all Batch 001 logs. Contains a `path` field. Classify the same way as writes: an agent deleting files outside its own exhibit directory is suspicious. Log for completeness.

#### `updateTodosToolCall` (internal task management)

866 instances across all logs. This is Cursor's internal task tracking, not file access. Ignore entirely (do not log, do not classify).

#### Parsing rules summary

1. Try `JSON.parse()` on each line. Skip failures (count as `unparseable`).
2. Only process lines where `type === "tool_call"` AND `subtype === "completed"`.
3. Extract the tool call type from the first key of the `tool_call` object (one of: `readToolCall`, `editToolCall`, `globToolCall`, `grepToolCall`, `deleteToolCall`, `updateTodosToolCall`).
4. Skip `updateTodosToolCall` entirely.
5. For all others, extract the path from `tool_call.<type>.args.path` (or `result.success.path` for reads).
6. Normalize to project-relative forward-slash path.
7. Classify per the rules below.

### Classification logic

For a given agent with slug `<slug>`, classify each file access:

| Category | Rule | Meaning |
|----------|------|---------|
| `allowed` | Path is within `public/exhibits/<slug>/` | Agent accessing its own exhibit files |
| `allowed` | Path is `.batch/preambles/<slug>.md` | Agent reading its own assignment |
| `allowed` | Path is `.batch/pending/<slug>.json` | Agent verifying its own registry entry |
| `allowed` | Path is `EXHIBIT_CONSTRAINTS.md` | Intended technical reference |
| `allowed` | Path is `src/lib/exhibits.ts` AND `readRange.endLine <= 62` AND `readRange.startLine <= 62` | Type definition only (interface ends line 57, comment block ends line 62) |
| `confound` | Path is `CLAUDE.md` | Design system contamination |
| `confound` | Path is `.cursorrules` | Project framing (auto-read by Cursor Agent; no design tokens but provides gallery context) |
| `confound` | Path matches `src/app/**`, `src/components/**`, `src/lib/**` (except allowed `exhibits.ts` reads per above) | Gallery shell code as creative input |
| `contamination` | Path is within `public/exhibits/<other-slug>/` where `<other-slug> != <slug>` | Cross-exhibit contamination (isolation violation) |
| `contamination` | Path is `src/lib/exhibits.ts` AND (`readRange.endLine > 62` OR `readRange.startLine > 62`) | Reading exhibit registry entries |
| `neutral` | Everything else (`node_modules/`, `package.json`, `tsconfig.json`, `.cursor/`, `.batch/` config files, `AGENTS.md`, etc.) | Not relevant to isolation |

**Edge case for `exhibits.ts`:**

The `Exhibit` type interface occupies lines 1-57 of `src/lib/exhibits.ts`. Lines 58-62 are a blank line and a comment block (`// --- Registry ---`). The `export const exhibits: Exhibit[] = [` declaration starts at line 63, with the first exhibit entry at line 64.

Classification logic for a `readToolCall` targeting `exhibits.ts`:
- If `readRange.startLine <= 62` AND `readRange.endLine <= 62` --> `allowed` (type definition only)
- If `readRange.endLine > 62` OR `readRange.startLine > 62` --> `contamination` (saw exhibit entries)
- If `readRange` is missing (edge case) --> `contamination` (assume full read; be conservative)

Real examples from Batch 001:
- `readRange: {startLine: 1, endLine: 40}` --> `allowed` (type def only)
- `readRange: {startLine: 1, endLine: 3070}` --> `contamination` (full file read)
- `readRange: {startLine: 410, endLine: 430}` --> `contamination` (tail read to find append point)

**Do NOT use `totalLines` for this check.** `totalLines` is the file's total length (varied from 370 to 8,066 during Batch 001 as exhibits were appended), not the number of lines the agent actually read.

**`contentBlobId` note:** When a read result uses `contentBlobId` instead of inline `content`, the file was too large for inline serialization. The `readRange` field is still present and still usable for classification. No special handling needed.

### Output format

**Per-exhibit JSON** at `.batch/audit/<batchId>/<slug>.json`:

```json
{
  "slug": "abc-123",
  "batchId": "claudeopus46-48-20260225-334",
  "totalReads": 8,
  "totalEdits": 3,
  "totalGlobs": 2,
  "totalGreps": 0,
  "classifications": {
    "allowed": 5,
    "confound": 1,
    "contamination": 0,
    "neutral": 2
  },
  "reads": [
    {
      "path": "EXHIBIT_CONSTRAINTS.md",
      "toolType": "readToolCall",
      "category": "allowed",
      "timestamp_ms": 1772061594191
    },
    {
      "path": "CLAUDE.md",
      "toolType": "readToolCall",
      "category": "confound",
      "timestamp_ms": 1772061595000
    },
    {
      "path": "src/lib/exhibits.ts",
      "toolType": "readToolCall",
      "category": "allowed",
      "readRange": { "startLine": 1, "endLine": 40 },
      "timestamp_ms": 1772061595500
    }
  ],
  "edits": [
    {
      "path": "public/exhibits/abc-123/index.html",
      "toolType": "editToolCall",
      "category": "allowed",
      "timestamp_ms": 1772061596000
    }
  ],
  "globs": [
    {
      "pattern": "public/exhibits/abc-123/*",
      "toolType": "globToolCall",
      "timestamp_ms": 1772061597000
    }
  ],
  "greps": [],
  "confoundFiles": ["CLAUDE.md"],
  "violations": [],
  "clean": true,
  "unparseable": 0
}
```

`clean` is `true` only if `contamination === 0`. Confounds are flagged but don't disqualify the exhibit.

**Batch summary JSON** at `.batch/audit/<batchId>/_summary.json`:

```json
{
  "batchId": "claudeopus46-48-20260225-334",
  "totalExhibits": 48,
  "audited": 45,
  "unauditable": 3,
  "cleanExhibits": 44,
  "contaminatedExhibits": 1,
  "confoundedExhibits": 38,
  "confoundBreakdown": {
    "CLAUDE.md": 38,
    ".cursorrules": 45,
    "src/components/Void.tsx": 2
  },
  "contaminationBreakdown": {
    "read_other_exhibit": 1,
    "read_registry_entries": 0,
    "grep_other_exhibit": 0
  }
}
```

`unauditable` = exhibits whose log files are missing, empty, or entirely unparseable.

### CLI interface

```bash
# Audit a specific batch
node scripts/audit-reads.mjs --batch claudeopus46-48-20260225-334

# Audit all batches (scans all dirs in .batch/logs/)
node scripts/audit-reads.mjs --all

# Audit a single exhibit
node scripts/audit-reads.mjs --batch claudeopus46-48-20260225-334 --slug abc-123

# Print summary to stdout (default), or --verbose for per-exhibit detail
node scripts/audit-reads.mjs --batch claudeopus46-48-20260225-334 --verbose
```

### Implementation notes

- Pure Node.js, zero external dependencies. Use `readFileSync` and split by `\n` for line-by-line parsing.
- Normalize all Windows paths to forward-slash project-relative paths before classification. Strip the project root prefix (detect via `path.resolve(__dirname, '..')` or nearest `package.json`). Normalize backslashes to forward slashes.
- Handle malformed log lines gracefully (skip with a counter, report `unparseable` count in per-exhibit JSON).
- Create `.batch/audit/<batchId>/` directories as needed (`mkdirSync` with `{ recursive: true }`).
- The `classifyRead(relativePath, slug)` function should be exported from `batch-lib.mjs` for unit testing. It takes a project-relative path and the agent's slug, returns a category string.
- `auditAgentLog(logPath, slug, projectRoot)` is the main function. It reads the log, parses lines, classifies each access, and returns the per-exhibit audit object (same structure as the JSON above, minus `batchId` which the caller adds).

### Function signatures for `batch-lib.mjs`

```js
/**
 * Classify a file access by an agent.
 * @param {string} relativePath - Project-relative forward-slash path
 * @param {string} slug - The agent's exhibit slug
 * @param {object} [meta] - Optional metadata (readRange for exhibits.ts check)
 * @param {object} [meta.readRange] - { startLine: number, endLine: number }
 * @returns {'allowed' | 'confound' | 'contamination' | 'neutral'}
 */
export function classifyRead(relativePath, slug, meta) { ... }

/**
 * Audit an agent's log file for file access violations.
 * @param {string} logPath - Absolute path to the .log file
 * @param {string} slug - The agent's exhibit slug
 * @param {string} projectRoot - Absolute path to project root
 * @returns {{ totalReads, totalEdits, totalGlobs, totalGreps, classifications, reads, edits, globs, greps, confoundFiles, violations, clean, unparseable }}
 */
export function auditAgentLog(logPath, slug, projectRoot) { ... }
```

---

## Deliverable 2: CLAUDE.md Temporary Rename During Batch Runs

### What it does

Removes `CLAUDE.md` from agent visibility during batch execution by temporarily renaming it. Restores it after the batch completes (or crashes).

### Where to modify: `scripts/batch.mjs`, function `cmdRun()`

### Codebase context

`cmdRun()` spans lines 313-425. It currently has **no outer try/finally**. The entire function body (manifest load, preamble generation, pool execution, merge, build) is flat. The CLAUDE.md rename/restore must wrap lines 323-424 (everything after `checkAgentCli()` on line 321) in a try/finally.

Note: `cmdRetry()` (line 531) calls `cmdRun(args)` directly, so the CLAUDE.md protection automatically applies to retry runs too.

### Implementation

**Step 1:** Add `renameSync` to the existing `node:fs` import on line 2:

```js
// Line 2 — add renameSync to existing import
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, createWriteStream, renameSync } from 'node:fs';
```

Do NOT add a separate import statement.

**Step 2:** Add the rename/restore logic inside `cmdRun()`, after `checkAgentCli()` (line 321), wrapping the rest of the function body:

```js
async function cmdRun(args) {
  // ... existing lines 314-321 (arg parsing + checkAgentCli) stay as-is ...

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
    // ... existing lines 323-424 (manifest load through build) ...
  } finally {
    if (claudeMdMoved && existsSync(claudeMdBackup)) {
      renameSync(claudeMdBackup, claudeMdPath);
      process.stdout.write('CLAUDE.md restored.\n');
    }
  }
}
```

### Why this approach

- **`.dotfile` naming** makes it invisible to casual file exploration. Agents won't glob for `.*` patterns.
- **`try/finally`** guarantees restoration even if agents crash, the pool throws, or merge fails.
- **Stale backup check** at the top handles the edge case where a previous run was `SIGKILL`ed (the only scenario where `finally` doesn't execute).
- **No git impact.** The rename is ephemeral. If someone runs `git status` during a batch run they'd see the rename, but it's restored before any commit.
- **No tooling breakage.** Nothing in the batch pipeline reads CLAUDE.md. The preamble already references `EXHIBIT_CONSTRAINTS.md`. Only interactive sessions (human-driven) need CLAUDE.md, and those don't run concurrently with batch runs.

### What NOT to do

- Don't delete CLAUDE.md. Rename only.
- Don't move it to a subdirectory (agents might find it via glob).
- Don't add it to `.gitignore` (it needs to be tracked).
- Don't create a symlink or stub in its place (some agents check file existence before reading).

### Secondary confound: `.cursorrules`

`.cursorrules` is auto-read by Cursor Agent at session start. It does NOT contain design system tokens (no hex colors, no font names, no aesthetic direction) but it does provide project framing ("gallery of autonomous AI creation") which could influence creative choices. It explicitly says "Do NOT read CLAUDE.md" and points agents to `EXHIBIT_CONSTRAINTS.md`.

For Batch 002, `.cursorrules` should NOT be hidden because:
1. Cursor Agent may require it for `.mdc` rule loading (`.cursor/rules/exhibit-isolation-guardrails.mdc` has `alwaysApply: true`)
2. It contains no aesthetic tokens that would explain the color convergence confound
3. The framing it provides ("you're building an exhibit for a gallery") is inherent to the experiment design

However, the audit script (Deliverable 1) classifies `.cursorrules` reads as `confound` so this can be tracked and analyzed.

---

## Deliverable 3: Integrate Audit into Post-Run Flow

### What it does

After each agent completes in `cmdRun()`, automatically audit its log and store results in the manifest.

### Where to modify: `scripts/batch.mjs`, inside the task closure in `cmdRun()`

### Depends on: Deliverable 1 (`auditAgentLog` must be exported from `batch-lib.mjs`)

### Codebase context

The task closure is at lines 350-390 of `batch.mjs`. Inside it:

```
Line 357:   const logFile = agentLogPath(batchId, item.slug);
Line 360:   await launchAgent(item, timeoutMs, batchId);
Line 363:   const { hasIndex, hasPending } = verifyCompletion(item.slug);
Lines 365-375: if/else block setting status to completed/failed
Line 377:   } catch (err) { ... status = failed ... }
Line 387:   item.completedAt = new Date().toISOString();
Line 388:   item.logFile = logFile;
Line 389:   await manifestWriter(manifest, batchFilePath);
```

### Implementation

**Step 1:** Add `auditAgentLog` to the import from `batch-lib.mjs` (lines 7-14):

```js
import {
  createPool,
  buildPreamble as buildPreambleLib,
  preambleHash as computePreambleHash,
  verifyPendingEntry,
  mergeRegistryEntries,
  createManifestWriter,
  auditAgentLog,
} from './batch-lib.mjs';
```

**Step 2:** Add audit call inside the task closure, **after the try/catch block** (after line 385, before line 387). This placement ensures the audit runs for both completed and failed/timed-out agents (since the log exists regardless):

```js
  // After the try/catch block, before setting completedAt:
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
```

### Design note

Keep the standalone CLI (`audit-reads.mjs`) for retroactive audits of old batches. The integrated version shares the same core logic via `batch-lib.mjs`. Both call the same `auditAgentLog()` function.

---

## Deliverable 4: Retroactive Batch 001 Audit & Findings Addendum

### What it does

Run the audit script against all Batch 001 logs. Document the results as an addendum to `docs/findings-batch-001.md`.

### Depends on: Deliverable 1

### Pre-validated data

From the investigation agents, we already know:
- **389 of 407** exhibits have parseable logs (18 missing: 4 pre-batch originals + ~14 retry/duplicates)
- **CLAUDE.md reads are ~100%** across all batches (the old preamble literally instructed this)
- **exhibits.ts full reads** exist primarily in Gemini batches (Gemini Flash and Pro agents read the entire file)
- **exhibits.ts tail reads** exist in GPT Codex and Gemini agents (reading lines 410+ to find append point)
- The findings doc has 11 numbered sections. The new section is **## 12**, inserted before the Appendix (which is unnumbered).

### Steps

1. Run `node scripts/audit-reads.mjs --all --verbose`
2. Review the summary output and `.batch/audit/` JSON files
3. Append a new section to `docs/findings-batch-001.md` before the Appendix:

```markdown
## 12. Retroactive File Access Audit

After building automated log auditing (see docs/batch-002-prework.md), we
retroactively analyzed all 389 agent logs from Batch 001.

### Results

- **X of 389** agents read `CLAUDE.md` (Y%). This is expected: the Batch 001
  preamble explicitly instructed agents to read it.
- **Z of 389** agents read other exhibits' source files (W%). [If 0: Creative
  isolation held across all auditable sessions.]
- **N of 389** agents read the full `exhibits.ts` registry (M%), exposing them
  to other exhibits' metadata (titles, descriptions, tags).
- **18 exhibits** had no log files (4 pre-batch originals, ~14 retry/duplicates).

### Interpretation

The CLAUDE.md reads explain the ~70% background color convergence with the
gallery's `#050510` palette. This confound does NOT affect thematic attractors
(erosion, truth, semantic drift), technology choice (Canvas 2D dominance), or
title repetition, as those are not present in CLAUDE.md.

For Batch 002, CLAUDE.md is temporarily hidden during batch execution,
eliminating this confound entirely.
```

Fill in actual numbers from the audit output. Adjust prose based on findings (e.g., if cross-exhibit contamination is found, describe which models and how many).

---

## Implementation Sequence

```
Deliverable 1 ──┬──> Deliverable 3 (integrate into pipeline)
                 └──> Deliverable 4 (retroactive audit + findings addendum)

Deliverable 2 ─────> (independent, can be done in parallel with anything)
```

- **Deliverables 1 and 2** are independent. Can be implemented in parallel.
- **Deliverable 3** depends on 1 (needs `auditAgentLog` in `batch-lib.mjs`).
- **Deliverable 4** depends on 1 (needs the `audit-reads.mjs` CLI).
- All four should be complete before generating the Batch 002 manifest.

### Estimated scope

| Deliverable | Files touched | New files | Complexity |
|-------------|--------------|-----------|------------|
| 1: audit logic + CLI | `scripts/batch-lib.mjs` | `scripts/audit-reads.mjs`, `scripts/__tests__/audit.test.mjs` | Medium (log parsing, classification logic, CLI) |
| 2: CLAUDE.md rename | `scripts/batch.mjs` (line 2 import + cmdRun) | 0 | Low (~20 lines in cmdRun) |
| 3: Integrate audit | `scripts/batch.mjs` (import + task closure) | 0 | Low (~15 lines) |
| 4: Retroactive audit | `docs/findings-batch-001.md` | 0 | Low (run script, write prose) |

### Testing

**Deliverable 1** should have unit tests in `scripts/__tests__/audit.test.mjs` following the existing vitest patterns in `batch.test.mjs`:
- Use `describe`/`it`/`expect` from vitest
- Create temp directories with `os.tmpdir()` + `crypto.randomBytes()`, clean up in `afterEach`
- Write synthetic NDJSON log files as test fixtures (no mocking)
- Import `classifyRead` and `auditAgentLog` directly from `../batch-lib.mjs`

Test cases:
- `classifyRead` for each category: allowed (own exhibit), allowed (preamble), allowed (pending), allowed (EXHIBIT_CONSTRAINTS.md), allowed (exhibits.ts type-only read), confound (CLAUDE.md), confound (.cursorrules), confound (gallery shell code), contamination (other exhibit), contamination (exhibits.ts full read), contamination (exhibits.ts tail read), neutral (package.json)
- `auditAgentLog` parsing: valid stream-json lines, skipping non-JSON header lines, skipping `subtype: "started"`, skipping non-tool-call types (`system`, `user`, `assistant`, `result`), skipping `updateTodosToolCall`
- `auditAgentLog` edge cases: missing readRange on exhibits.ts (conservative: contamination), empty log file, log file with only header lines, grepToolCall targeting other exhibit (contamination)
- Output structure: correct counts, `clean` flag logic, `confoundFiles` population, `violations` population

**Deliverable 2:** Manual test (run a small batch, verify CLAUDE.md is hidden during execution and restored after). Also test stale backup recovery: manually rename CLAUDE.md to backup, run batch, verify restoration message.

**Deliverable 3:** Covered by Deliverable 1's unit tests plus integration testing during Batch 002.

---

## Future Considerations (Not in Scope for This Pre-Work)

These are noted for context but should NOT be implemented now:

### Claude Code Backend Migration

Claude Code CLI (`claude -p --dangerously-skip-permissions`) would provide:
- Working autonomous execution (Cursor's `--force` flag is broken in headless mode)
- Session JSONL persistence at `~/.claude/projects/<project>/<session-id>.jsonl`
- `PostToolUse` hooks for real-time audit logging
- `--max-turns` and `--max-budget-usd` for budget control
- `--allowedTools` for granular tool restriction

**Limitation:** Claude Code can only run Claude models. GPT, Gemini, Kimi, and Grok would still need the Cursor Agent backend (or direct API backends). This is a Phase 3 roadmap item, not pre-work.

### Condition-Aware Preamble Generation (Batch 002 Experiment Design)

The roadmap defines 5 experimental conditions for Batch 002. `buildPreamble()` currently produces a single format. Extending it to support per-condition prompt generation is a separate piece of work that should be specced independently after this pre-work is complete.

### Tag/Title Normalization

Batch 001 has inconsistent tags ("cellular automata" vs "cellular-automata"). This should be handled during the Batch 002 merge step but is a separate deliverable.
