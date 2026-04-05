# Batch 001 Provenance

## Overview

Batch 001 was the baseline batch: all agents received the same prompt (functionally equivalent to Condition A) with complete creative freedom and no experimental manipulation. The batch ran on 2026-02-25 using the Cursor Agent CLI in headless mode.

## Manifests

Batch 001 used 14 manifest files in `.batch/`, reflecting the incremental way runs were added:

| Manifest | Model | Items | Completed | Failed |
|---|---|---|---|---|
| `claudeopus46-48-20260225-334.json` | Claude | 48 | 48 | 0 |
| `claudesonnet-49-20260225-fc6.json` | Claude | 49 | 49 | 0 |
| `gemini3flash-1-20260225-681.json` | Gemini | 1 | 1 | 0 |
| `gemini3flash-1-20260225-bc7.json` | Gemini | 1 | 1 | 0 |
| `gemini3flash-1-20260225-cc0.json` | Gemini | 1 | 1 | 0 |
| `gemini3flash-46-20260225-995.json` | Gemini | 46 | 46 | 0 |
| `gemini3pro-47-20260225-2c0.json` | Gemini | 47 | 47 | 0 |
| `gpt52-50-20260225-c21.json` | GPT | 50 | 50 | 0 |
| `gpt53codex-1-20260225-679.json` | GPT | 1 | 1 | 0 |
| `gpt53codex-1-20260225-aa4.json` | GPT | 1 | 1 | 0 |
| `gpt53codex-44-20260225-b7b.json` | GPT | 44 | 44 | 0 |
| `grok-50-20260225-765.json` | Grok | 50 | 50 | 0 |
| `kimik25-20-20260225-aa5.json` | Kimi | 20 | 19 | 1 |
| `kimik25-30-20260225-5e3.json` | Kimi | 30 | 30 | 0 |

**Totals:** 389 items, 388 completed, 1 failed (Kimi).

## Model Breakdown

| Model Family | Versions | Count |
|---|---|---|
| Claude | Opus 4.6 (48), Sonnet 4.6 (49) | 97 |
| Gemini | 3 Flash (49), 3 Pro (47) | 96 |
| GPT | 5.3 Codex (46), 5.2 (50) | 96 |
| Grok | 3 | 50 |
| Kimi | K2.5 | 50 |

Note: the findings document reports 407 exhibits. That count includes 18 pre-batch originals and 1 orphaned entry that were later cleaned up. The formal Batch 001 corpus is 388 exhibits.

## Prompt

Batch 001 used an earlier version of the preamble that:

- Referenced `CLAUDE.md` instead of `EXHIBIT_CONSTRAINTS.md`
- Instructed agents to edit `src/lib/exhibits.ts` directly (not deferred pending JSON)
- Did not include the headless-mode shell-tool warning (added after observing agent timeouts)
- Did not assign a condition label

The Batch 001 preamble text is preserved in `AGENT_PROMPT_PREAMBLE.md` in the repository root. It is functionally equivalent to Condition A (creative freedom language, technology list) but differs in the specific file references and workflow steps.

## Known Confound: CLAUDE.md Exposure

The `CLAUDE.md` file was present during Batch 001 execution and contained:

- Gallery design system colors (`#050510`, `#0a0a15`, etc.)
- Font names (Geist Sans, Geist Mono)
- The phrase "dark, minimal, gallery/museum aesthetic"
- Creative isolation rules (which agents were supposed to follow)
- The full `Exhibit` interface and registry format

91.2% of Batch 001 agents (354 out of 388 audited via separate audit files) read `CLAUDE.md`. This file was the only confound file detected. The exposure likely inflated background color convergence. It does not explain technology convergence, title repetition, or thematic attractors, since none of those appear in `CLAUDE.md`.

This confound was eliminated in Batch 002 by temporarily renaming the file during execution.

## Audit Results

Batch 001 audits were performed retroactively using `auditAgentLog()` and stored in `.batch/audit/<batchId>/<slug>.json`. Results for 412 items (includes pre-batch and pilot items audited in the same pass):

| Classification | Count |
|---|---|
| Clean (no confound, no contamination) | 364 |
| Had confound reads (CLAUDE.md) | 354 |
| Had contamination (read other exhibits) | 33 |

The 33 contamination cases involve agents reading other exhibits' files in `public/exhibits/` or reading deeper into `src/lib/exhibits.ts` than the type definition. These are classified as contamination but the practical impact is minimal: the agents saw file listings or registry entries, not the creative content of other exhibits.

## Manifest Metadata

Batch 001 manifest items include:

- `slug`, `model`, `modelVersion`, `modelId`, `contextWindow`
- `status` (completed/failed), `startedAt`, `completedAt`
- `logFile` (path to agent log)

They do **not** include `preambleHash`, `condition`, or inline `audit` fields. These were added to the pipeline for Batch 002.
