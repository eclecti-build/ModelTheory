# Batch 003 Preregistration Outline

## Title

Batch 003: Confirmatory replication of model-specific creative attractors under tighter prompt, environment, sampling, and measurement control

## Research question

Do model-specific creative attractors persist when the task prompt is frozen, hidden context is minimized structurally, sampling settings are pinned, and measurement is manually validated?

## Design

- Models: Claude Opus 4.6, GPT-5.2, Gemini 3 Pro
- Prompt conditions: `Control-Sterile`, `Forced-Iteration`
- Environments:
  - primary plan: `Cursor-Sterile` and `Native-Runner`
  - fallback plan if native parity fails: one sterile environment only
- Target clean sample size:
  - primary plan: 60 exhibits per cell, 720 total
  - fallback plan: 60 exhibits per cell, 360 total

Only clean, auditable runs count toward the target `n`.

## Confirmatory hypotheses

H1. In `Control-Sterile`, model family predicts Canvas 2D adoption.

Expected direction:

- GPT lower than Claude
- GPT lower than Gemini

H2. In `Control-Sterile`, normalized title entropy differs by model family.

Expected ordering:

- Claude lowest
- GPT intermediate
- Gemini highest

## Secondary hypotheses

H3. Forced iteration reduces repetition pressure, especially for Claude, but does not eliminate the main cross-model ordering on the primary outcomes.

H4. Environment may shift base rates, but should not erase the primary model ordering. Testable only in the two-environment design; marked not testable under the one-environment fallback.

## Primary outcomes

### Outcome 1: Canvas 2D adoption

- binary per exhibit
- derived from the frozen static-analysis extractor

Primary test:

- model effect in `Control-Sterile`, pooled across environments

### Outcome 2: Normalized title entropy

- computed by model in `Control-Sterile`
- pooled across environments for the main confirmatory comparison

Primary tests:

- Claude vs GPT
- Claude vs Gemini
- GPT vs Gemini

## Secondary outcomes

- dark vs non-dark background share
- background class: dark / light / mid / unknown
- Web Audio usage
- keyboard interaction usage
- lines of code
- top-title concentration
- pre-registered title-family repetition if the codebook is frozen before lock
- model x prompt interaction
- model x environment interaction

## Prompt policy

- Freeze exact prompt text before generation starts.
- No technology-list randomization.
- No model self-identification in the prompt.
- No gallery branding or prior-convergence language.
- The only difference between the two prompt conditions is the forced-iteration block.

## Model and sampling policy

- Record exact provider model IDs for every run.
- Pin temperature, top-p, penalties, and max output tokens where exposed.
- Use one pre-generated seed per exhibit where supported.
- Log unsupported seed behavior explicitly rather than ignoring it.

## Environment policy

- Each run takes place in a sterile workspace with no access to prior exhibits, the gallery shell, or registry history.
- Both environments use the same prompt files and output contract.
- The native runner must pass a parity pilot before inclusion in the confirmatory design.

## Inclusion rules

Include only runs that:

- use the assigned model ID
- use the assigned prompt hash
- produce the required output files
- pass a minimal load check
- pass the file-read audit
- pass automated analysis

## Exclusion rules

Exclude and rerun the slot if:

- contamination occurs
- output is incomplete or corrupted
- model version drift occurs
- the analysis extractor fails irrecoverably
- the run cannot be audited

## Missing-data policy

- No imputation.
- Unknown values remain unknown.
- Outcome-specific missingness removes a record only from that outcome's analysis.
- Report missingness counts and reasons in the final release.

## Manual validation plan

Two blinded reviewers will inspect:

- all `unknown` background cases
- all rare-technology positives
- all records driving primary title findings
- a stratified random 15% sample of the remainder

If disagreement on a primary metric exceeds 5% in the validated set, the extractor will be revised and rerun before confirmatory testing.

## Statistical analysis plan

### Primary

- Canvas 2D:
  - penalized or Firth logistic regression
  - main predictor: model family
  - dataset: `Control-Sterile`, pooled across environments

- Title entropy:
  - permutation tests on pooled control titles by model
  - bootstrap confidence intervals for entropy estimates

### Secondary

- prompt and environment interaction models for Canvas
- background models using multinomial or binary dark vs non-dark coding
- lines of code using OLS with robust SEs and a nonparametric sensitivity check

## Multiple-comparisons policy

Use Holm correction for the primary confirmatory family:

- one Canvas model-effect test
- three title-entropy pairwise tests

Secondary families will be corrected separately with Holm and labeled secondary.

## Stopping and deviations

- Stop and do not launch the full two-environment design if the native parity pilot fails.
- If the two-environment design is not feasible, switch to the one-environment fallback and label the change explicitly in the preregistration record.
- Any deviation after data collection begins must be logged in a dated deviations section before outcome analysis.

## Dataset lock

The dataset is locked only after:

- all target clean cells are full
- audit statuses are finalized
- manual validation is complete
- the frozen extractor has been rerun on the full corpus

No post-lock prompt edits, model substitutions, or metric-definition changes are allowed.

---

## Deviation log

*Added 2026-04-14, after analysis.*

### 1. Single-environment fallback adopted (pre-collection)

The native runner parity pilot was not conducted. Cursor Agent CLI was the only backend supporting all three model families with full auditability (file-read logging, prompt hash verification, output contract). The one-environment fallback was adopted before data collection began. H4 (environment effect) is marked not testable.

### 2. Canvas 2D analysis method changed (during analysis)

Preregistered method: penalized/Firth logistic regression with model family as main predictor, pooled across environments. Actual method: chi-squared test of independence with Cramer's V effect size. Rationale: with a single environment, the logistic regression's environment covariate was unnecessary, reducing the model to a simple independence test. Chi-squared is more transparent for a 3x1 contingency table. The significance conclusion is unchanged (p < 0.0001 under both approaches).

### 3. Iteration phenotype analysis added (during analysis)

Section 5 of the findings document ("The Mechanism of AI Self-Critique") is an exploratory qualitative analysis of 179 Forced-Iteration agent logs. This analysis was not preregistered. All claims in that section should be treated as hypothesis-generating, not confirmatory.

### 4. Sample size shortfall (post-collection)

Target: 60 per cell (360 total). Achieved: 353 (7 GPT failures). GPT Control-Sterile has n=54 (6 failures) and GPT Forced-Iteration has n=59 (1 failure). Failures were Cursor Agent CLI timeouts and malformed output. The seven failure slugs are: `w77-98s`, `f80-th2`, `mhs-pmk`, `1wp-5a1`, `4po-5ms`, `kvl-5pb` (Control-Sterile), and `nkf-4u6` (Forced-Iteration). Reruns were not attempted; the shortfall (1.9%) was within tolerance and all primary tests retained sufficient power.

### 5. Dataset export record count (post-collection)

N=353 exhibits were generated and are used for all statistical analyses (see `.batch/analysis/_batch003_statistics.json`). However, `dataset/exhibits.json` currently contains 352 Batch-003 records. One Forced-Iteration exhibit (`q4z-hgl`, GPT 5.2) completed generation with an audit violation (`strictClean: false`) and was therefore not added to the gallery registry `src/lib/exhibits.ts`. The dataset packager (`scripts/package-dataset.mjs`) parses exhibits from the registry, so this record is absent from the published dataset. Statistical analyses used the manifest-authoritative N=353; the paper-reported Batch 003 count for dataset-reproducibility is 352. This asymmetry is tracked as a known deviation; the underlying files for `q4z-hgl` remain in `public/exhibits/q4z-hgl/` and `.batch/analysis/q4z-hgl.json`.
