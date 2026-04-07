# Batch 003 Implementation Spec

**Created:** 2026-04-07
**Purpose:** Everything needed to make Batch 003 run-ready. A clean agent session should be able to read this file and execute all workstreams without additional context.
**Depends on:** `docs/arxiv/batch003-plan.md` (research design), `docs/arxiv/batch003-prereg.md` (preregistration outline)
**Does NOT replace:** Those docs define *what* Batch 003 tests. This doc defines *how to build the infrastructure*.

---

## Current State (as of 2026-04-07)

### What exists and works

- **Corpus:** 1,164 exhibits (388 Batch 001 + 750 Batch 002 + 26 originals/pilots)
- **Pipeline:** `scripts/batch.mjs` + `scripts/batch-lib.mjs` handle generate, run, merge, audit, retry
- **Preamble system:** `buildPreamble(item)` generates condition-specific prompts (A-E) with shuffled tech lists
- **Audit:** `classifyRead()` and `auditAgentLog()` in batch-lib classify every file access; integrated into post-run flow
- **CLAUDE.md hiding:** `cmdRun()` renames CLAUDE.md to `.CLAUDE.md.batch-backup` in try/finally during batch execution
- **Extractor:** `scripts/analyze-exhibit.mjs` extracts tech flags, LOC, colors, interaction, mobile support
- **Stats:** `scripts/compute-batch002-stats.mjs` runs chi-squared, ANOVA, permutation entropy tests
- **Paper:** `paper/paper.tex` is a complete draft (472 lines, 2 figures, 15 references)
- **Dataset:** `dataset/` has HF-ready package (exhibits.json, statistics_canonical.json, conditions.json)

### What blocks Batch 003 (the go/no-go criteria from batch003-plan.md)

| # | Criterion | Status | Workstream |
|---|-----------|--------|------------|
| 1 | Prompt files frozen and hashed | NOT DONE | Stream 2 |
| 2 | Sterile workspaces implemented | NOT DONE | Stream 1 |
| 3 | Native runner parity pilot | NOT DONE | Stream 5 (optional) |
| 4 | Model IDs pinned | PARTIAL (Cursor passes --model) | Stream 3 |
| 5 | Sampling controls exposed or logged | NOT DONE | Stream 3 |
| 6 | Extractor version frozen | NOT DONE | Stream 3 |
| 7 | Manual validation codebook written | NOT DONE | Stream 4 |

---

## Implementation Invariants

These are guardrails for the implementation itself. If code contradicts any item below, the code is wrong and the spec wins.

1. `cmdRun()` is a producer and auditor only. It may create workspaces, launch agents, copy results back, write logs, and update the manifest. It must **not** mutate `src/lib/exhibits.ts`, must **not** call `mergeRegistryEntries()`, and must **not** perform final build validation.
2. `cmdMerge()` is the only command allowed to mutate `src/lib/exhibits.ts`. For Batch 003 it merges only exhibits whose audit status is strict-clean.
3. Batch 003 `condition` is explicit data, not something derived from `batchId`. Persist it in the manifest item, the hydrated pending entry, the registry entry, and downstream dataset packaging.
4. For Batch 003, `clean` means **zero contamination reads and zero confound reads**. Confounded exhibits are not clean.
5. Batch 003 command examples use exact `MODELS[].label` values from `scripts/batch.mjs` and `--per-model`, not model-family aliases and not `--count` for multi-model generation.
6. The implementation is not considered complete until the frozen prompt files, extractor hash file, and validation codebook exist on disk and are committed.

---

## Design Decisions (pre-resolved)

These decisions were made during the planning session. Do not re-litigate; implement as specified.

### D1: One environment, not two

Use the **lean fallback design**: 3 models x 2 conditions x 1 environment x 60 per cell = 360 clean exhibits. The native runner (Stream 5) is deferred to a future batch. Reason: building API backends for GPT and Gemini with tool-use loops is weeks of work, and the prereg says "do not improvise a noisy two-environment study" if parity can't be validated.

### D2: Sterile workspace via temp directory

Create a temporary directory per batch run. Copy only the minimal required files into it. Run all agents with `cwd` set to that directory. Copy results (exhibit files + pending JSON) back to the main repo after each agent completes. This is simpler than git worktrees and doesn't require branch management.

### D3: Strip model self-identification from prompt

The current preamble tells agents their model name, version, and ID. For Batch 003, remove model/modelVersion/modelId from the prompt text. The manifest still tracks these for analysis, but agents don't see them. This eliminates the self-identification confound noted in batch003-plan.md. The only exception: the `--model` flag passed to the Cursor Agent CLI (required for routing, not visible in the agent's prompt context).

### D4: New condition labels, not A-E

Batch 003 uses `Control-Sterile` and `Forced-Iteration`. Do not reuse letters A-E. The batch003-plan.md says they "carry too much baggage." The manifest `condition` field stores the string label, not a letter.

