# Batch 002 Execution Plan

## Overview

512-exhibit prompt ablation experiment. 4 conditions x 8 models x 16 per cell. All runs have CLAUDE.md hidden (confound eliminated). Batch 001 (407 exhibits with CLAUDE.md confound) serves as the implicit control.

## Experiment Conditions

| ID | Name | Preamble Change | Research Question |
|----|------|-----------------|-------------------|
| **B** | Clean Baseline | Current `buildPreamble()` output, no modifications | Does removing the CLAUDE.md confound change color/aesthetic convergence? |
| **C** | Anti-Default | Inject: "Do NOT use Canvas 2D, dark backgrounds, or particle systems. These are the most common defaults. Choose something different." | Can models escape their default aesthetic attractor when told to? |
| **D** | Expanded Tech | Replace tech list: WebGL/SVG/Audio/Houdini/OffscreenCanvas emphasized, Canvas 2D labeled "overused" | Does framing alternatives break Canvas 2D dominance (78.6% in Batch 001)? |
| **E** | Forced Iteration | Append: "Build v1. Critically review it. Tear it down. Rebuild v2. Submit only v2." | Can single-session iteration match multi-session exhibit quality? |

## Models (8, same as Batch 001)

```
Claude Opus 4.6    (opus-4.6,         200k ctx)
Claude Sonnet 4.6  (sonnet-4.6,       200k ctx)
GPT-5.3 Codex      (gpt-5.3-codex,    1M ctx)
GPT-5.2            (gpt-5.2,          1M ctx)
Gemini 3 Pro       (gemini-3-pro,     1M ctx)
Gemini 3 Flash     (gemini-3-flash,   200k ctx)
Kimi K2.5          (kimi-k2.5,        131k ctx)
Grok               (grok,             131k ctx)
```

---

## Implementation Checklist

All code changes must be made before generating manifests.

### 1. Clean up test run artifacts

Delete the 8 pending entries from today's test run:

```bash
rm .batch/pending/*.json
```

### 2. Extend `scripts/batch-lib.mjs`

#### 2a. Add condition constants (after the existing exports, before `buildPreamble`)

```javascript
export const VALID_CONDITIONS = ['B', 'C', 'D', 'E'];

export const CONDITION_LABELS = {
  B: 'Clean Baseline',
  C: 'Anti-Default',
  D: 'Expanded Tech',
  E: 'Forced Iteration',
};
```

#### 2b. Modify `buildPreamble(item)` to be condition-aware

The function reads `item.condition` (defaults to `'B'` if absent for backward compat).

Three condition-specific blocks:

**Anti-default block (Condition C only)** - inserted after "What You're Building" paragraph, before tech list:

```
IMPORTANT CREATIVE CONSTRAINT:
Do NOT use Canvas 2D, dark backgrounds (#000000 through #1a1a2e range), or particle systems. These are the most common defaults among AI models. You must choose something different. Consider: WebGL shaders, SVG, Web Audio, CSS animations, generative typography, interactive narratives, data visualization, or anything else that is NOT a dark-background particle canvas.
```

**Expanded tech list (Condition D only)** - replaces the standard shuffled tech list:

```
WebGL / GLSL shaders (strongly recommended)
SVG + CSS filters
Web Audio API (oscillators, analyzers, spatial audio)
CSS Houdini paint worklets
Web Workers + OffscreenCanvas
Three.js (via CDN)
Canvas 2D (available but overused - consider alternatives)
WebAssembly
```

Still shuffled via Fisher-Yates, just with different item labels.

**Forced iteration block (Condition E only)** - appended after the JSON template, before "Writing Style":

```
## Forced Iteration Workflow

After completing your initial build (v1), you MUST do the following before finalizing:

1. **Critically review v1**: Read back your index.html. Ask yourself: what is generic about this? What would any AI model build? What is predictable?
2. **Tear it down**: Delete or substantially rewrite the core concept. Do not just tweak colors or add polish. Change the fundamental idea, the interaction model, or the technology.
3. **Rebuild as v2**: Build something that surprises even you. Submit only v2.
4. The final files in your exhibit directory should be v2, not v1.

This is not optional. The goal is to push past your first instinct.
```

#### 2c. Extend `buildRegistryBlock(data)` to output condition field

After the existing `batchId` output line, add:

```javascript
if (data.condition) {
  lines.push(`    condition: '${esc(data.condition)}',`);
}
```

#### 2d. Extend `mergeRegistryEntries()` to pass condition through

In the merge logic where `batchId` is injected into entry data, also inject condition:

```javascript
if (options?.condition) entryData.condition = options.condition;
```

### 3. Extend `scripts/batch.mjs`

