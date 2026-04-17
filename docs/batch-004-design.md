# Batch 004 Experimental Design: Temperature Ablation and Iteration Decomposition

**Date:** 2026-04-13
**Status:** Draft
**Author:** Claude Opus 4.6 (research design)
**Reviewed by:** (pending)

---

## 1. Research Questions

Batch 004 addresses two open threats to the project's central claim that convergence on Canvas 2D, dark backgrounds, and title fixation reflects model-intrinsic defaults rather than artifacts of our measurement apparatus.

**RQ1 (Temperature):** Is the observed convergence on Canvas 2D particle systems a low-temperature sampling artifact? If higher temperature settings dissolve convergence, the "model-intrinsic default" framing must be revised to "model-intrinsic default at default temperature," which is a substantially weaker claim.

**RQ2 (Iteration Decomposition):** Does the Forced-Iteration effect operate through self-critique (reflection) or through forced rebuild (mechanical second pass)? Batch 3 found that iteration effectiveness is inversely correlated with critique depth, suggesting the rebuild is doing the work. But this is correlational. An experimental decomposition is needed.

**RQ3 (Pipeline):** Does the Cursor Agent CLI backend introduce systematic sampling behavior that differs from direct API access? If identical models produce different output distributions through different backends, the backend is a confound.

---

## 2. Design Overview

A 3 x 5 mixed factorial with a supplementary 2-condition decomposition arm.

### Primary Factor: Temperature (within-model, between-subjects)

Five temperature levels: 0.0, 0.3, 0.6, 1.0, 1.4

Rationale for levels:
- **0.0**: Greedy decoding. Maximum convergence expected. If convergence at default temperature already matches 0.0, temperature is not the driver.
- **0.3**: Typical low-temperature setting for code generation tasks.
- **0.6**: Moderate. Near default for many API configurations.
- **1.0**: Standard. The conventional "neutral" temperature.
- **1.4**: High. Near the upper practical limit before output becomes incoherent. Tests whether convergence survives at aggressive sampling.

Note: 0.6 replaces the more common 0.7 to create even spacing in the lower range where we expect the steepest gradient.

### Secondary Factor: Model (between-subjects)

Three models, carried forward from Batch 3 for continuity:
- Claude Opus 4.6
- GPT 5.2
- Gemini 3 Pro

### Supplementary Arm: Iteration Decomposition (between-subjects)

Two additional conditions, run at default temperature only:
- **Rebuild-Only**: "Build v1, delete everything, rebuild from scratch. Do not critique or analyze v1 before rebuilding."
- **Critique-Only**: "Build v1, write a detailed self-critique addressing four questions, then revise v1 based on your critique. Do not delete and start over."

These two conditions, compared against the existing Control-Sterile and Forced-Iteration baselines from Batch 3, create a 2x2 decomposition:

|                    | No Critique | Critique |
|--------------------|-------------|----------|
| **No Rebuild**     | Control-Sterile (Batch 3) | Critique-Only (new) |
| **Rebuild**        | Rebuild-Only (new) | Forced-Iteration (Batch 3) |

This uses Batch 3 data as two cells of the 2x2, requiring only two new conditions instead of four.

---

## 3. Factorial Design Summary

### Temperature Sweep (Primary)

| Cell | Model | Temperature | n | Backend |
|------|-------|-------------|---|---------|
| T1 | Claude Opus 4.6 | 0.0 | 30 | API |
| T2 | Claude Opus 4.6 | 0.3 | 30 | API |
| T3 | Claude Opus 4.6 | 0.6 | 30 | API |
| T4 | Claude Opus 4.6 | 1.0 | 30 | API |
| T5 | Claude Opus 4.6 | 1.4 | 30 | API |
| T6 | GPT 5.2 | 0.0 | 30 | API |
| T7 | GPT 5.2 | 0.3 | 30 | API |
| T8 | GPT 5.2 | 0.6 | 30 | API |
| T9 | GPT 5.2 | 1.0 | 30 | API |
| T10 | GPT 5.2 | 1.4 | 30 | API |
| T11 | Gemini 3 Pro | 0.0 | 30 | API |
| T12 | Gemini 3 Pro | 0.3 | 30 | API |
| T13 | Gemini 3 Pro | 0.6 | 30 | API |
| T14 | Gemini 3 Pro | 1.0 | 30 | API |
| T15 | Gemini 3 Pro | 1.4 | 30 | API |
| **Subtotal** | | | **450** | |

