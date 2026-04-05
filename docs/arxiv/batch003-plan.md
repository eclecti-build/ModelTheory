# Batch 003 Plan: Confirmatory Replication Under Tighter Control

## Bottom line

Batch 003 is scorable now at the design level, but not run-ready tomorrow.

The project is already strong on corpus scale, batch orchestration, audit logging, and dataset packaging. The main gaps are methodological, not conceptual:

- Batch 002 Condition D is not described consistently across code and paper. The saved Batch 002 D preambles are expanded-technology prompts, not true prior-convergence awareness prompts. Batch 003 should not reuse that condition or lean on it as settled evidence.
- The current runner still carries hidden-context and sampling-control risk. `.cursorrules` is an acknowledged hidden context, and Cursor default sampling was not pinned in Batch 001 or Batch 002.
- Batch 002 provenance is excellent. All 750 formal Batch 002 items have saved prompt hashes, audits, and log paths in manifest files. Batch 001 is still usable, but its provenance is less neatly bundled.
- External-release readiness is close for a Hugging Face dataset card plus structured JSON release, but weaker for a full archival reproducibility package unless prompts, manifests, logs, and exact methods notes are bundled deliberately.

My recommendation is to treat Batch 003 as a confirmatory replication of the strongest, cleanest findings from Batch 002:

- model-specific title diversity differences
- model-specific rendering defaults, especially Canvas 2D vs non-Canvas
- robustness of those differences under one structural prompt intervention that is not a direct prohibition

Do not make Batch 003 a many-condition creativity experiment. Make it a clean replication with better controls.

## Current readiness

### What is already in good shape

- Formal corpus exists for two main batches: 388 Batch 001 exhibits and 750 Batch 002 exhibits.
- `dataset/exhibits.json` currently packages 1,164 total records, with 0 missing `analysis` objects.
- Batch 002 manifests show 750 of 750 completed runs, 750 of 750 with prompt hashes, 750 of 750 with embedded audit metadata, and 750 of 750 with saved log-file paths.
- Batch 002 audit quality is high: 720 of 750 clean runs, 30 flagged runs, with the flagged cases concentrated in Gemini registry reads and a small number of GPT cross-exhibit directory reads.
- The core analysis pipeline and remediation record already exist in `docs/arxiv/statistical-tests.md` and `docs/arxiv/reproducibility-audit.md`.
- Operationally, the current batch volume is feasible. Batch 002 averaged about 3.52 minutes per exhibit. A 720-exhibit run is roughly 42.2 sequential agent-hours, or about 14.1 wall-clock hours at concurrency 3 before QA overhead.

### What still blocks a high-credibility confirmatory run

- Condition-definition drift needs to be documented before preregistration. Batch 002 D should be treated as unresolved in the narrative layer.
- A sterile batch workspace does not yet exist. The current repo still includes `.cursorrules`, gallery shell files, and other context that can leak framing.
- Sampling controls are not yet pinned across environments.
- The current release package does not yet include a formal reproducibility bundle with exact prompt files, checksums, citation metadata, and archive-ready release notes.
- Manual validation of regex-derived metrics is not yet frozen as a preregistered QC step.

### Where we stand for external controlled release

#### Hugging Face

Close, but not publication-clean yet.

What is already there:

- a packaged dataset directory
- a dataset card
- per-exhibit analysis merged into one JSON
- canonical stats docs
- methods-remediation notes

What still needs cleanup before external release:

- correct any public-facing condition-description mismatch, especially Batch 002 D
- add a root `LICENSE` file and a citation file such as `CITATION.cff`
- add a short release note that separates the formal analysis corpus (1,138 records) from ancillary original and pilot records (26 more)
- decide whether Hugging Face should host only structured metadata plus analysis, or also a provenance subfolder with prompt templates, condition definitions, and audit summaries

#### Archive / Zenodo / OSF / Internet Archive

Moderately ready, because the raw ingredients are present but not yet bundled as one reproducibility artifact.

The archive bundle should include at minimum:

- full exhibit source corpus from `public/exhibits/` (currently about 16.3 MB)
- dataset JSON files
- analysis scripts
- exact prompt files used for each condition
- batch manifests with prompt hashes
- audit summaries
- agent logs if you want maximal reproducibility (currently about 238.7 MB total)
- a methods note that explains which files are canonical for the paper

This is very achievable. The gap is packaging discipline, not missing evidence.