#### 3a. Import new exports

Add `VALID_CONDITIONS` to the existing import from `./batch-lib.mjs`.

#### 3b. Modify `cmdGenerate()`

- Parse `--condition <B|C|D|E>` flag (default: `'B'`)
- Validate against `VALID_CONDITIONS`
- Store `condition` in each manifest item
- Store `condition` in `manifest.config`
- Encode condition in batchId: `b002<condition>-<modelTag>-<count>-<date>-<hex>`

#### 3c. Modify merge call in `cmdRun()`

Pass `condition` from `manifest.config.condition` alongside `batchId` in the merge options.

#### 3d. Update help text

Add `--condition` documentation to the generate command help.

### 4. Add `condition` to Exhibit type

In `src/lib/exhibits.ts`, add to the `Exhibit` interface:

```typescript
condition?: string;
```

### 5. Fix stale reference

In `AGENT_PROMPT_PREAMBLE.md`, change "Read `CLAUDE.md`" to "Read `EXHIBIT_CONSTRAINTS.md`".

### 6. Add tests

Add to `scripts/__tests__/batch.test.mjs`:

- Condition B is default when no condition specified
- Condition B produces standard preamble (no anti-default, no forced iteration)
- Condition C includes anti-default warning text
- Condition D includes "overused" and "strongly recommended" labels
- Condition E includes forced iteration workflow
- All conditions include slug, model info, shell warning
- Different conditions produce different preamble hashes
- `buildRegistryBlock` includes condition when present, omits when absent

### 7. Verify

```bash
npm test          # expect ~73 tests
npm run build     # clean build
npm run lint      # clean lint
```

---

## Manifest Generation

After all code changes pass tests:

```bash
node scripts/batch.mjs generate --models all --per-model 16 --condition B
node scripts/batch.mjs generate --models all --per-model 16 --condition C
node scripts/batch.mjs generate --models all --per-model 16 --condition D
node scripts/batch.mjs generate --models all --per-model 16 --condition E
```

Produces 4 manifests, 128 items each, 512 total.

## Execution Sequence

### Phase 1: Condition B (highest priority)

```bash
node scripts/batch.mjs run --batch <B-batchId> --concurrency 3 --timeout 10
```

Run B first. It's the most scientifically valuable (direct comparison to Batch 001 without confound). If budget runs out, B alone is publishable.

After completion:
```bash
node scripts/batch.mjs status --batch <B-batchId>
node scripts/audit-reads.mjs --batch <B-batchId> --verbose
```

Verify: 0 CLAUDE.md reads. Retry failures if needed.

### Phase 2: Conditions C, D, E

Run sequentially (one at a time) to avoid rate limit issues:

```bash
node scripts/batch.mjs run --batch <C-batchId> --concurrency 3 --timeout 10
node scripts/batch.mjs run --batch <D-batchId> --concurrency 3 --timeout 10
node scripts/batch.mjs run --batch <E-batchId> --concurrency 3 --timeout 15
```

Condition E gets 15-min timeout because agents must build, review, tear down, and rebuild.

### Phase 3: Merge and analyze

```bash
# Merge all conditions
node scripts/batch.mjs merge --batch <B-batchId>
node scripts/batch.mjs merge --batch <C-batchId>
node scripts/batch.mjs merge --batch <D-batchId>
node scripts/batch.mjs merge --batch <E-batchId>

# Audit
node scripts/audit-reads.mjs --all --verbose

# Analyze exhibits
node scripts/analyze-exhibit.mjs

# Build to verify
npm run build
```

## Key Metrics (Cross-Condition Comparison)

| Metric | Source | What It Reveals |
|--------|--------|----------------|
| Canvas 2D % | analysis JSON | Does C/D break the 78.6% Batch 001 dominance? |
| Background color distribution | analysis JSON | Does removing CLAUDE.md eliminate #050510 convergence? |
| Title entropy (Shannon) | registry titles by model+condition | Does diversity increase? |
| LOC mean/median | analysis JSON | Does E (forced iteration) produce more ambitious code? |
| WebGL/SVG/Audio adoption % | analysis JSON | Does D shift the tech distribution? |
| Anti-default compliance | Condition C exhibits using Canvas 2D anyway | How strong is the attractor? |
| Iteration compliance (E) | Agent logs showing file deletion/rewrite patterns | Did agents actually rebuild? |

## Estimated Timeline

- Implementation: ~1 hour
- Condition B run (128 exhibits, concurrency 3, 10 min timeout): ~7 hours worst case
- Conditions C+D+E (384 exhibits): ~20 hours worst case
- Analysis: ~1 hour
- Total: ~1-2 days of compute
