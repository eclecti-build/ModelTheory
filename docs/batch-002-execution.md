# Batch 002 Execution Plan

## Overview

750-exhibit prompt ablation experiment. 5 conditions x 3 models x 50 per cell. Tests whether AI creative convergence (Canvas 2D, dark backgrounds, title repetition) is prompt-driven or model-intrinsic. All runs have CLAUDE.md hidden automatically. Batch 001 (407 exhibits with CLAUDE.md confound) serves as historical comparison.

## Experiment Conditions

| ID | Name | Preamble Change | Research Question |
|----|------|-----------------|-------------------|
| **A** | Control | Current `buildPreamble()` output unchanged. Shuffled tech list, creative freedom language. | Clean baseline without CLAUDE.md confound. Direct comparison to Batch 001. |
| **B** | Stripped | No tech list (single line mentioning APIs), no "creative freedom" language. Bare minimum to produce a working exhibit. | Does ANY prompt guidance drive convergence? What happens with minimal instruction? |
| **C** | Anti-Default | Standard preamble + explicit instruction: do NOT use Canvas 2D or dark backgrounds. | Can models escape their default aesthetic attractor when told to? |
| **D** | Expanded Awareness | Shuffled tech+description pairs. Each technology gets a rich description making it sound appealing. | Does awareness of alternatives break Canvas 2D dominance (78.6% in Batch 001)? |
| **E** | Forced Iteration | Standard preamble + mandatory self-critique and rebuild-from-scratch after v1. | Can single-session iteration match multi-session exhibit quality? |

## Models (3)

```
Claude Opus 4.6    (opus-4.6,       200k ctx)
GPT-5.2            (gpt-5.2,        1M ctx)
Gemini 3 Pro       (gemini-3-pro,   1M ctx)
```

Three models chosen for cross-family comparison with high sample count (50 per cell) for statistical power. All three were in Batch 001, enabling direct before/after comparison.

## Implementation Status

All code changes are complete:

- `buildPreamble()` in `scripts/batch-lib.mjs` handles conditions A-E
- `--condition` flag added to `generate` command in `scripts/batch.mjs`
- Condition stored per manifest item and in `manifest.config`
- CLAUDE.md auto-hidden during runs (try/finally in `cmdRun()`)
- Post-run audit classifies every file read per agent
- Tech list Fisher-Yates shuffled per exhibit (conditions A, C, E use standard list; D shuffles expanded descriptions)
- 27 existing unit tests pass

## Manifest Generation

```bash
node scripts/batch.mjs generate --models "Claude Opus 4.6,GPT-5.2,Gemini 3 Pro" --per-model 50 --condition A
node scripts/batch.mjs generate --models "Claude Opus 4.6,GPT-5.2,Gemini 3 Pro" --per-model 50 --condition B
node scripts/batch.mjs generate --models "Claude Opus 4.6,GPT-5.2,Gemini 3 Pro" --per-model 50 --condition C
node scripts/batch.mjs generate --models "Claude Opus 4.6,GPT-5.2,Gemini 3 Pro" --per-model 50 --condition D
node scripts/batch.mjs generate --models "Claude Opus 4.6,GPT-5.2,Gemini 3 Pro" --per-model 50 --condition E
```

Produces 5 manifests, 150 items each, 750 total. Batch IDs will look like `multi-condA-150-20260228-abc`.

## Execution Sequence

Run one batch at a time. The pipeline hides CLAUDE.md during execution, so overlapping runs would conflict.

### Phase 1: Condition A (highest priority)

```bash
node scripts/batch.mjs run --batch <A-batchId> --concurrency 5 --timeout 10
```

Run A first. It's the clean baseline (same prompt as Batch 001, minus CLAUDE.md confound). If budget runs out, A alone is publishable as a direct before/after comparison.

After completion:
```bash
node scripts/batch.mjs status --batch <A-batchId>
node scripts/batch.mjs retry --batch <A-batchId> --concurrency 5
```

Retry 2-3 times until failures stabilize. Some models consistently fail; that's expected.

