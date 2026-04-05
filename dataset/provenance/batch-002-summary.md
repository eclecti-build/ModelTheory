# Batch 002 Provenance

## Overview

Batch 002 was a controlled prompt ablation study with a full factorial design: 3 models x 5 conditions x 50 exhibits per cell = 750 exhibits. It ran on 2026-02-28 using the Cursor Agent CLI in headless mode. The CLAUDE.md confound from Batch 001 was eliminated by temporarily renaming the file during execution.

## Manifests

Batch 002 used 5 manifest files, one per condition:

| Manifest | Condition | Items | Completed |
|---|---|---|---|
| `multi-condA-150-20260228-bda.json` | A (Control) | 150 | 150 |
| `multi-condB-150-20260228-ef2.json` | B (Stripped) | 150 | 150 |
| `multi-condC-150-20260228-f2f.json` | C (Anti-Default) | 150 | 150 |
| `multi-condD-150-20260228-dd2.json` | D (Expanded Awareness) | 150 | 150 |
| `multi-condE-150-20260228-49b.json` | E (Forced Iteration) | 150 | 150 |

**Totals:** 750 items, 750 completed, 0 failed.

## Model Breakdown

Each condition manifest contains exactly 50 exhibits per model:

| Model Family | Version | Per Condition | Total |
|---|---|---|---|
| Claude | Opus 4.6 | 50 | 250 |
| GPT | 5.2 | 50 | 250 |
| Gemini | 3 Pro | 50 | 250 |

Kimi and Grok were excluded from Batch 002 due to pipeline constraints and lower output quality in Batch 001.

## Prompt Hashes

All 750 items have a `preambleHash` field (SHA-256) in their manifest entries. Saved preamble files are stored in `.batch/preambles/<slug>.md`. The hash allows verification that the preamble text matches what was recorded.

Because the technology list is shuffled per exhibit (Fisher-Yates, unseeded `Math.random()`), every preamble within the same condition is structurally identical but has different technology ordering, producing a unique hash per exhibit.

## Audit Results

All 750 items were audited using `auditAgentLog()` with results stored inline in each manifest item's `audit` field.

### Summary

| Metric | Count |
|---|---|
| Total audited | 750 |
| Clean (no violations) | 720 |
| Flagged (at least one violation) | 30 |
| Confound reads (CLAUDE.md) | 0 |

### Audit Results by Condition

| Condition | Clean | Flagged | Flagged Models |
|---|---|---|---|
| A (Control) | 141 | 9 | GPT (3), Gemini (6) |
| B (Stripped) | 143 | 7 | GPT (4), Gemini (3) |
| C (Anti-Default) | 146 | 4 | Gemini (4) |
| D (Expanded Awareness) | 145 | 5 | GPT (2), Gemini (3) |
| E (Forced Iteration) | 145 | 5 | GPT (1), Gemini (4) |

### Flagged Violations by Model

| Model | Total Flagged | Across Conditions |
|---|---|---|
| Claude | 0 | (none) |
| GPT | 10 | A(3), B(4), D(2), E(1) |
| Gemini | 20 | A(6), B(3), C(4), D(3), E(4) |

### Nature of Violations

The 30 flagged violations fall into two categories:

1. **`src/lib/exhibits.ts` deep reads (20 cases):** Agents read the full exhibits registry file beyond the type definition header (first 62 lines). This was classified as contamination because it exposes other exhibits' titles and metadata. Primarily Gemini agents that read the file to understand the registry format.

2. **Other exhibit directory reads (10 cases):** Agents accessed files in another exhibit's `public/exhibits/` directory. This was typically directory listings rather than reading other exhibits' source code. Primarily GPT agents.

No agents read `CLAUDE.md` or any gallery shell source files. The confound elimination (temporary file rename) was fully effective.

## Manifest Metadata

Each Batch 002 manifest item includes:

- `slug`, `model`, `modelVersion`, `modelId`, `contextWindow`
- `condition` (A, B, C, D, or E)
- `preambleHash` (SHA-256 of the exact preamble text)
- `status`, `startedAt`, `completedAt`
- `logFile` (path to agent log)
- `audit` object with `totalReads`, `classifications`, `confoundFiles`, `violations`, `clean`

This is a strictly richer metadata set than Batch 001. Every item is fully traceable from dataset record to manifest entry to saved preamble to agent log to audit result.
