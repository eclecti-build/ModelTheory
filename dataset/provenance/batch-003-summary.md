# Batch 003 Provenance

## Overview

Batch 003 is the sterile replication study for the Model Theory project. It ran on 2026-04-12 using the Cursor Agent CLI in headless mode, with each agent invocation isolated in an empty temporary workspace (no CLAUDE.md, no gallery shell source, no existing exhibits, no visible exhibit registry). The design tests whether the convergence patterns observed in Batches 001 and 002 reproduce when agents have zero environmental cues about the gallery or about other models' work.

The design called for 3 models (Claude Opus 4.6, GPT 5.2, Gemini 3 Pro) x 2 conditions (Control-Sterile, Forced-Iteration) x 60 exhibits per cell = 360 target. Actual generation was 353 exhibits, with 7 GPT failures documented below. One of the 353 generated exhibits was audit-rejected for self-contamination, so the published count in `exhibits.json` is 352.

## Manifests

Batch 003 used 2 manifest files, one per condition:

| Manifest | Condition | Target | Generated | Published |
|---|---|---|---|---|
| `multi-condControl-Sterile-180-20260412-412.json` | Control-Sterile | 180 | 174 | 174 |
| `multi-condForced-Iteration-180-20260412-6c9.json` | Forced-Iteration | 180 | 179 | 178 |

**Totals:** 360 targeted, 353 generated, 352 published.

## Per-Cell Breakdown

Published counts in `dataset/exhibits.json`:

| Model | Control-Sterile | Forced-Iteration | Total |
|---|---|---|---|
| Claude Opus 4.6 | 60 | 60 | 120 |
| GPT 5.2 | 54 | 58 | 112 |
| Gemini 3 Pro | 60 | 60 | 120 |
| **Total** | **174** | **178** | **352** |

Generated N for statistics (including `q4z-hgl`): GPT Forced-Iteration = 59; total = 353.

## GPT Generation Failures

Seven GPT invocations failed during generation and produced no exhibit. All six failures in Control-Sterile plus one in Forced-Iteration:

| Slug | Condition |
|---|---|
| w77-98s | Control-Sterile |
| f80-th2 | Control-Sterile |
| mhs-pmk | Control-Sterile |
| 1wp-5a1 | Control-Sterile |
| 4po-5ms | Control-Sterile |
| kvl-5pb | Control-Sterile |
| nkf-4u6 | Forced-Iteration |

Claude and Gemini had no generation failures.

## Audit Results

All 353 generated exhibits were audited using `auditAgentLog()` with results stored inline in each manifest item's `audit` field. Every agent log was scanned for reads of CLAUDE.md, reads of gallery shell source files, reads of the exhibit registry, and reads of other exhibits' output directories.

### Summary

| Metric | Count |
|---|---|
| Total audited | 353 |
| Clean (no cross-contamination) | 353 |
| Read CLAUDE.md (confound) | 0 |
| Read gallery shell files | 0 |
| Read other exhibits | 0 |
| Self-read (own output directory) | 1 |

### The q4z-hgl self-contamination

One exhibit, `q4z-hgl` (GPT 5.2, Forced-Iteration), completed generation but was audit-rejected because the agent read files inside its own output directory during the rebuild step. The manifest marks it `completed`, so statistical analyses in `_batch003_statistics.json` include it (N=353 total, 179 Forced-Iteration). Because the registry entry was never committed, the exhibit is absent from `dataset/exhibits.json`, giving a published N of 352 (178 Forced-Iteration). This divergence is documented in the paper's Deviation 5 and in the website's Batch 003 findings footer.

Cross-contamination between agents was zero across the 352 published exhibits.

## Headline Findings

All tests computed from the 353 generated exhibits. See `statistics_batch003.json` for full details.

- **Canvas 2D, Control-Sterile:** 130/174 = 74.7%
- **Canvas 2D, Forced-Iteration:** 70/179 = 39.1% (pooled)
- **Condition x Canvas 2D (pooled):** chi2(1) = 45.55, p < 0.0001, V = 0.359
- **Model x Canvas 2D:** chi2(2) = 120.75, p < 0.0001, V = 0.585
- **Gemini Canvas 2D shift, CS to FI:** 90.0% to 25.0% (V = 0.657)
- **Dark-background convergence, Control-Sterile:** 99.4%
- **Claude title entropy, Control-Sterile:** 0.643 (vs 0.646 in Batch 002 ablation), confirming stable title fixation
- **Claude's sterile default title:** "Drift" (22/60 = 36.7% of Claude Control-Sterile), replacing "Erosion" and "Tidal Memory" from Batch 001
- **Gemini `#050510` use in sterile exhibits:** 31/60 = 51.7% (Claude and GPT: 0%), suggesting the hex value is in Gemini's training data

## Manifest Metadata

Each Batch 003 manifest item includes the same fields as Batch 002, plus condition labels in the Batch 003 vocabulary (`Control-Sterile`, `Forced-Iteration`) rather than A-E:

- `slug`, `model`, `modelVersion`, `modelId`, `contextWindow`
- `condition`
- `preambleHash` (SHA-256 of the exact preamble text)
- `status`, `startedAt`, `completedAt`
- `logFile` (path to agent log)
- `audit` object with `totalReads`, `classifications`, `confoundFiles`, `violations`, `clean`, and `strictClean`

The `strictClean` field is new in Batch 003 and flags self-read contamination separately from cross-contamination.