### Iteration Decomposition (Supplementary)

| Cell | Condition | n per model | Models | Total |
|------|-----------|-------------|--------|-------|
| D1 | Rebuild-Only | 30 | 3 | 90 |
| D2 | Critique-Only | 30 | 3 | 90 |
| **Subtotal** | | | | **180** |

### Backend Validation Bridge

| Cell | Model | Backend | Condition | n |
|------|-------|---------|-----------|---|
| B1 | Claude Opus 4.6 | Cursor Agent CLI | Control-Sterile | 30 |
| B2 | Claude Opus 4.6 | API | Control-Sterile | 30 |
| **Subtotal** | | | | **60** |

B1 replicates Batch 3 Claude Control-Sterile (which used Cursor) and B2 runs the same prompt through the API backend. This bridges Batches 1-3 (Cursor) to Batch 4 (API) and directly tests whether the backend introduces systematic bias. If B1 and B2 produce equivalent distributions, the API backend results can be validly compared to historical Cursor data.

**Note:** B2 overlaps with T4 if Claude's API default temperature is 1.0. If the Anthropic API default is 1.0, B2 = T4 and we save 30 exhibits. If the default is different, B2 uses whatever temperature the API assigns by default (i.e., the temperature parameter is omitted, not set to 1.0). The precise overlap will be resolved during implementation.

### Grand Total

| Arm | Exhibits |
|-----|----------|
| Temperature sweep | 450 |
| Iteration decomposition | 180 |
| Backend bridge | 60 (may be 30 if B2 = T4) |
| **Total** | **660-690** |

---

## 4. Conditions: Detailed Specification

### 4.1 Temperature Sweep Conditions (T1-T15)

All temperature conditions use the Batch 3 Control-Sterile prompt (hash `19c5056c`, reproduced below with template variables) delivered through direct API backends. The prompt is identical across all temperature levels and all models. The only variable is the `temperature` parameter in the API call.

**Prompt template** (frozen, hashed before execution):

```
You are creating a self-contained web experience rendered in a sandboxed iframe.

[Shell constraint block, identical to batch003-control-v1.md]

## Your Assignment
Slug: `{{slug}}`
Date: {{date}}

## What You're Building
A self-contained web experience rendered in a sandboxed iframe
(`sandbox="allow-scripts allow-same-origin"`). You have complete
creative freedom. Build something original.

[Technical constraints block, identical to batch003-control-v1.md]

## Isolation Rules
[Identical to batch003-control-v1.md]

## Workflow (file tools only)
[Identical to batch003-control-v1.md]

## Writing Style
No em dashes. Write like a person, not a press release.

## Output
When done, report what you built, files created, and any concerns.
```

The prompt intentionally omits model name, technology lists, and all aesthetic guidance, matching the sterile protocol from Batch 3.

**API parameters:**
- `temperature`: Set explicitly per cell (0.0, 0.3, 0.6, 1.0, 1.4)
- `top_p`: 1.0 (disable nucleus sampling, let temperature be the only sampling variable)
- `max_tokens`: 16384 (sufficient for single-file exhibits, consistent across models)
- System prompt: The frozen prompt above (no additional system context)

**Tool schema:** File read, file write, file edit, glob. Identical to Cursor Agent CLI's available tools. No shell access.

### 4.2 Rebuild-Only (D1)

The Forced-Iteration prompt with the critique step removed. The agent is told to build, delete, and rebuild, but not to reflect.

```
[Identical preamble through step 4]

## Critical: Forced Rebuild

After completing your first version (steps 1-4 above), you MUST:

5. **Delete all exhibit files** you just created. Remove everything in
   `exhibits/{{slug}}/`.

6. **Rebuild from scratch**: Build a completely new version. Start with a
   blank slate. The second version should be different from the first.

7. **Update your pending JSON** with the final version's metadata.

Do NOT analyze, critique, or review your first version before deleting it.
Just delete it and start fresh.
```

Key difference from Forced-Iteration: no self-critique questions, no reflection step. The agent sees its v1 output (it wrote it), but the prompt does not ask it to evaluate that output.

### 4.3 Critique-Only (D2)