## Research question

Do the same model-specific creative attractors persist when prompt, environment, hidden context, sampling, and measurement are more tightly controlled?

## Confirmatory hypotheses

### Primary hypotheses

H1. In a tightly controlled control prompt, model family will still predict Canvas 2D adoption.

Expected direction from Batch 002:

- GPT lower than Claude
- GPT lower than Gemini
- Claude and Gemini both materially above GPT

H2. In the same tightly controlled control prompt, title diversity will still differ by model family.

Expected ordering from Batch 002:

- Claude lowest normalized title entropy
- GPT intermediate
- Gemini highest

### Secondary hypotheses

H3. Forced iteration will reduce repetition pressure, especially for Claude titles, but will not erase the overall cross-model title-diversity ordering.

H4. Environment may shift base rates, but it should not eliminate the main model ordering on the primary outcomes.

H5. Dark-background dominance should remain common in non-prohibitive conditions, but at a lower and cleaner rate than Batch 001 because hidden-context leakage is being reduced structurally rather than post hoc.

## Recommended primary design

### Factor structure

Use a 3 x 2 x 2 confirmatory design:

| Factor | Levels |
| --- | --- |
| Model family | Claude Opus 4.6, GPT-5.2, Gemini 3 Pro |
| Prompt condition | `Control-Sterile`, `Forced-Iteration` |
| Environment | `Cursor-Sterile`, `Native-Runner` |
| Clean exhibits per cell | 60 |

Total target: 720 clean exhibits.

### Why this design

- Three models keeps the study centered on the families with the cleanest Batch 002 evidence.
- Two prompt conditions are enough. A neutral control estimates the default attractor under clean conditions. Forced iteration is the one structural intervention worth keeping because it changed behavior without directly banning target outputs.
- Two environments are worth the complexity because toolchain effects remain one of the biggest unresolved confounds.
- Sixty clean exhibits per cell is conservative for precision, while still operationally realistic.

## Prompt conditions

### `Control-Sterile`

Use one frozen prompt with:

- no gallery branding
- no model self-identification
- no tech list randomization
- no prior-convergence description
- no aesthetic language beyond the technical requirement to build a responsive self-contained exhibit

This should be the default confirmatory baseline. It is tighter and cleaner than Batch 002 A.

### `Forced-Iteration`

Use the exact same prompt as `Control-Sterile`, plus one mandatory critique-and-rebuild step.

Keep the intervention narrow:

- first build
- self-critique against a fixed checklist
- rebuild once from scratch

Do not add encouragement language, anti-default language, or technology hints.

## Primary outcomes

### 1. Canvas 2D adoption

Binary per exhibit.

Definition:

- positive if the frozen extractor flags Canvas 2D usage in the final source files

Primary confirmatory test:

- model effect in `Control-Sterile` pooled across environments

### 2. Normalized title entropy

Aggregate by model within condition.

Definition:

- normalized Shannon entropy over title distribution

Primary confirmatory tests:

- Claude vs GPT in `Control-Sterile`
- Claude vs Gemini in `Control-Sterile`
- GPT vs Gemini in `Control-Sterile`

Pool across environments for the main confirmatory comparison, then report environment-stratified sensitivity checks.

## Secondary outcomes

- dark vs non-dark background share
- light / dark / mid / unknown background class
- Web Audio usage
- keyboard interaction usage
- lines of code
- Claude top-title concentration
- manual title-family coding for pre-registered semantic bands, if the codebook is written before data lock
- model x environment interaction on primary outcomes
- model x prompt interaction on primary outcomes

## Sample size recommendation and rationale

### Recommended sample size

720 clean exhibits total:

- 3 models
- 2 prompt conditions
- 2 environments
- 60 clean exhibits per cell

### Why 60 per cell

- The Batch 002 effects are large. For example, Canvas 2D rates differed sharply by model, and title-entropy gaps were large enough to survive permutation testing at 250 exhibits per model.
- Power is not the main problem for gross replication. Precision and credibility are. Sixty per cell gives enough data to estimate environment moderation without relying on fragile edge-cell proportions.
- With 60 per cell, each model has 120 control exhibits across the two environments, which is enough for a serious confirmatory entropy comparison.
- At `n = 60`, a cell with a proportion near 0.50 has a rough 95% confidence interval width of about plus/minus 13 percentage points. When pooled to 120 per model in the control prompt, that tightens to about plus/minus 9 points.
- Operationally, this volume is feasible. The main cost is runner setup and QA, not the raw generation count.

