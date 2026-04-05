# Provenance Package

This directory documents the provenance chain for the Model Theory dataset, enabling traceability from any dataset record back to its source materials.

## Contents

| File | Description |
|---|---|
| `README.md` | This file. Overview of the provenance package. |
| `batch-001-summary.md` | Batch 001 provenance: manifests, models, completion rate, confounds, audit results. |
| `batch-002-summary.md` | Batch 002 provenance: manifests, per-condition breakdown, audit results, flagged violations. |
| `known-limitations.md` | Honest accounting of all known confounds, limitations, and methodological caveats. |

## Tracing a Record

To trace a dataset record back to its source:

1. **Find the record** in `exhibits.json` by `slug`.
2. **Identify the batch** via `batchGroup` (`batch-001`, `batch-002`, `original`, or `mixed`).
3. **Find the manifest** in `.batch/` using the `batchId` field (e.g., `multi-condA-150-20260228-bda.json`). The manifest contains the item's `slug`, `model`, `condition`, `preambleHash`, `logFile` path, and `audit` results.
4. **Find the prompt** via the `preambleHash` field. Saved preambles are in `.batch/preambles/<slug>.md`. The prompt templates in `dataset/prompts/` document the condition-specific structure.
5. **Find the agent log** via the `logFile` field. Logs are in `.batch/logs/<batchId>/<slug>.log` (NDJSON format, Cursor Agent `stream-json`).
6. **Find the audit** either inline in the manifest item's `audit` field (Batch 002) or in `.batch/audit/<batchId>/<slug>.json` (Batch 001).

## Agent Execution Logs

Full agent logs total approximately 242 MB and are stored in `.batch/logs/`. They are not included in the Hugging Face dataset package due to size. The logs are:

- Archived separately on Zenodo (see paper for DOI)
- Available on request from the repository maintainer
- In NDJSON format (one JSON object per line)
- Each line is a Cursor Agent tool call record with timestamps, tool type, arguments, and results

The logs can be re-audited at any time using the `auditAgentLog()` function in `scripts/batch-lib.mjs`.

## Provenance Quality by Batch

| Aspect | Batch 001 | Batch 002 |
|---|---|---|
| Manifests | Yes (14 files, 389 items) | Yes (5 files, 750 items) |
| Prompt hashes | No (added later) | Yes (SHA-256 per item) |
| Saved preambles | No | Yes (`.batch/preambles/`) |
| Condition tracking | N/A (single condition) | Yes (A-E per item) |
| Inline audit results | No | Yes (per manifest item) |
| Separate audit files | Yes (`.batch/audit/`) | Also available |
| Agent logs | Yes (`.batch/logs/`) | Yes (`.batch/logs/`) |
| CLAUDE.md confound | Present (91.2% read it) | Eliminated (temp rename) |

Batch 002 has strictly better provenance metadata. Batch 001 is still fully auditable via the separate audit files and raw logs, but lacks the structured per-item metadata that Batch 002 manifests provide.