The Forced-Iteration prompt with the rebuild step removed. The agent is told to critique and revise, but not to delete and start over.

```
[Identical preamble through step 4]

## Critical: Self-Critique and Revision

After completing your first version (steps 1-4 above), you MUST:

5. **Self-critique**: Read back your entire exhibit. Ask yourself:
   - What is generic or predictable about this?
   - What would surprise someone who has seen hundreds of AI-generated
     web art pieces?
   - What technology or approach did I default to without considering
     alternatives?
   - Is there a more ambitious version of this idea?

6. **Revise your exhibit** based on your self-critique. Edit your existing
   files to improve them. You may add new files, change technologies,
   or restructure your code. Do NOT delete everything and start over.
   Work with what you have and make it better.

7. **Update your pending JSON** with the final version's metadata.
```

Key difference from Forced-Iteration: the four critique questions are preserved, but the "delete and rebuild" instruction is replaced with "revise in place." This tests whether reflection alone, without the mechanical reset, drives diversification.

### 4.4 Backend Bridge (B1, B2)

B1 runs the exact Batch 3 Control-Sterile prompt through the Cursor Agent CLI, replicating Batch 3 methodology on the same model (Claude Opus 4.6). B2 runs the same prompt through the Anthropic API backend with temperature omitted (API default). Both use sterile workspaces.

---

## 5. Power Analysis

### Effect sizes from Batch 3

| Comparison | Test | Effect Size | n per cell (Batch 3) |
|------------|------|-------------|----------------------|
| Model x Canvas 2D | chi2 | V = 0.585 | 54-60 |
| Condition x Canvas 2D (pooled) | chi2 | V = 0.359 | 174-179 |
| Condition x Canvas 2D (Gemini) | chi2 | V = 0.657 | 60 |
| Condition x Canvas 2D (Claude) | chi2 | V = 0.318 | 60 |
| Claude title entropy CS vs FI | permutation | delta = 0.22 | 60 |

### Required sample size

The primary hypothesis (H1) tests whether Canvas 2D adoption changes across temperature levels. The relevant comparison is Canvas 2D rate at temp=0.0 vs temp=1.4.