### Phase 2: Conditions B, C, D

```bash
node scripts/batch.mjs run --batch <B-batchId> --concurrency 5 --timeout 10
node scripts/batch.mjs run --batch <C-batchId> --concurrency 5 --timeout 10
node scripts/batch.mjs run --batch <D-batchId> --concurrency 5 --timeout 10
```

Retry failures for each before moving to the next.

### Phase 3: Condition E

```bash
node scripts/batch.mjs run --batch <E-batchId> --concurrency 5 --timeout 20
```

Condition E gets `--timeout 20` because agents must build v1, self-critique, delete, and rebuild v2.

### Phase 4: Final verification

```bash
node scripts/batch.mjs status
npm run build
```

## What the Pipeline Handles Automatically

Each `run` command does all of this without intervention:

1. Hides CLAUDE.md (renamed to `.CLAUDE.md.batch-backup`, restored in finally block)
2. Generates condition-specific preambles per agent (stored at `.batch/preambles/<slug>.md`)
3. Computes and stores preamble SHA-256 hash per item
4. Spawns parallel agents via Cursor `agent` CLI
5. Audits each agent's log for isolation violations (allowed/confound/contamination/neutral)
6. Stores audit results in manifest (`item.audit`)
7. Merges completed exhibits into `src/lib/exhibits.ts`
8. Runs `npm run build` to validate

## Recovery

- **CLAUDE.md not restored:** Check for `.CLAUDE.md.batch-backup` in project root. Rename it back.
- **Stale backup:** The pipeline auto-detects and recovers stale backups from crashed runs.
- **Agent hangs:** Timeout kills them. They show as failed. Use `retry`.
- **Build fails after merge:** Bad pending JSON. Check error, fix the JSON in `.batch/pending/`, re-run merge.
- **Isolation violations:** Flagged as `audit.clean: false` in manifest. Keep the exhibit but note it for analysis.

## Key Metrics (Cross-Condition Comparison)

| Metric | Source | What It Reveals |
|--------|--------|----------------|
| Canvas 2D % | analysis JSON | Does C/D break the 78.6% Batch 001 dominance? |
| Background color distribution | analysis JSON | Does removing CLAUDE.md eliminate #050510 convergence? |
| Title entropy (Shannon) | registry titles by model+condition | Does diversity increase under B/C/D? |
| LOC mean/median | analysis JSON | Does E (forced iteration) produce more ambitious code? |
| WebGL/SVG/Audio adoption % | analysis JSON | Does D shift the tech distribution? |
| Anti-default compliance | Condition C exhibits using Canvas 2D anyway | How strong is the attractor? |
| Stripped convergence | Condition B tech/theme choices | Does minimal prompting still converge? |

## Timing Estimates

At concurrency 5 with 150 items per batch:
- Conditions A-D: ~30 rounds x 10min timeout = ~5 hours max each (actual closer to 2-3 hours; most agents finish in 2-5min)
- Condition E: ~30 rounds x 20min timeout = ~10 hours max
- Total worst case: ~30 hours. Realistic: ~15-20 hours.

## Key Files

- `scripts/batch.mjs` - CLI entry point (generate/run/merge/status/retry/reset)
- `scripts/batch-lib.mjs` - Core logic (condition-aware preamble builder, pool, audit, merge)
- `EXHIBIT_CONSTRAINTS.md` - Aesthetic-free technical constraints (what agents see)
- `.batch/<batchId>.json` - Manifest per batch (items, status, audit results)
- `.batch/logs/<batchId>/<slug>.log` - Agent logs (NDJSON format)
- `.batch/preambles/<slug>.md` - Generated preamble per agent
- `.batch/pending/<slug>.json` - Agent output metadata (merged into registry)
- `src/lib/exhibits.ts` - Exhibit registry (auto-merged by pipeline)
- `docs/batch-002-prework.md` - Pre-work specification (audit infrastructure, CLAUDE.md handling)
- `docs/findings-batch-001.md` - Batch 001 results (baseline for comparison)