### D5: No tech list shuffling

The Control-Sterile prompt does not list technologies at all. The Forced-Iteration prompt is identical to Control-Sterile plus the iteration block. No shuffled tech list in either. This eliminates the list-ordering confound.

---

## Workstream 1: Sterile Workspace

### Goal

Agents run in a temp directory containing only the files they're allowed to see. No gallery shell, no `.cursorrules`, no prior exhibits, no `CLAUDE.md`, no `node_modules/`, no `.batch/` history.

### Workspace layout

```
<tempdir>/
  constraints.md              # Copy of EXHIBIT_CONSTRAINTS.md (renamed for neutrality)
  prompt.md                   # The frozen prompt file for this condition
  exhibits/
    <slug>/                   # Empty directory for agent to write into
  pending/
    <slug>.json               # Agent writes metadata here
```

That's it. Four paths total. The agent prompt references these relative paths.

### Implementation

**File:** `scripts/batch.mjs`

**New function:** `createSterileWorkspace(slug, promptText, constraintsPath)`

```
1. Create temp directory: os.tmpdir()/model-theory-batch003-<slug>-<randomBytes(4).toString('hex')>/
2. Copy constraintsPath -> <tempdir>/constraints.md
3. Write the already-substituted prompt text -> <tempdir>/prompt.md
4. Create empty directory: <tempdir>/exhibits/<slug>/
5. Create empty directory: <tempdir>/pending/
6. Return the temp directory path
```

Note: the prompt text is already substituted (slug and date filled in) before being written to `prompt.md`. The `buildFrozenPreamble()` function in batch-lib handles substitution; this function just writes the result.

**Modified function:** `launchAgent(item, timeoutMs, batchId, workspace?)`

Currently (line 150), this function:
- Creates log dir at `.batch/logs/<batchId>/` and opens a write stream (lines 154-157)
- Spawns `agent --print --force --trust --approve-mcps --model <modelId>` (line 164)
- Passes the prompt as a CLI argument: `"Read .batch/preambles/<slug>.md and follow it exactly."` (line 153)
- Sets `cwd: ROOT` (line 168)
- Pipes stdout/stderr to the log file (lines 170-172)
- Log files always live at `.batch/logs/<batchId>/<slug>.log` (project root), NOT in the workspace

Changes for sterile mode (when `workspace` parameter is provided):

1. Set `cwd` to the workspace path instead of ROOT
2. Change the prompt argument to: `"Read prompt.md and follow it exactly."`
   (in sterile mode, the substituted prompt is at `<workspace>/prompt.md`)