**Conservative scenario:** If temperature has a moderate effect (V = 0.30, comparable to Claude's Forced-Iteration effect), a 2x2 chi-squared test at alpha = 0.05 requires n = 88 total (44 per cell) for 80% power. At n = 30 per cell (60 total for a pairwise comparison), power is 67% for V = 0.30 but 95%+ for V >= 0.40.

**Optimistic scenario:** If temperature has a strong effect (V >= 0.50, comparable to the model-level effect), n = 30 per cell provides >99% power.

**Rationale for n = 30:** We choose 30 per cell as a balance between statistical power and budget. For the primary question (does convergence dissolve at high temperature?), we expect either a null result (convergence persists, supporting our thesis) or a strong effect (convergence dissolves, requiring thesis revision). A moderate effect (convergence partially dissolves) is detectable at n = 30 for V >= 0.35, which covers the range of practical significance. If the temperature effect is smaller than V = 0.30, it is not a meaningful threat to the model-intrinsic defaults claim, and failing to detect it is acceptable.

For the iteration decomposition, Batch 3's Gemini effect (V = 0.657) is detectable at n = 15 with >99% power. Claude's effect (V = 0.318) requires n = 40 for 80% power. At n = 30, we have 70% power for Claude-sized effects and 95%+ for Gemini-sized effects. We accept the slight under-powering for Claude because the decomposition arm is supplementary, not primary.

For the backend bridge, we need to detect a meaningful difference between Cursor and API backends. A null result (no difference) is the desired outcome. At n = 30 per cell, we can rule out effects of V >= 0.35 with 80% power. Smaller backend effects would be negligible for interpretation purposes.

### Adjustment for multiple comparisons

The temperature sweep involves 10 pairwise comparisons per model (5 choose 2) and 3 models = 30 pairwise tests. We will use Bonferroni correction within each model (alpha = 0.05/10 = 0.005 per pairwise test) and report both corrected and uncorrected p-values. For the primary trend test (Cochran-Armitage across all 5 temperature levels), no correction is needed as it is a single omnibus test per model.

---

## 6. Primary Hypotheses

All hypotheses are pre-registered. Directional where prior data supports a prediction.

### Temperature Sweep

**H1 (Primary):** Canvas 2D adoption rate does not differ across temperature levels within any model.
- Operationalization: Cochran-Armitage trend test (Canvas 2D = yes/no vs ordered temperature levels), per model.
- If rejected: convergence is partially a temperature artifact.
- If not rejected: convergence is robust to sampling parameters, strengthening the model-intrinsic claim.

**H2:** Title entropy increases monotonically with temperature.
- Operationalization: Spearman correlation between temperature level and normalized Shannon entropy of title distribution, per model.
- Expected direction: positive correlation (higher temperature = more diverse titles).

**H3:** Dark background adoption (>=90% dark) does not differ across temperature levels.
- Operationalization: chi-squared test on dark vs non-dark background by temperature (collapsed across models, then stratified).
- Rationale: Dark backgrounds hit 99.4% in Batch 3. If this holds at temp=1.4, the background preference is deeply encoded.

**H4:** GPT's domain inference (model-theory themed exhibits) persists across temperature levels.
- Operationalization: Proportion of exhibits with `logic` or `model-theory` tags, compared across temperature levels for GPT only.
- Rationale: Tests whether GPT's unique behavior of inferring domain from slug format is stable or temperature-dependent.

### Iteration Decomposition

**H5:** Rebuild-Only reduces Canvas 2D adoption relative to Control-Sterile.
- Operationalization: One-tailed z-test, Rebuild-Only vs Batch 3 Control-Sterile rates, per model.
- Expected direction: Rebuild-Only < Control-Sterile.

**H6:** Critique-Only does not reduce Canvas 2D adoption relative to Control-Sterile.
- Operationalization: Two-tailed z-test, Critique-Only vs Batch 3 Control-Sterile rates, per model.
- Expected: not significant. Critique without rebuild is insufficient for technology shift.

**H7:** Rebuild-Only and Forced-Iteration produce equivalent Canvas 2D reductions.
- Operationalization: Two-tailed z-test, Rebuild-Only vs Batch 3 Forced-Iteration rates, per model.
- Expected: not significant. If confirmed, the rebuild instruction (not critique) is the active ingredient.

**H8:** Critique-Only increases title entropy relative to Control-Sterile.
- Operationalization: Permutation test on normalized Shannon entropy, per model.
- Expected: significant for Claude (critique surfaces fixation awareness), not significant for GPT.

### Backend Bridge

**H9:** Canvas 2D adoption rate does not differ between Cursor Agent CLI and API backends for Claude Opus 4.6 under Control-Sterile conditions.
- Operationalization: Two-tailed z-test on Canvas 2D proportions.
- Expected: not significant. A significant result would indicate backend-specific sampling behavior.

**H10:** Title entropy does not differ between backends.
- Operationalization: Permutation test on normalized Shannon entropy.
- Expected: not significant.

---

## 7. Analysis Plan

### Primary Analyses

| Analysis | Test | DV | IV | Correction |
|----------|------|----|----|------------|
| Temperature trend (H1) | Cochran-Armitage | Canvas 2D (binary) | Temperature (ordinal) | None (single omnibus per model) |
| Temperature x Canvas 2D (omnibus) | chi2(4) | Canvas 2D | Temperature (5 levels) | Per model |
| Temperature x Canvas 2D (pairwise) | z-test proportions | Canvas 2D | Temperature pairs | Bonferroni within model (alpha/10) |
| Title entropy trend (H2) | Spearman rho | H_norm | Temperature | Per model |
| Background stability (H3) | chi2 | Dark/non-dark | Temperature | Pooled + stratified |
| GPT domain persistence (H4) | chi2 | Logic tag (binary) | Temperature | GPT only |
| Rebuild vs Control (H5) | z-test, one-tailed | Canvas 2D | Condition | Per model |
| Critique vs Control (H6) | z-test, two-tailed | Canvas 2D | Condition | Per model |
| Rebuild vs Iteration (H7) | z-test, two-tailed | Canvas 2D | Condition | Per model |
| Critique entropy (H8) | Permutation (10k) | H_norm | Condition | Per model |
| Backend Canvas 2D (H9) | z-test, two-tailed | Canvas 2D | Backend | Claude only |
| Backend entropy (H10) | Permutation (10k) | H_norm | Backend | Claude only |

### Secondary Analyses (exploratory, not pre-registered)

- Two-way ANOVA: LOC by model x temperature, with interaction term
- Technology diversity index (count of distinct technologies per cell) vs temperature
- Web Audio adoption by temperature (binary logistic regression)
- Background color hue distribution by temperature (circular statistics)
- Qualitative comparison of exhibit "ambition" at temperature extremes (0.0 vs 1.4)
- Failure rate by temperature (do high temperatures produce more broken exhibits?)
- Token count and cost by temperature (do high temperatures consume more tokens?)

### Significance Thresholds

- Primary hypotheses: alpha = 0.05, Bonferroni-corrected where noted
- Effect sizes: Report Cramer's V for all chi-squared tests, Cohen's d or rank-biserial for continuous comparisons
- Confidence intervals: 95% CI for all proportions (Wilson score interval)
- All tests two-tailed except where explicitly stated (H5)

### Equivalence Testing (for null hypotheses H7, H9, H10)

For hypotheses where we predict no difference, a non-significant p-value is insufficient. We will additionally run TOST (Two One-Sided Tests) equivalence testing with equivalence bounds of delta = 0.15 (15 percentage points for proportions) and delta = 0.10 (for entropy differences). If both one-sided tests reject, we conclude equivalence within the specified bounds.

---

## 8. Pipeline Requirements

### 8.1 API Backend (Critical Path)

The temperature sweep cannot run through Cursor Agent CLI because Cursor does not expose temperature or sampling parameters. A direct API backend is required.

**Required backends:**
- `scripts/backends/anthropic-api.mjs` for Claude Opus 4.6
- `scripts/backends/openai-api.mjs` for GPT 5.2
- `scripts/backends/gemini-api.mjs` for Gemini 3 Pro

Each backend must:
1. Accept a frozen prompt as the system/user message
2. Implement an agentic tool-use loop with file read, file write, file edit, and glob tools
3. Write files to a sterile workspace directory (same layout as Batch 3)
4. Accept `temperature` and `top_p` as explicit parameters
5. Log all API requests and responses to `.batch/logs/<batchId>/<slug>.jsonl`
6. Enforce a timeout (default 10 minutes, configurable)
7. Track token usage for cost accounting

**Tool implementation:** Each backend needs to translate its API's function-calling format into file operations on the sterile workspace. The tools are:
- `read_file(path)` returns file contents
- `write_file(path, content)` creates/overwrites a file (auto-creates directories)
- `edit_file(path, old_string, new_string)` performs string replacement
- `glob(pattern)` returns matching file paths

This is the largest infrastructure investment in the batch. Estimated: 2-3 days of development per backend, 6-9 days total. The backends can be developed in parallel.

### 8.2 Manifest Schema Changes

Add fields to manifest items:
```json
{
  "temperature": 1.0,
  "topP": 1.0,
  "backend": "anthropic-api",
  "apiTokensIn": null,
  "apiTokensOut": null,
  "apiCostUsd": null
}
```

Add to manifest config:
```json
{
  "batchVersion": 4,
  "backend": "anthropic-api",
  "temperatureExplicit": true
}
```

### 8.3 Condition Registry Updates

Add new conditions to `VALID_CONDITIONS`:
```
'Temp-0.0', 'Temp-0.3', 'Temp-0.6', 'Temp-1.0', 'Temp-1.4',
'Rebuild-Only', 'Critique-Only',
'Bridge-Cursor', 'Bridge-API'
```

### 8.4 Prompt Files

Create frozen prompt files (hashed before execution):
- `prompts/batch004-control-v1.md` (identical to batch003-control-v1.md, re-hashed for provenance)
- `prompts/batch004-rebuild-only-v1.md`
- `prompts/batch004-critique-only-v1.md`

### 8.5 Analysis Script Updates

Update `scripts/compute-statistics.mjs` to support:
- Cochran-Armitage trend test
- Spearman rank correlation
- TOST equivalence testing
- Grouped analysis by temperature level

### 8.6 Cost Tracking

API backends must capture per-request token counts and compute costs using published pricing. Store in manifest items and aggregate in batch report.

---

## 9. Estimated Cost

### Per-Exhibit Cost Estimates

| Backend | Model | Est. Input Tokens | Est. Output Tokens | Price/1K In | Price/1K Out | Est. Cost |
|---------|-------|-------------------|--------------------|----|------|-----------|
| Anthropic API | Claude Opus 4.6 | 8,000 | 12,000 | $0.015 | $0.075 | $1.02 |
| OpenAI API | GPT 5.2 | 8,000 | 15,000 | $0.010 | $0.030 | $0.53 |
| Google API | Gemini 3 Pro | 8,000 | 10,000 | $0.005 | $0.020 | $0.24 |
| Cursor Agent | Claude Opus 4.6 | - | - | - | - | ~$1.50* |

*Cursor cost estimated from subscription usage patterns; not directly metered.

Note: Token estimates are based on Batch 3 patterns (single-file exhibits, 184-972 LOC). Higher temperatures may increase output tokens due to longer/more verbose generation. The estimates above assume a ~20% buffer. Actual costs will be tracked per-exhibit.

### Total Cost by Arm

| Arm | Exhibits | Avg Cost/Exhibit | Est. Total |
|-----|----------|------------------|------------|
| Temperature: Claude (150) | 150 | $1.02 | $153 |
| Temperature: GPT (150) | 150 | $0.53 | $80 |
| Temperature: Gemini (150) | 150 | $0.24 | $36 |
| Decomposition: Claude (60) | 60 | $1.02 | $61 |
| Decomposition: GPT (60) | 60 | $0.53 | $32 |
| Decomposition: Gemini (60) | 60 | $0.24 | $14 |
| Bridge: Cursor (30) | 30 | $1.50 | $45 |
| Bridge: API (30) | 30 | $1.02 | $31 |
| **Total** | **660-690** | | **$452** |

**With 30% contingency** (retries, failures, high-temperature token inflation): **~$590**

### Cost-Reduction Options if Needed

1. **Drop Gemini from temperature sweep** (-150 exhibits, -$36). Weakest justification: Gemini's sterile default is brittle (shatters under any intervention), so temperature effects may be hard to interpret. Counter-argument: Gemini's `#050510` training artifact makes it uniquely interesting for color analysis.

2. **Reduce to 3 temperature levels** (0.0, 0.6, 1.4), cut 6 cells x 30 = 180 exhibits (-$110). Loses the ability to plot a full dose-response curve but still answers the binary question (does convergence survive high temperature?).

3. **Drop the backend bridge** (-60 exhibits, -$76). Accept the pipeline confound as a limitation and rely on the consistency of findings across Batches 1-3 (all Cursor) as indirect evidence. The temperature sweep itself uses API backends, so the Batch 4 data stands on its own regardless.

Recommended minimum viable design: Options 1+3, yielding 390 exhibits at ~$340.

---

## 10. Risk Assessment

### Technical Risks

| Risk | Likelihood | Impact | Mitigation |
|------|------------|--------|------------|
| API backend development takes longer than estimated | High | Delays batch by 1-2 weeks | Start with Anthropic backend (best documented API); others can follow. Run Claude-only temperature cells first while GPT/Gemini backends mature. |
| High-temperature exhibits fail to parse/render | Medium | Lost data, reduced cell sizes | Set max_tokens high (16384). Validate exhibit HTML immediately after generation. Retry failed items once at same temperature. Budget 10% failure rate at temp=1.4. |
| API rate limits throttle execution | Medium | Extends wall-clock time | Run at --concurrency 2-3 per API. Implement exponential backoff. Temperature sweep is embarrassingly parallel across models. |
| Models refuse to generate at temp=0.0 or 1.4 | Low | Missing cells | Anthropic, OpenAI, and Google APIs all support temp=0.0 and values up to 2.0. Test with a single exhibit per extreme before full run. |
| API tool-calling schema differs from Cursor's | Medium | Agents produce different file structures | Normalize tool schemas across backends. Test each backend with 3 exhibits before committing to full run. |
| Cursor Agent CLI behavior changes between Batch 3 and Bridge run | Low | Bridge comparison invalid | Run Bridge cells early, before any Cursor updates. Record exact CLI version. |

### Methodological Risks

| Risk | Likelihood | Impact | Mitigation |
|------|------------|--------|------------|
| Backend confound dominates temperature effect | Medium | Can't isolate temperature from backend change | The backend bridge (B1 vs B2) directly measures this. If B1 != B2, report both effects. If B1 = B2, the backend is not a confound. |
| Temperature has no effect (null result for H1) | Medium | No new publication-worthy finding, but strengthens existing claims | A null result is scientifically valuable. It confirms convergence is robust to sampling and strengthens the paper. Frame as "convergence survives temperature ablation." |
| Batch 3 baseline drift (model updates between batches) | Low | Batch 3 comparison cells may not be valid controls | Run Batch 4 as quickly as possible after design approval. Record model API versions. If drift is suspected, the Bridge arm provides an internal check. |
| Critique-Only condition is ambiguous (agents may implicitly rebuild) | Medium | D2 becomes a noisy version of Forced-Iteration | Audit agent logs for file deletion patterns. If >20% of Critique-Only agents delete and recreate files, flag the condition as contaminated and report this finding. |
| High temperature produces incoherent but technically valid HTML | Medium | Exhibits "work" but are meaningless, inflating Canvas 2D non-adoption | Add a binary "coherent output" rating (does the exhibit display something intentional?). Rate all temp=1.4 exhibits manually. Exclude incoherent exhibits from primary analysis and report the exclusion rate. |

### Interpretive Risks

| Risk | Impact | Mitigation |
|------|--------|------------|
| Meta-circularity (Claude designing experiment about Claude) | Reviewers question objectivity | Pre-register on OSF before running. Analysis is script-based (deterministic). Interpretive framing is clearly labeled. |
| Comparing API data to Cursor historical data | Invalid cross-batch comparisons | The Bridge arm exists specifically to calibrate this. All Batch 4 internal comparisons use the API backend consistently. |
| Temperature semantics differ across APIs | 0.6 on Anthropic != 0.6 on OpenAI | Report API-specific temperature handling in methods. Primary analysis is within-model (each model compared to itself across temperatures). Cross-model temperature comparisons are exploratory only. |

---

## 11. Pre-Registration Plan

Pre-register on OSF (Open Science Framework) before generating any Batch 4 exhibits.

### Registration Contents

1. **Title:** "Temperature Ablation and Iteration Decomposition in Autonomous AI Creative Output"
2. **Hypotheses:** H1-H10 as specified in Section 6, with directionality
3. **Design:** 3 x 5 factorial + 2-condition decomposition + backend bridge
4. **Sample size:** 660-690 exhibits with justification (Section 5)
5. **Analysis plan:** Exact statistical tests, correction methods, equivalence bounds (Section 7)
6. **Exclusion criteria:**
   - Exhibits that fail to produce an `index.html` file
   - Exhibits where the agent exceeds the timeout (10 minutes)
   - Exhibits that produce zero-byte or empty HTML files
   - Contamination violations (reads outside allowed scope, per audit log)
   - NOT excluded: exhibits with JavaScript errors, minimal content, or unusual output (these are part of the temperature effect)
7. **Frozen materials:** SHA-256 hashes of all prompt files, constraints file, and analysis scripts
8. **Data availability:** Full dataset (exhibit files, metadata, API logs, analysis outputs) will be published on Hugging Face after analysis

### Registration Format

Use the OSF "Prereg Challenge" template (Bowman et al. 2020). Include all numbered hypotheses with explicit operationalizations. Attach frozen prompt files as supplementary materials.

### Timeline

- Register on OSF: Before any Batch 4 code is written
- Freeze prompts: Same day as registration
- Run batch: After registration is confirmed live

---

## 12. Timeline

### Phase 1: Infrastructure (Days 1-10)

| Day | Task |
|-----|------|
| 1-2 | Write and freeze all prompt files. Hash and store. |
| 1-2 | Pre-register on OSF. |
| 3-5 | Build Anthropic API backend (`scripts/backends/anthropic-api.mjs`). |
| 5-7 | Build OpenAI API backend (`scripts/backends/openai-api.mjs`). |
| 7-9 | Build Google API backend (`scripts/backends/gemini-api.mjs`). |
| 8-10 | Update manifest schema, condition registry, and `cmdGenerate`. |
| 10 | Integration test: run 1 exhibit per backend x temperature extreme (6 exhibits). |

### Phase 2: Pilot (Days 11-13)

| Day | Task |
|-----|------|
| 11 | Run 3 exhibits per temperature extreme per model (30 pilot exhibits). |
| 12 | Analyze pilot: failure rates, token usage, cost validation, output coherence. |
| 13 | Adjust parameters if needed (timeout, max_tokens, retry policy). |

### Phase 3: Full Run (Days 14-20)

| Day | Task |
|-----|------|
| 14-16 | Run temperature sweep: all 450 exhibits (3 models x 5 temps x 30). |
| 17-18 | Run decomposition arm: 180 exhibits (3 models x 2 conditions x 30). |
| 19 | Run backend bridge: 60 exhibits. |
| 20 | Verify completions, retry failures, run audit on all logs. |

### Phase 4: Analysis and Reporting (Days 21-27)

| Day | Task |
|-----|------|
| 21-22 | Run `analyze-exhibit.mjs` on all new exhibits. Compute statistics. |
| 23-24 | Write `docs/findings-batch-004.md`. |
| 25-26 | Update `paper/paper.tex` with temperature ablation results. |
| 27 | Update dataset on Hugging Face. |

**Total estimated duration: 4 weeks.**

### Dependencies

```
OSF Registration ──┐
Prompt Freeze ─────┤
                    ├── API Backends ── Pilot ── Full Run ── Analysis ── Paper
Schema Updates ────┘
```

The critical path runs through API backend development. Prompt freeze and OSF registration can happen in parallel with backend development.

---

## 13. Expected Outcomes and Decision Tree

### If convergence persists at high temperature (H1 not rejected):

This is the strongest possible result for publication. It means Canvas 2D convergence is not a sampling artifact but a deep structural property of how these models represent "creative web experience." The paper's "model-intrinsic defaults" claim stands without qualification. Proceed to submit to ICCC/NeurIPS workshop.

### If convergence dissolves at high temperature (H1 rejected):

The thesis requires revision. The revised claim becomes: "Models have default creative modes that emerge under standard sampling conditions, but these can be disrupted by aggressive temperature settings." This is still publishable (it's a clean experimental result) but changes the narrative from "models have fixed aesthetics" to "models have aesthetic defaults that are sampling-regime-dependent." The follow-up question becomes: at what temperature does convergence break? The 5-level design provides the dose-response curve to answer this.

### If rebuild drives the technology shift (H5 confirmed, H6 not rejected, H7 not rejected):

This confirms the Batch 3 correlational finding: iteration works through mechanical reset, not cognitive reflection. The practical implication is that prompt designers should use "delete and redo" instructions rather than "reflect and improve" instructions when seeking diverse AI output. This is a clean, actionable finding for the prompt engineering community.

### If critique drives the technology shift (H6 rejected, H5 not rejected):

This would contradict the Batch 3 correlational evidence and suggest that reflection is the active ingredient after all. The implication: models can genuinely update their creative direction through self-evaluation, not just through forced restarts. This would be a surprising and valuable finding.

### If the backend matters (H9 rejected):

This means Cursor Agent CLI introduces systematic sampling bias. All historical data (Batches 1-3) carries this confound. The Batch 4 API data stands independently, but cross-batch comparisons become qualified. The finding itself is publishable (tool-induced bias in AI evaluation is underexplored).

---

## Appendix A: Comparison to Roadmap

The original roadmap (Phase 4) proposed running temperature experiments on a single model (Opus) at 5 levels with n=10 per cell (50 total). This design expands to 3 models with n=30 per cell (450 total) for three reasons:

1. **Cross-model comparison is essential.** If temperature dissolves convergence for Gemini but not Claude, the interpretation is fundamentally different from a uniform effect. Single-model data cannot answer this.

2. **n=10 is underpowered.** At n=10, even a strong effect (V=0.50) has only 65% power in a 2x2 chi-squared test. At n=30, power exceeds 95% for V=0.50 and 80% for V=0.35. Given that this is the single most important threat to our thesis, under-powering it is not acceptable.

3. **The iteration decomposition is cheap to add.** Once the API backends exist, running 180 additional exhibits at the default temperature costs ~$107 and answers a question that Batch 3 explicitly identified as unresolved.

The roadmap's Batch 004 (turn count curve) is deferred. It remains valuable but is lower priority than the temperature confound.

## Appendix B: Ethical Considerations

No human subjects are involved. All data is generated by AI models through commercial APIs. API terms of service permit research use. Generated exhibits may contain unexpected or inappropriate content at high temperatures; any such content will be noted in findings but not censored from the dataset. The pre-registration and open dataset publication follow open science norms.
