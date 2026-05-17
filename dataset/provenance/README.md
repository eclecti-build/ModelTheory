# Provenance Package

This directory documents the provenance chain for the Model Theory dataset, enabling traceability from any dataset record back to its source materials.

## Contents

| File | Description |
|---|---|
| `README.md` | This file. Overview of the provenance package. |
| `batch-001-summary.md` | Batch 001 provenance: manifests, models, completion rate, confounds, audit results. |
| `batch-002-summary.md` | Batch 002 provenance: manifests, per-condition breakdown, audit results, flagged violations. |
| `batch-003-summary.md` | Batch 003 sterile-replication provenance: cells, failures, strict-clean audits, and rejected exhibit policy. |
| `batch-003-iteration-phenotypes.md` | Qualitative summary of forced-iteration critique styles observed in Batch 003. |
| `known-limitations.md` | Honest accounting of all known confounds, limitations, and methodological caveats. |

## Tracing a Record

To trace a dataset record back to its source:

1. **Find the record** in `exhibits.json` by `slug`.
2. **Identify the batch** via `batchGroup` (`batch-001`, `batch-002`, `batch-003`, `original`, or `mixed`).
3. **Find the manifest** in `.batch/` using the `batchId` field (e.g., `multi-condA-150-20260228-bda.json`). The manifest contains the item's `slug`, `model`, `condition`, `preambleHash`, `logFile` path, and `audit` results.
4. **Find the prompt** via the `preambleHash` field. Saved preambles are in `.batch/preambles/<slug>.md`. The prompt templates in `dataset/prompts/` document the condition-specific structure.
5. **Find the agent log** via the `logFile` field. Logs are in `.batch/logs/<batchId>/<slug>.log` (NDJSON format, Cursor Agent `stream-json`).
6. **Find the audit** either inline in the manifest item's `audit` field (Batch 002 and Batch 003) or in `.batch/audit/<batchId>/<slug>.json` (Batch 001 legacy audits).

## Agent Execution Logs

Full agent logs total approximately 242 MB and are stored in `.batch/logs/`. They are not included in the Hugging Face dataset package due to size. The logs are:

- Intended to be archived separately on Zenodo or an equivalent long-term archive before formal release
- Available on request from the repository maintainer
- In NDJSON format (one JSON object per line)
- Each line is a Cursor Agent tool call record with timestamps, tool type, arguments, and results

The logs can be re-audited at any time using the `auditAgentLog()` function in `scripts/batch-lib.mjs`.

## Provenance Quality by Batch

| Aspect | Batch 001 | Batch 002 | Batch 003 |
|---|---|---|---|
| Manifests | Yes (legacy manifests) | Yes (5 files, 750 items) | Yes (sterile manifests, 353 generated items) |
| Prompt hashes | No (added later) | Yes (SHA-256 per item) | Yes (frozen template hash and per-item prompt hash) |
| Saved preambles | No | Yes (`.batch/preambles/`) | Yes, with sterile prompt templates in `prompts/` |
| Condition tracking | N/A (single condition) | Yes (A-E per item) | Yes (`Control-Sterile`, `Forced-Iteration`) |
| Inline audit results | No | Yes (per manifest item) | Yes (strict-clean sterile audit per item) |
| Separate audit files | Yes (`.batch/audit/`) | Also available | Inline manifest audit is canonical |
| Agent logs | Yes (`.batch/logs/`) | Yes (`.batch/logs/`) | Yes (`.batch/logs/`), archived separately |
| Environment confound | CLAUDE.md present (91.2% read it) | CLAUDE.md eliminated by temporary rename | Fully sterile temp workspace, no gallery shell or registry visible |

Batch 003 has the strongest provenance controls because agents ran in sterile temporary workspaces and the manifest records strict-clean audit results. Batch 002 has complete prompt and condition metadata. Batch 001 is still auditable via separate audit files and raw logs, but lacks the structured per-item metadata added later.