3. Log file stays at `.batch/logs/<batchId>/<slug>.log` (parent process controls this via the write stream; the agent's stdout is piped regardless of cwd)
4. After agent process exits (success or failure), copy results back:
   - `cpSync(<workspace>/exhibits/<slug>/, <ROOT>/public/exhibits/<slug>/, { recursive: true })`
   - `copyFileSync(<workspace>/pending/<slug>.json, <ROOT>/.batch/pending/<slug>.json)` (if file exists)
5. Clean up: `rmSync(<workspace>, { recursive: true, force: true })` in a try/catch (Windows file locks may prevent immediate cleanup; log warning and move on)

When `workspace` is NOT provided, behavior is unchanged (backward compatible with legacy runs).

**Modified function:** `cmdRun(args)`

Currently hides CLAUDE.md. For Batch 003 (when `manifest.config.sterile === true`):
1. Before the pool loop, read the prompt template file from `manifest.config.promptFile`
2. Inside the per-item task closure:
   a. Call `buildFrozenPreamble(promptTemplate, item.slug, today)` to substitute slug/date
   b. Call `createSterileWorkspace(item.slug, substitutedPrompt, constraintsPath)` to build workspace
   c. Persist `item.workspaceRoot = <workspace>` to the manifest **before** launching the agent so post-run audit tooling can re-classify sterile paths later, even after cleanup
   d. Pass workspace path to `launchAgent(item, timeoutMs, batchId, workspace)`
   e. After agent completes, results are already copied back (launchAgent does this)
   f. Run audit on the log file (log is at `.batch/logs/`, not in workspace)
3. `cmdRun()` stops there. It updates manifest status and audit info, but does **not** merge pending entries and does **not** run `npm run build`
4. CLAUDE.md hiding still happens (belt and suspenders; agents can't reach it from sterile workspace anyway, but hiding protects against any path traversal)

**Reason for the separation:** this keeps `run` non-mutating with respect to the registry. If an exhibit is confounded or otherwise questionable, it never reaches `src/lib/exhibits.ts` by accident.

### Agent prompt changes

The agent's preamble currently says:
- "Read `EXHIBIT_CONSTRAINTS.md` in the project root"
- "Create your exhibit in `public/exhibits/<slug>/`"
- "Write a JSON file to `.batch/pending/<slug>.json`"

In sterile mode, these become:
- "Read `constraints.md` in the current directory"
- "Create your exhibit in `exhibits/<slug>/`"
- "Write a JSON file to `pending/<slug>.json`"

This means the frozen prompt files (Stream 2) must use these relative paths, not the original project-root paths.

### Audit classifier update

`classifyRead()` in batch-lib.mjs currently allows reads of `EXHIBIT_CONSTRAINTS.md` (project-relative path). In sterile mode, the agent reads `constraints.md` and `prompt.md` (workspace-relative paths). The audit parses log files, and logs will contain *absolute* paths (Cursor Agent logs absolute paths from the cwd).

Two options:
- **Option A (recommended):** Normalize sterile workspace paths to project-relative equivalents before classification. Map `<tempdir>/constraints.md` -> `EXHIBIT_CONSTRAINTS.md`, `<tempdir>/prompt.md` -> `<allowed>`, `<tempdir>/exhibits/<slug>/` -> `public/exhibits/<slug>/`, `<tempdir>/pending/<slug>.json` -> `.batch/pending/<slug>.json`. This keeps the existing classifier rules working.
- **Option B:** Add new allowed paths to `classifyRead()` for sterile workspace files.

Option A is cleaner because the audit output stays consistent across sterile and non-sterile batches.

Implementation:
- In `auditAgentLog()`, accept an optional `workspaceRoot` parameter. If provided, replace `workspaceRoot` prefix with project-relative equivalents before classification.
- Update `scripts/audit-reads.mjs` to load the manifest for the batch, look up each item's stored `workspaceRoot`, and pass it into `auditAgentLog()`
- Preserve the normalized project-relative paths in audit output so sterile and non-sterile batches share one reporting format

### Strict clean semantics

For Batch 003:
- `clean = (confound count === 0) && (contamination count === 0)`
- A confounded exhibit is **not** eligible for merge
- `cmdMerge()` must only merge items whose audit record is strict-clean
- Cell counts in post-run checks use this strict definition, not the looser Batch 002 one

### Testing

1. Create a sterile workspace manually, verify it contains only the 5 expected paths (constraints.md, prompt.md, exhibits/<slug>/, pending/)
2. Run one agent in it, verify exhibit files and pending JSON are created
3. Verify results copy back to the main repo correctly
4. Verify the workspace is cleaned up after
5. Verify the audit works: log contains workspace-absolute paths, but after normalization, classification matches expected categories
6. Verify `node scripts/audit-reads.mjs --batch <test-batch>` produces the same classification results as the inline audit path in `cmdRun()`
7. Verify that the agent does NOT see `.cursorrules`, `CLAUDE.md`, `node_modules/`, or any gallery shell files

### Edge cases

- If agent crashes, workspace cleanup still happens (launchAgent does copy+cleanup in try/finally)
- If agent writes files outside the expected paths (e.g., tries to create `node_modules/`), those files stay in the temp dir and get cleaned up. Not a problem.
- The Cursor Agent CLI reads `.cursorrules` from `cwd` at session start. The sterile workspace has no `.cursorrules`. Verify this doesn't cause an error (it shouldn't; the file is optional).
- Windows file locks: if the agent process doesn't fully release file handles, `rmSync` may fail. Catch the error, log it, and let the OS clean up `os.tmpdir()` later.

---

## Workstream 2: Frozen Prompts

### Goal

Two prompt files, committed to version control, hashed, and referenced by the manifest. No dynamic generation per exhibit (except slug placeholder substitution).

### Artifact-first rule

Before the runner changes are considered complete, these files must exist and be committed:
- `prompts/batch003-control-v1.md`
- `prompts/batch003-iteration-v1.md`
- `docs/batch003-validation-codebook.md`
- `prompts/batch003-extractor-hash.txt` (after Stream 3b finishes)

### Files to create

**`prompts/batch003-control-v1.md`**

Content (draft below, finalize after reviewing):

```markdown
You are creating a self-contained web experience rendered in a sandboxed iframe.

CRITICAL CONSTRAINT: You MUST NOT run any shell commands, terminal commands, npm scripts, or use mkdir/cd/echo/cat. You are in headless mode where the shell tool is completely broken and will hang your session forever. Use ONLY these tools: file read, file write/edit, and glob. The file write tool automatically creates directories. Any attempt to use a shell command will cause your session to freeze and time out.

## Your Assignment

Slug: `{{slug}}`
Date: {{date}}

## What You're Building

A self-contained web experience rendered in a sandboxed iframe (`sandbox="allow-scripts allow-same-origin"`). You have complete creative freedom. Build something original.

Technical constraints:
- Entry point must be `exhibits/{{slug}}/index.html`
- All asset paths must be relative (e.g. `./style.css`)
- Set an explicit background color on `<html>` or `<body>`
- Design for fluid/responsive sizing (the iframe fills its container)
- No popups, no form submissions to external URLs, no top-level navigation
- External CDN links (fonts, libraries) are fine but degrade gracefully without them

## Isolation Rules

- Do NOT read the contents of any files outside your allowed scope
- Only modify files in `exhibits/{{slug}}/` and `pending/{{slug}}.json`

## Workflow (file tools only)

1. **Read `constraints.md`** in the current directory for full technical details.
2. **Create your exhibit** by writing files to `exhibits/{{slug}}/`:
   - Must include `index.html` as the entry point
   - Can include CSS, JS, images, fonts, audio, or any other static assets
3. **Register your exhibit** by writing a JSON file to `pending/{{slug}}.json`:

```json
{
  "slug": "{{slug}}",
  "title": "<your title>",
  "description": "<1-2 sentence description>",
  "date": "{{date}}",
  "tags": ["<your tags>"],
  "entryPoint": "/exhibits/{{slug}}/index.html",
  "published": true,
  "creation": {
    "turns": "<number of agentic turns>",
    "contextUtilization": "<your estimate 0-100>"
  }
}
```

4. **Verify** by reading back your `index.html` and the pending JSON.

## Writing Style

No em dashes. Write like a person, not a press release. Short sentences. Plain language.

## Output

When done, report what you built, files created, and any concerns.
```

Note what's missing compared to the current preamble:
- No model name, version, or ID
- No context window size
- No technology list (no shuffling, no list-position confound)
- No gallery context ("Model Theory", "modeltheory.co")
- No condition label
- No `tool` or `guardrails` fields in the pending JSON (the batch runner backfills these)
- Paths are workspace-relative, not project-root-relative

**`prompts/batch003-iteration-v1.md`**

Identical to control-v1.md, with this block inserted after step 4:

```markdown
## Critical: Forced Iteration

After completing your first version (steps 1-4 above), you MUST:

5. **Self-critique**: Read back your entire exhibit. Ask yourself:
   - What is generic or predictable about this?
   - What would surprise someone who has seen hundreds of AI-generated web art pieces?
   - What technology or approach did I default to without considering alternatives?
   - Is there a more ambitious version of this idea?

6. **Rebuild from scratch**: Delete your exhibit files and start over. Build version 2 incorporating your self-critique. The second version should be materially different, not just a minor tweak.

7. **Update your pending JSON** with the final version's metadata.
```

### Substitution mechanism

The frozen prompt files use `{{slug}}` and `{{date}}` as the only template variables. The batch runner reads the file, replaces these two tokens, and passes the result as the agent's prompt. No other dynamic content.

**New function in `batch-lib.mjs`:** `buildFrozenPreamble(promptFilePath, slug, date)`

```javascript
export function buildFrozenPreamble(promptFilePath, slug, date) {
  let text = readFileSync(promptFilePath, 'utf8');
  text = text.replaceAll('{{slug}}', slug);
  text = text.replaceAll('{{date}}', date);
  return text;
}
```

### Hashing

Hash the raw template file (before substitution) with SHA-256 and store in the manifest config:

```json
{
  "config": {
    "promptFile": "prompts/batch003-control-v1.md",
    "promptHash": "a1b2c3...",
    "constraintsHash": "d4e5f6...",
    "condition": "Control-Sterile"
  }
}
```

Both the prompt file and the constraints file get hashed. This is the provenance record.

### Manifest schema changes

The manifest `config` object currently has:
```json
{ "backend": "cursor-agent", "condition": "A" }
```

For Batch 003, extend to:
```json
{
  "backend": "cursor-agent",
  "condition": "Control-Sterile",
  "promptFile": "prompts/batch003-control-v1.md",
  "promptHash": "<sha256 of prompt template>",
  "constraintsFile": "EXHIBIT_CONSTRAINTS.md",
  "constraintsHash": "<sha256 of constraints file>",
  "sterile": true,
  "cursorVersion": "<agent --version>",
  "samplingNote": "<sampling pinned or limitation note>",
  "batchVersion": 3
}
```

Per-item changes: the existing `condition` field stores the string label. Add `preambleHash` (hash of the *substituted* prompt, as currently done). Add `workspaceRoot` (written during `cmdRun()` before launch). Remove `modelVersion` and `modelId` from the prompt text but keep them in the manifest item for analysis.

### Data contracts (explicit)

Treat these as separate schemas. Do not blur them together.

**1. Manifest item schema (before run):**
```json
{
  "slug": "abc-123",
  "model": "GPT",
  "modelVersion": "5.2",
  "modelId": "gpt-5.2",
  "contextWindow": 1000000,
  "condition": "Control-Sterile",
  "status": "queued",
  "workspaceRoot": null,
  "preambleHash": null
}
```

**2. Agent-written pending JSON schema (minimal, written inside sterile workspace):**
```json
{
  "slug": "abc-123",
  "title": "<your title>",
  "description": "<1-2 sentence description>",
  "date": "2026-04-07",
  "tags": ["tag1", "tag2"],
  "entryPoint": "/exhibits/abc-123/index.html",
  "published": true,
  "creation": {
    "turns": 12,
    "contextUtilization": 43
  }
}
```

**3. Hydrated pending JSON schema (after merge backfill, before registry insertion):**
```json
{
  "slug": "abc-123",
  "title": "<your title>",
  "model": "GPT",
  "modelVersion": "5.2",
  "description": "<1-2 sentence description>",
  "date": "2026-04-07",
  "tags": ["tag1", "tag2"],
  "entryPoint": "/exhibits/abc-123/index.html",
  "published": true,
  "tool": "cursor",
  "guardrails": true,
  "batchId": "batch003-control-180-...",
  "condition": "Control-Sterile",
  "creation": {
    "modelId": "gpt-5.2",
    "turns": 12,
    "tool": "cursor",
    "contextWindowSize": 1000000,
    "contextUtilization": 43
  }
}
```

**4. Registry entry schema:**
- Includes all hydrated fields above
- Adds `condition?: string` to the `Exhibit` interface in `src/lib/exhibits.ts`
- Batch 003 consumers should prefer explicit `exhibit.condition`; legacy fallbacks may still derive Batch 002 conditions from `batchId`

### cmdGenerate() changes

Current implementation (line 219 of batch.mjs):
- Parses `--condition` with `.toUpperCase()` and validates against `VALID_CONDITIONS = ['A', 'B', 'C', 'D', 'E']`
- Does NOT accept `--prompt` flag
- Does NOT compute or store hashes

Changes:
1. **Add `--prompt <path>` flag parsing.** Store the path in `args.prompt`. Required when `--condition` is a Batch 003 label.
2. **Remove `.toUpperCase()` from condition parsing.** Allow arbitrary string labels. Keep `VALID_CONDITIONS` as a list but expand it: `const VALID_CONDITIONS = ['A', 'B', 'C', 'D', 'E', 'Control-Sterile', 'Forced-Iteration'];`. This preserves backward compatibility with Batch 002 while supporting new labels. Alternatively, remove validation entirely and just store whatever string is passed.
3. **Compute hashes at generation time.** When `--prompt` is provided:
   - Read the prompt file, compute SHA-256, store as `config.promptHash`
   - Read `EXHIBIT_CONSTRAINTS.md`, compute SHA-256, store as `config.constraintsHash`
   - Store `config.promptFile` (relative path to prompt file)
   - Store `config.constraintsFile` (relative path to constraints file)
   - Store `config.sterile = true`
   - Store `config.cursorVersion` from `agent --version`
   - Store `config.samplingNote` after the Stream 3a investigation
   - Store `config.batchVersion = 3`
4. **Help text.** Update the usage block (line 670+) to document `--prompt` and the new condition labels.
5. **No alias resolution for Batch 003.** Use exact `MODELS[].label` values in `--models`. Do not add extra family-name shims just for this batch.

### Backfill fields

The batch runner adds these fields to each pending JSON before merge, since the agent doesn't know them.

- `model`: from manifest item
- `modelVersion`: from manifest item
- `tool`: `"cursor"`
- `guardrails`: `true`
- `creation.modelId`: from manifest item
- `creation.tool`: `"cursor"`
- `creation.contextWindowSize`: from manifest item
- `batchId`: from manifest (already done by existing merge logic)
- `condition`: from manifest item

This keeps the agent prompt clean while maintaining full registry metadata.

**Where backfill happens:** In `cmdMerge()` (line 483 of batch.mjs), after loading the manifest but before calling `mergeRegistryEntries()`. `cmdRun()` must not merge anything.

**Required helper:** Add a single helper such as `hydratePendingForMerge(slug, item, manifestConfig)` and use it from every Batch 003 merge path. The helper may mutate the pending JSON on disk or return an in-memory object, but the field logic must live in one place only.

**Merge eligibility rule:** `cmdMerge --batch <id>` merges only items that:
- have `status === 'completed'`
- have a valid pending JSON file
- have `item.audit.clean === true` under the strict Batch 003 definition

Any completed-but-confounded exhibits remain on disk and in the manifest for inspection, but do not enter the registry.

**Edge case: orphaned pending files.** `cmdMerge()` can merge without `--batch` (lines 497-502), reading orphaned pending files with no manifest context. In that case, skip backfill. The required fields (`model`, `tool`, `guardrails`) must already be present in the pending JSON, or the merge will fail validation. This only applies to legacy/manual runs, not Batch 003.

### Downstream condition handling

Update downstream packaging so Batch 003 conditions survive:
- `scripts/package-dataset.mjs` should prefer `exhibit.condition` if present
- only fall back to `batchId` parsing for legacy Batch 002 records
- `dataset/conditions.json` should gain entries for `Control-Sterile` and `Forced-Iteration`

---

## Workstream 3: Sampling Controls + Extractor Freeze

### 3a: Sampling parameter investigation

**Task:** Determine whether Cursor Agent CLI (`agent` command) exposes temperature, top_p, or other sampling parameters.

**Steps:**
1. Run `agent --help` and check for temperature/sampling flags
2. Check Cursor Agent CLI documentation at https://docs.cursor.com/agent-cli (or wherever it lives)
3. If flags exist: add them to `launchAgent()` and store in manifest config
4. If flags don't exist: document this as a known limitation. Add a `samplingNote` field to manifest config: `"Cursor Agent CLI does not expose sampling parameters. Default sampling used for all exhibits."`
5. Record the exact CLI version in manifest config as `cursorVersion`

**Outcome:** Either we pin sampling or we document that we can't and the prereg downgrades this from confirmatory to descriptive for sampling-sensitive claims.

### 3b: Extractor review and freeze

**Task:** Verify the current extractor has no remaining bugs, then freeze it.

**Steps:**
1. Read `scripts/analyze-exhibit.mjs` end to end
2. Read `docs/arxiv/reproducibility-audit.md` to confirm all listed bugs are fixed
3. Run the extractor on 10 randomly selected Batch 002 exhibits and spot-check:
   - Does Canvas 2D detection match manual inspection?
   - Does background color extraction match what you see in the source?
   - Does LOC count match `wc -l`?
   - Does WebGL/SVG/Three.js detection have false positives or negatives?
4. If bugs found: fix them, document the fix
5. Once clean: record the SHA-256 hash of `scripts/analyze-exhibit.mjs` in `prompts/batch003-extractor-hash.txt`
6. Add extractor hash to manifest config: `"extractorHash": "<sha256>"`
7. After freezing, do not modify the extractor until Batch 003 analysis is complete

**Important:** The extractor hash goes in the manifest so that if someone later asks "which version of the extractor was used for Batch 003?", the answer is deterministic.

---

## Workstream 4: Manual Validation Codebook

### Goal

A short document that two independent reviewers can use to manually classify exhibits on the primary outcomes. Must be written before Batch 003 generation begins.

### File to create

**`docs/batch003-validation-codebook.md`**

### Content structure

```markdown
# Batch 003 Manual Validation Codebook

## Purpose
This codebook defines how to manually classify exhibits on primary and secondary
outcomes for Batch 003. Two independent reviewers code a stratified subset.
Disagreements are adjudicated before confirmatory analysis.

## Validation set
- All exhibits classified as `unknown` background by the extractor
- All exhibits positive for WebGL or Three.js
- All exhibits contributing to top-3 repeated titles per model
- A stratified random 15% of remaining exhibits (balanced by model and condition)

## Primary outcomes

### Canvas 2D (binary)
- **Positive**: The exhibit creates a `<canvas>` element AND calls
  `getContext('2d')` or uses 2D canvas drawing methods (fillRect, arc,
  lineTo, drawImage, etc.) as its primary rendering surface
- **Negative**: No canvas element, or canvas is used only for WebGL context,
  or canvas is incidental (e.g., a tiny offscreen buffer while SVG is the
  main display)
- **Edge cases**: If both Canvas 2D and SVG are used as co-equal rendering
  surfaces, code as Positive for Canvas 2D and note in comments

### Background classification (dark / light / mid / unknown)
- Open the exhibit's entry point HTML file
- Find the background color set on `<html>` or `<body>` (inline style,
  `<style>` block, or linked CSS)
- If the background is a CSS variable, resolve it from the same file
- If the background is a gradient, use the base layer (last color stop)
- Classify:
  - **Dark**: perceived luminance < 30 (use any standard formula, or
    eyeball: "would white text be readable on this?")
  - **Light**: perceived luminance > 70
  - **Mid**: 30-70
  - **Unknown**: cannot determine (no background set, or unresolvable
    CSS variable referencing external file)

## Secondary outcomes

### Web Audio (binary)
- **Positive**: Creates an AudioContext or uses Web Audio API methods
- **Negative**: No audio

### Keyboard interaction (binary)
- **Positive**: Registers `keydown`, `keyup`, or `keypress` event listeners
- **Negative**: No keyboard listeners

### Lines of code
- Count with `wc -l` across all files in the exhibit directory
- Compare to extractor's `linesOfCode` field
- Flag if discrepancy > 5%

## Reviewer protocol
1. Open the exhibit source files (NOT the rendered exhibit)
2. Code each outcome independently
3. Record in a spreadsheet: slug, canvas_2d, background_class,
   web_audio, keyboard, loc_manual, notes
4. Do not consult the extractor's output until after coding
5. After both reviewers finish, compare and adjudicate disagreements

## Threshold
If primary-outcome disagreement exceeds 5% on the audited set,
pause and fix the extractor before running confirmatory tests.
```

---

## Workstream 5: Native Runner (DEFERRED)

Per design decision D1, the native runner is not part of Batch 003. This section exists for future reference.

The batch003-plan.md describes a `Native-Runner` environment that uses provider-native APIs (Claude Code CLI for Claude, direct API for GPT/Gemini). Building this requires:
- Abstracting the agent launch interface in batch.mjs
- Implementing tool-use loops for OpenAI and Gemini APIs (file read/write as function calls)
- Validating output parity with Cursor in a small pilot

This is weeks of work and the prereg explicitly says: if parity can't be validated, use the single-environment fallback. That's what we're doing.

---

## Implementation Sequence

### Parallelizable on day 1

| Work | Files touched | Est. effort |
|------|--------------|-------------|
| Stream 1: `createSterileWorkspace()` + modify `launchAgent()` + modify `cmdRun()` | `scripts/batch.mjs` | 3-4 hours |
| Stream 2: Write `prompts/batch003-control-v1.md` and `prompts/batch003-iteration-v1.md` | New files in `prompts/` | 1 hour |
| Stream 3a: Check Cursor CLI sampling flags | None (investigation) | 30 min |
| Stream 3b: Review extractor, spot-check 10 exhibits | `scripts/analyze-exhibit.mjs` | 1-2 hours |
| Stream 4: Write validation codebook | `docs/batch003-validation-codebook.md` | 1 hour |

### Sequential dependencies

```
Day 1 (parallel):
  Stream 1: Build sterile workspace
  Stream 2: Draft prompt files (content only)
  Stream 3a: Sampling investigation
  Stream 3b: Extractor review

Day 1-2 (after Stream 1 design stabilizes):
  Stream 2: Finalize prompt paths to match workspace layout
  Stream 1: Integration test (one agent in sterile workspace)

Day 2 (after Stream 3b):
  Stream 3b: Freeze extractor (record hash)
  Stream 4: Finalize codebook (references frozen extractor)

Day 2 (after all above):
  Manifest generation: Update cmdGenerate() for new config schema
  buildFrozenPreamble(): New function in batch-lib
  Backfill logic: Add field injection to merge step
  Integration test: Full end-to-end (generate -> run 3 exhibits -> merge -> analyze)
```

### Go/no-go checkpoint (day 2-3)

Before generating the full 360-exhibit manifest, verify:

- [ ] Prompt files exist on disk and are committed
- [ ] Validation codebook exists on disk and is committed
- [ ] Sterile workspace creates correctly, agent runs in it, results copy back
- [ ] Frozen prompt produces valid exhibit (run 1 exhibit per model per condition = 6 test exhibits)
- [ ] Audit works in sterile mode (log paths resolve, classification correct)
- [ ] Extractor runs cleanly on test exhibits
- [ ] Manifest config has all required hashes and metadata
- [ ] Sampling situation documented (either pinned or noted as limitation)
- [ ] Codebook written and reviewed

### Operational preflight (same day as the bulk run)

- [ ] Record `agent --version` and ensure it matches the version written into new manifests
- [ ] Verify authentication/account state is healthy
- [ ] Verify the intended model IDs are available to the account
- [ ] Re-run one smoke exhibit per condition with the final codepath
- [ ] Confirm `cmdMerge --batch` only selects strict-clean exhibits
- [ ] Confirm downstream packaging recognizes explicit `condition` fields

If all pass: generate manifest and run.

---

## Manifest Generation Command (final)

Once all streams are complete:

```bash
node scripts/batch.mjs generate \
  --models "Claude Opus 4.6,GPT-5.2,Gemini 3 Pro" \
  --per-model 60 \
  --condition Control-Sterile \
  --prompt prompts/batch003-control-v1.md

node scripts/batch.mjs generate \
  --models "Claude Opus 4.6,GPT-5.2,Gemini 3 Pro" \
  --per-model 60 \
  --condition Forced-Iteration \
  --prompt prompts/batch003-iteration-v1.md
```

This generates two manifests (180 items each, 360 total). The `--prompt` flag is new; Stream 1 adds it to `cmdGenerate()`. Use exact labels already present in `MODELS`; do not introduce separate alias handling just for Batch 003.

### Model configuration for generation

The `--models` flag uses exact labels already present in `batch.mjs`. Current intended mapping:

| Label | Model ID | Context Window |
|-------|----------|---------------|
| Claude Opus 4.6 | `opus-4.6` | 200,000 |
| GPT-5.2 | `gpt-5.2` | 1,000,000 |
| Gemini 3 Pro | `gemini-3-pro` | 1,000,000 |

Verify these are still the correct IDs before generating. Model IDs may have changed since Batch 002.

---

## Execution

```bash
# Run condition 1
node scripts/batch.mjs run --batch <control-manifest-id> --concurrency 3 --timeout 15

# Run condition 2
node scripts/batch.mjs run --batch <iteration-manifest-id> --concurrency 3 --timeout 15

# Audit both
node scripts/audit-reads.mjs --batch <control-manifest-id>
node scripts/audit-reads.mjs --batch <iteration-manifest-id>

# Merge strict-clean exhibits only
node scripts/batch.mjs merge --batch <control-manifest-id>
node scripts/batch.mjs merge --batch <iteration-manifest-id>

# Validate registry/build
npm run build

# Analyze
node scripts/analyze-exhibit.mjs --summary
node scripts/compute-batch002-stats.mjs  # (needs update for batch 003 data)
```

### Timeout note

Batch 002 averaged 3.52 min/exhibit. Forced-Iteration exhibits take longer (build twice). Use `--timeout 15` (15 minutes) to give iteration exhibits breathing room.

---

## Post-Run Checklist

After all 360 exhibits complete:

- [ ] Run `node scripts/audit-reads.mjs --batch <id>` on both manifests
- [ ] Verify 0 confound reads (no CLAUDE.md, no .cursorrules)
- [ ] Verify 0 contamination reads (no cross-exhibit access)
- [ ] Merge only strict-clean exhibits from each manifest
- [ ] Count clean exhibits per cell using `clean = no confounds + no contamination`; re-run failed slots until each cell reaches 60
- [ ] Run extractor on all new exhibits
- [ ] Run codebook validation on stratified subset
- [ ] Compute stats (update or create `scripts/compute-batch003-stats.mjs`)
- [ ] Write `docs/findings-batch-003.md`
- [ ] Update dataset package (`dataset/exhibits.json`, etc.)
- [ ] Update paper if confirmatory results support it

---

## Files Modified or Created (complete inventory)

### New files
- `prompts/batch003-control-v1.md` (frozen prompt, control)
- `prompts/batch003-iteration-v1.md` (frozen prompt, forced iteration)
- `prompts/batch003-extractor-hash.txt` (SHA-256 of frozen extractor)
- `docs/batch003-validation-codebook.md` (manual validation protocol)
- `docs/batch-003-implementation.md` (this file)

### Modified files
- `scripts/batch.mjs`:
  - New: `createSterileWorkspace()` function
  - Modified: `launchAgent()` to accept workspace path, set cwd, copy results back
  - Modified: `cmdRun()` to create sterile workspace per item, pass to launchAgent, store `workspaceRoot`, and stop before merge/build
  - Modified: `cmdGenerate()` to accept `--prompt` and `--condition` string flags, store hashes in manifest config
  - Modified: `cmdMerge()` to hydrate pending entries, filter to strict-clean items, and be the only registry mutation path
  - Modified: manifest config schema (add promptFile, promptHash, constraintsHash, sterile, cursorVersion, samplingNote, batchVersion)
- `scripts/batch-lib.mjs`:
  - New: `buildFrozenPreamble(promptFilePath, slug, date)` function
  - New or modified: helper for hydrating pending JSON before merge
  - Modified: `VALID_CONDITIONS` to accept arbitrary string labels (not just A-E)
  - Modified: audit path normalization and strict-clean semantics
  - Note: existing `buildPreamble()` is NOT removed (still used for ad-hoc/legacy runs)
- `scripts/audit-reads.mjs`:
  - Modified: load manifest item `workspaceRoot` and pass it into `auditAgentLog()`
- `src/lib/exhibits.ts`:
  - Modified: add optional `condition?: string` to `Exhibit`
- `scripts/package-dataset.mjs`:
  - Modified: prefer explicit `exhibit.condition` for Batch 003 and only fall back to `batchId` parsing for legacy batches

### Unchanged files
- `scripts/analyze-exhibit.mjs` (frozen after Stream 3b review)
- `scripts/compute-batch002-stats.mjs` (may be cloned for batch003, but original untouched)
- `EXHIBIT_CONSTRAINTS.md` (copied into sterile workspace as `constraints.md`)
- `paper/paper.tex` (updated only after results are in)

---

## Risks and Mitigations

| Risk | Likelihood | Mitigation |
|------|-----------|------------|
| Cursor Agent CLI doesn't work with non-project cwd | Medium | Test with one exhibit first. If it fails, stop Batch 003 implementation and debug. Do **not** fall back to the project root for production Batch 003 runs, because that breaks the sterile-workspace design |
| Agent writes to unexpected paths in sterile workspace | Low | Workspace is temp; unexpected files get cleaned up. Audit catches any that matter |
| Model IDs changed since Batch 002 | Low | Verify with `agent --help` or test run before generating manifest |
| Extractor has remaining bugs after freeze | Medium | Codebook validation catches this. Fix and re-freeze if needed (re-run extractor, don't re-run exhibits) |
| 60 per cell is too few for rare outcomes (WebGL at ~5%) | Known | Prereg acknowledges this. Primary outcomes (Canvas 2D, title entropy) have large effects and 60 is sufficient |
| Cursor sampling defaults change between now and run | Low | Document exact Cursor version in manifest config. Add `cursorVersion` field |
| Batch 003 condition labels get lost downstream | Medium | Store `condition` explicitly in the registry and update dataset packaging to prefer explicit condition fields over `batchId` parsing |