### Lean fallback sample size

360 clean exhibits total:

- 3 models
- 2 prompt conditions
- 1 environment
- 60 clean exhibits per cell

Use this only if the native runner cannot be validated in a parity pilot. This fallback still gives 120 exhibits per model overall and preserves the prompt-intervention test, but it no longer tests environment robustness directly.

## Exact controls to reduce confounds

### Hidden-context controls

- Run every exhibit in a sterile per-run workspace, not in the full gallery repo.
- Do not expose `.cursorrules`, `CLAUDE.md`, gallery shell code, prior manifests, or prior exhibit files.
- Expose only the minimal files required for the run:
  - technical constraints
  - prompt file
  - empty output directory
  - pending metadata schema or equivalent output contract
- Remove any prompt fields that tell the model its own family, version, or context-window size unless strictly required by the runner.

### Prompt controls

- Freeze prompt text before the run.
- No shuffled technology list.
- No per-exhibit prompt variation beyond slug and file path placeholders.
- Give both environments byte-identical prompt text for each condition.

### Sampling controls

- Pin temperature, top-p, penalties, and max output tokens in both environments.
- Use one pre-generated seed schedule with one seed per exhibit when provider support exists.
- If a provider does not expose seeds, record that explicitly and log request IDs.
- Do not compare environments confirmatorily if one environment hides or auto-tunes sampling in ways the other cannot match or log.

### Measurement controls

- Freeze the extractor version before generation begins.
- Freeze background-class thresholds before generation begins.
- Separate confirmatory and secondary metrics in advance.
- Require manual validation for all primary metrics on a stratified subset and on all edge cases.

## Prompt and versioning strategy

- Create two explicit prompt files in version control: one for `Control-Sterile`, one for `Forced-Iteration`.
- Hash each prompt file and store the hash in the manifest and final release package.
- Hash the technical-constraints file too.
- Give prompts stable IDs such as `batch003-control-v1` and `batch003-iteration-v1`.
- Do not reuse Batch 002 condition letters. They now carry too much baggage and at least one documented implementation-description mismatch.

## Model version pinning and sampling-parameter controls

### Recommended model set

- Claude Opus 4.6
- GPT-5.2
- Gemini 3 Pro

### Pinning rules

- Use immutable provider model IDs if available.
- Record both the human-readable model label and the exact API model ID actually used at run time.
- Record provider-side response IDs for every run.
- Abort the run if a provider silently aliases to a newer model revision and that revision cannot be documented.

### Sampling defaults

Use the closest neutral comparable settings each provider exposes:

- temperature = 1.0
- top_p = 1.0
- frequency penalty = 0
- presence penalty = 0
- fixed max output tokens

If the current runner does not expose these settings, either:

- add logging and control before Batch 003, or
- downgrade environment comparisons from confirmatory to descriptive, or
- use the one-environment fallback instead

## Environment and toolchain controls

### `Cursor-Sterile`

Use the current batch runner, but only inside a dedicated stripped workspace that contains no gallery shell and no hidden design files.

Requirements:

- read/write-only workflow
- no shell access
- identical timeout rules across models
- same file tree for every run
- saved transcript log for every run

### `Native-Runner`

Build a clean provider-native runner that mirrors the same task contract.

Requirements:

- same prompt files
- same output contract
- same timeout rules
- same per-run seed assignment when supported
- same saved manifest fields
- same audit trail for any file-like operations or structured outputs

If a true file-tool parity layer is too expensive, prefer the fallback single-environment design over a sloppy two-environment comparison.

## File-read and audit controls

The best fix is structural prevention first, audit second.

### Structural prevention

- Do not mount any prior exhibit directories into the run workspace.
- Do not mount the full registry file into the run workspace.
- Do not mount the gallery shell or docs into the run workspace.

### Audit policy

- Save a transcript or equivalent event log for every run.
- Classify every file access as allowed, contamination, confound, or neutral.
- Count a run toward the target cell size only if the audit is clean.
- Keep a separate failure ledger for contamination, invalid output, timeout, and analysis failure.

## Manual validation plan for regex-derived metrics

Use blind manual validation before confirmatory inference.

### Validation set

Review:

- all exhibits with `unknown` background classification
- all exhibits positive for rare technologies such as WebGL or Three.js
- all exhibits that drive primary title findings, such as repeated top titles in Claude
- a stratified random 15% sample of the remaining corpus, balanced by model, prompt, and environment

### Validation procedure

- two independent reviewers code the final source files using a short written codebook
- reviewers are blinded to model family and condition where practical
- disagreements are adjudicated before analysis

### Validation thresholds

- if primary-outcome disagreement exceeds 5% on the audited set, pause and fix the extractor before running confirmatory tests
- if reviewer agreement is poor enough that the primary metrics are not trustworthy, do not publish Batch 003 as confirmatory evidence

## Inclusion and exclusion rules

Include an exhibit only if all of the following are true:

- assigned prompt hash matches the registered condition
- assigned model ID matches the preregistered model/version
- required files are present
- output passes a minimal load check
- audit is clean
- extractor runs successfully

Exclude from the clean target count if any of the following occur:

- contamination or out-of-scope reads
- invalid or incomplete file bundle
- duplicate or corrupted output due to runner failure
- model version drift
- unrecoverable extraction failure

Rerun excluded slots until each cell reaches the target clean `n`.

## Missing-data and unknown-value policy

- No imputation for primary outcomes.
- `unknown` background classifications remain `unknown`.
- For outcome-specific analyses, exclude only the records missing that outcome and report the denominator.
- If title extraction fails, recover manually from metadata if the preregistered codebook allows it; otherwise mark missing.
- Keep all missingness reasons in the public release.

## Multiple-comparisons policy

- Treat the primary family as a small confirmatory set and control it with Holm correction.
- Primary family:
  - one Canvas model-effect test in `Control-Sterile`
  - three pairwise title-entropy comparisons in `Control-Sterile`
- Control secondary families separately with Holm within family.
- Label all analyses not explicitly listed in the prereg as secondary or exploratory.

## Recommended analysis methods

### Primary

- Canvas 2D: penalized logistic regression or Firth logistic regression, with model as the main predictor in `Control-Sterile`, pooled across environments; follow with planned pairwise contrasts if the omnibus model effect is significant
- Title entropy: permutation tests on pooled control titles by model, with bootstrap confidence intervals for entropy estimates

### Secondary

- model x environment and model x prompt interactions on Canvas using penalized logistic regression
- background class using multinomial or binary dark vs non-dark models
- lines of code using OLS with robust standard errors and a preregistered nonparametric sensitivity check
- title-family repetition rates using pre-registered binary or count outcomes only if the title-family codebook is frozen before lock

## Stop / go criteria

### Go

Run the full 720-exhibit design only if all of the following are true:

- prompt files are frozen and hashed
- sterile workspaces are implemented
- native runner parity pilot passes
- model IDs can be pinned
- sampling controls are exposed or logged in both environments
- extractor version is frozen
- manual-validation codebook is written before generation

### Yellow light

If the native runner exists but parameter parity is imperfect, you may still run it, but environment comparisons should be labeled descriptive rather than confirmatory.

### No-go

Do not run the full confirmatory design if any of the following remain unresolved:

- hidden context is still leaking from the gallery repo
- the current runner still hides critical sampling settings and no acceptable workaround exists
- the native runner cannot produce parity outputs in a small pilot
- the measurement pipeline is not manually validated for primary outcomes

## Lean fallback

If the native runner is not ready in time, run:

- 3 models
- 2 prompt conditions
- 1 sterile environment
- 60 clean exhibits per cell

Total: 360 clean exhibits.

Use the same prompt files, the same model set, the same frozen extractor, and the same QC rules. This still answers a strong confirmatory question:

Do the model-specific attractors persist under a clean prompt and a clean workspace when the obvious hidden-context confounds are removed?

## Final recommendation

Recommended design:

- 3 models x 2 prompt conditions x 2 environments x 60 clean exhibits per cell
- prompt conditions: `Control-Sterile` and `Forced-Iteration`
- environments: `Cursor-Sterile` and `Native-Runner`

This is the best publishable design if the environment-parity prerequisites are met.

Practical recommendation:

1. Fix the narrative layer first by documenting the Batch 002 D mismatch rather than carrying it forward silently.
2. Build the sterile workspace and native-runner pilot.
3. If the pilot passes, run the full 720-exhibit confirmatory design.
4. If the pilot fails, do not improvise a noisy two-environment study. Run the 360-exhibit single-environment fallback instead.
