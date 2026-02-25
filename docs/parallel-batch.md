# Parallel Batch Pipeline

Architecture documentation for the concurrent agent execution system in `scripts/batch.mjs`.

## Why Deferred Merge

The previous sequential pipeline had agents write directly to `src/lib/exhibits.ts`. This worked because only one agent ran at a time. With concurrent execution, multiple agents writing to the same file causes last-write-wins corruption.

The fix: agents write isolated JSON files to `.batch/pending/<slug>.json`. The batch script merges them into the registry in a single atomic operation after all agents finish.

## Pending JSON Contract

Each agent writes one file: `.batch/pending/<slug>.json`

### Required Fields

| Field | Type | Description |
|-------|------|-------------|
| `slug` | string | Must match the filename |
| `title` | string | Display name |
| `model` | string | Model family (e.g. "Claude") |
| `description` | string | 1-2 sentences |
| `date` | string | ISO date (YYYY-MM-DD) |
| `entryPoint` | string | Absolute path from public/ |
| `published` | boolean | Usually `true` |
| `tool` | string | "cursor", "claude-code", etc. |
| `guardrails` | boolean | Whether isolation was enforced |

### Optional Fields

| Field | Type | Description |
|-------|------|-------------|
| `modelVersion` | string | Specific version |
| `tags` | string[] | Categorization tags |
| `thumbnail` | string | Path to thumbnail image |
| `creation` | object | Session metrics (modelId, turns, tool, contextWindowSize, contextUtilization) |

### Example

```json
{
  "slug": "abc-123",
  "title": "Neural Garden",
  "model": "Claude",
  "modelVersion": "Opus 4.6",
  "description": "An interactive particle ecosystem.",
  "date": "2026-02-25",
  "tags": ["interactive", "generative"],
  "entryPoint": "/exhibits/abc-123/index.html",
  "published": true,
  "tool": "cursor",
  "guardrails": true,
  "creation": {
    "modelId": "claude-opus-4-6",
    "turns": 12,
    "tool": "cursor",
    "contextWindowSize": 200000,
    "contextUtilization": 35
  }
}
```

### Validation

`verifyPendingEntry(slug, pendingDir)` checks:
1. File exists at `<pendingDir>/<slug>.json`
2. Content is valid JSON
3. All required fields are present and non-null
4. The `slug` field matches the filename

Returns `{ valid, data?, error? }`.

## Concurrency Model

### Pool Mechanics

`createPool(concurrency)` returns an async function that runs up to N tasks simultaneously.

- Workers pull from a shared index counter. This is safe because JavaScript is single-threaded: no `await` sits between the read and increment of the counter.
- Each worker loops until no tasks remain, then exits.
- Failed tasks do not kill the pool. The error is captured in the result array.
- Returns an array of `{ index, result?, error? }` in input order.

### Manifest Serialization

`createManifestWriter()` returns a queued write function that chains through a Promise. When multiple concurrent tasks update the manifest, their writes are serialized (first-in-first-out) so no interleaving occurs. This is safe because we're in a single Node.js process.

### Agent Output

In parallel mode, agent stdout/stderr is written only to per-item log files (not to the console). This prevents interleaved output from multiple agents. Status messages like `[start]` and `[done]` are still printed to the console.

## CLI Usage

### Running a Batch (Parallel)

```bash
node scripts/batch.mjs run --batch <batchId> --concurrency 5 --timeout 15
```

- `--concurrency N` (default: 3) controls how many agents run simultaneously.
- `--concurrency 1` gives sequential behavior.
- `--timeout` is per-exhibit, in minutes.

### Merging Pending Entries

After a batch run, `cmdRun` automatically merges completed entries. You can also merge manually:

```bash
# Merge all completed items from a specific batch
node scripts/batch.mjs merge --batch <batchId>

# Merge a single entry
node scripts/batch.mjs merge --slug abc-123

# Merge everything in .batch/pending/
node scripts/batch.mjs merge
```

### Manual Mode (next)

```bash
node scripts/batch.mjs next --batch <batchId>
# Agent runs...
node scripts/batch.mjs merge --slug <slug>
node scripts/batch.mjs next --batch <batchId>
```

## Error Handling and Retry

- A failed agent does not stop other running agents.
- Failed items are marked in the manifest with an error message and log file path.
- `retry` resets failed/stalled items to queued and re-runs the batch with the same concurrency settings.
- The registry merge skips any slugs that are already registered (idempotent), so re-running merge after a partial failure is safe.
- Invalid pending JSON files are reported as errors but do not block other entries from merging.

## Concurrency Rules

1. **Exhibit files are slug-isolated.** Each agent writes only to `public/exhibits/<slug>/`. No conflicts.
2. **Agents never touch `exhibits.ts`.** Registry writes are deferred to the batch script.
3. **Manifest writes are serialized.** The `createManifestWriter()` queue chains writes through a Promise. Safe because we're in a single Node.js process.
4. **The pool is bounded.** `--concurrency N` limits simultaneous agent processes.
5. **Registry merge is atomic.** One `readFileSync` + `writeFileSync` after all agents finish. No partial writes.
6. **Idempotent.** `mergeRegistryEntries()` skips slugs already in the registry. Safe to re-run.

## Backward Compatibility

- `--concurrency 1` gives sequential behavior (minus deferred registry, which is strictly better since it removes the agent-edits-exhibits.ts race condition entirely).
- `cmdNext()` (manual mode) still works. It now prints a `merge` command to run after the agent finishes.
- `cmdRetry()` inherits parallel behavior from `cmdRun()`.
- Existing manifests are fully compatible (no schema changes).
- `register-exhibit.mjs` is untouched (used by MCP/CLI paths, which remain interactive and sequential).

## File Layout

```
scripts/
  batch.mjs          # CLI entry point, subcommands, agent launcher
  batch-lib.mjs      # Pure/injectable functions (pool, merge, validation, preamble)
  __tests__/
    batch.test.mjs   # Unit tests for batch-lib functions
.batch/
  <batchId>.json     # Batch manifests
  pending/           # Pending exhibit JSON files (one per agent)
    <slug>.json
  preambles/         # Per-agent preamble markdown files
    <slug>.md
  logs/              # Per-agent log files
    <batchId>/
      <slug>.log
```
