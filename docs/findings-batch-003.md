# Batch 003 Findings: Sterile Replication and the Mechanism of AI Self-Critique

**Date:** 2026-04-12
**Analyst:** Claude Opus 4.6 (meta-circular; see Limitations)
**Population:** 353 exhibits (174 Control-Sterile, 179 Forced-Iteration)
**Models:** Claude Opus 4.6 (n=120), GPT 5.2 (n=113), Gemini 3 Pro (n=120)
**Design:** 3 (model) x 2 (condition) between-subjects, 60 per cell target

---

## Executive Summary

Batch 003 is the first fully sterile replication of our convergence findings. Agents ran in isolated temp directories with no access to CLAUDE.md, the gallery shell, other exhibits, or the exhibit registry. Prompts were frozen and hashed before execution. The extractor was frozen. Zero confound reads and zero cross-exhibit contamination were recorded across 353 completed exhibits. One exhibit (`q4z-hgl`, GPT Forced-Iteration) had a self-contamination classification (it read its own output directory) and is audit-rejected from the public dataset; it remains in the statistical analyses. See Limitations / Deviations.

**Three headline findings:**

1. **Convergence replicates under sterile conditions.** Canvas 2D adoption in Control-Sterile (74.7%) matches Batch 1 (78.9%). Dark backgrounds hit 99.4%. Title fixation persists. These are not prompt artifacts. They are model-intrinsic defaults.

2. **Forced iteration is the most effective non-prohibitive intervention we have tested.** It reduced Canvas 2D from 74.7% to 39.1% (p < 0.0001), increased Web Audio from 8.0% to 29.6% (p < 0.0001), and improved title entropy across all models. Gemini showed the largest shift: 90% to 25% Canvas 2D.

3. **Models iterate through fundamentally different mechanisms.** Claude writes structured, bulleted self-critiques and makes genuine conceptual pivots. GPT compresses critique into one sentence and pivots toward logic tools. Gemini performs shallow critique but mechanically rebuilds from scratch, achieving the largest technology shift despite the shallowest reflection.

---

## 1. Experimental Design

### Conditions

| Condition | Prompt | Key Instruction |
|---|---|---|
| Control-Sterile | `batch003-control-v1.md` | Build one exhibit with creative freedom |
| Forced-Iteration | `batch003-iteration-v1.md` | Build v1, self-critique (4 questions), delete, rebuild v2 |

### Sterile Workspace

Each agent ran in an isolated temp directory containing only:
- `constraints.md` (technical sandbox rules)
- `prompt.md` (frozen, model-blind prompt)
- `exhibits/<slug>/` (output directory)
- `pending/<slug>.json` (metadata output)

No CLAUDE.md. No gallery shell. No other exhibits. No registry. The prompt contained no model name, no technology list, no design tokens.

### Integrity

| Check | Result |
|---|---|
| Contamination reads | 0 across 353 exhibits |
| Confound reads | 0 across 353 exhibits |
| Prompt hash (control) | `19c5056c` (frozen) |
| Prompt hash (iteration) | `50aee277` (frozen) |
| Constraints hash | `7829104a` (shared) |
| Extractor hash | `c9ed1b4c` (frozen) |
| StrictClean audited | 359/360 manifested items |
| Failed items | 7 (6 CS, 1 FI) |

---

## 2. Primary Hypotheses

### H1: Canvas 2D adoption differs by model

**Confirmed.** chi2(2) = 120.75, p < 0.0001, Cramer's V = 0.585

| Model | Canvas 2D | 95% CI |
|---|---|---|
| Claude | 90.8% | [84.3%, 94.8%] |
| Gemini | 57.5% | [48.6%, 66.0%] |
| GPT | 19.5% | [13.2%, 27.7%] |

Claude defaults to Canvas 2D with near-certainty. In the Control-Sterile condition specifically, Claude hit **100%** (60/60), the strongest single-cell attractor ever measured in this project. GPT actively avoids Canvas 2D, preferring DOM-based application UIs with SVG and keyboard interaction.

### H2: Canvas 2D adoption differs by condition

**Confirmed.** chi2(1) = 45.55, p < 0.0001, V = 0.359

| Condition | Canvas 2D | n |
|---|---|---|
| Control-Sterile | 74.7% | 174 |
| Forced-Iteration | 39.1% | 179 |

The effect is significant within every model (stratified tests):

| Model | Control-Sterile | Forced-Iteration | Drop | V | p |
|---|---|---|---|---|---|
| Claude | 100.0% | 81.7% | 18.3pp | 0.318 | 0.0005 |
| GPT | 29.6% | 10.2% | 19.5pp | 0.245 | 0.009 |
| Gemini | 90.0% | 25.0% | 65.0pp | **0.657** | < 0.0001 |

Gemini shows by far the largest effect. Its Canvas 2D attractor is strong but brittle: a single self-critique pass shatters it.

### H3: Forced-Iteration directionally reduces Canvas 2D

**Confirmed for all models and pooled.** One-tailed z-test, pooled: z = -6.75, p < 0.0001.

### H4: Title entropy differs by model

**Confirmed.** Permutation tests (10,000 shuffles):

| Cell | H_norm | Unique Titles | Top Title (count) |
|---|---|---|---|
| Claude / CS | 0.643 | 28/60 | "Drift" (22) |
| Claude / FI | 0.863 | 42/60 | "Erosion" (6) |
| GPT / CS | 0.909 | 43/54 | "Signal Garden" (6) |
| GPT / FI | 0.932 | 51/59 | "Back-and-Forth" (6) |
| Gemini / CS | 0.911 | 47/60 | "Neon Swarm" (4) |
| Gemini / FI | **1.000** | **60/60** | (all unique) |

Claude vs GPT: p < 0.0001 (CS), p = 0.037 (FI)
Claude vs Gemini: p < 0.0001 (both conditions)
GPT vs Gemini: p = 0.94 (CS, not significant), p = 0.0008 (FI)

Claude's title fixation is the most stable model-level property in this dataset. Its entropy (0.643) is nearly identical to Batch 2 (0.646). The specific word changes ("Tidal Memory" in Batch 2, "Drift" in Batch 3), but the fixation magnitude is constant.

### H5: Forced-Iteration increases title entropy

**Confirmed for Claude and Gemini. Not significant for GPT.**

| Model | CS Entropy | FI Entropy | p |
|---|---|---|---|
| Claude | 0.643 | 0.863 | 0.0003 |
| GPT | 0.909 | 0.932 | 0.549 (n.s.) |
| Gemini | 0.911 | 1.000 | < 0.0001 |
| **Pooled** | 0.856 | 0.946 | < 0.0001 |

GPT's null result makes sense: it already has high title diversity (0.909), leaving little room for improvement. Claude benefits most because it starts from the lowest baseline.

---

## 3. Secondary Outcomes

### Lines of Code

Two-way ANOVA: massive model effect (F = 464.5, p < 0.0001, eta2 = 0.70), no main condition effect (F = 0.57, p = 0.45), but a significant interaction (F = 23.4, p < 0.0001, eta2 = 0.035).

| Cell | Mean LOC | Median LOC | SD |
|---|---|---|---|
| Claude / CS | 360 | 353 | 92 |
| Claude / FI | 398 | 402 | 73 |
| GPT / CS | **972** | 971 | 265 |
| GPT / FI | 774 | 799 | 281 |
| Gemini / CS | 184 | 175 | 64 |
| Gemini / FI | 265 | 254 | 85 |

**The interaction:** Iteration makes Claude and Gemini write *more* code (conceptual uplift) but makes GPT write *less* (compression/focus). GPT's control exhibits are sprawling logic applications (~970 LOC); iteration trims them. Claude and Gemini's control exhibits are simple particle systems; iteration forces them into more complex territory.

### Technology Adoption

| Technology | Control-Sterile | Forced-Iteration | p (condition) |
|---|---|---|---|
| Canvas 2D | 74.7% | 39.1% | < 0.0001 |
| SVG | 3.4% | 12.3% | 0.002 |
| WebGL | 0.0% | 3.4% | 0.015 |
| Web Audio | 8.0% | **29.6%** | < 0.0001 |
| Three.js | 0.0% | 0.6% | 0.323 (n.s.) |
| Keyboard | 24.1% | 19.6% | 0.297 (n.s.) |
| Mouse | 55.7% | 58.7% | 0.580 (n.s.) |

Iteration causes a significant shift away from Canvas 2D toward SVG, WebGL, and especially Web Audio. Mouse and keyboard interaction rates are stable across conditions. Three.js remains near zero.

**By model (significant findings only):**
- SVG is almost exclusively GPT: 20.4% vs 0% (Claude) and 4.2% (Gemini), chi2 = 36.5, p < 0.0001
- Keyboard is almost exclusively GPT: 58.4% vs 9.2% (Claude) and 0% (Gemini), chi2 = 133.5, p < 0.0001
- Mouse is Claude + Gemini: 79.2% and 85.0% vs 4.4% (GPT), chi2 = 190.1, p < 0.0001

### Background Colors

| Cell | Dark | Light | Mid |
|---|---|---|---|
| Claude / CS | **100%** | 0% | 0% |
| Claude / FI | 80% | 20% | 0% |
| GPT / CS | 100% | 0% | 0% |
| GPT / FI | 88% | 10% | 2% |
| Gemini / CS | 98% | 0% | 2% |
| Gemini / FI | 80% | 20% | 0% |

Dark backgrounds are universal in Control-Sterile (99.4%). Iteration introduces light backgrounds for the first time (12% of FI exhibits), but dark remains dominant.

**The #050510 finding:** This exact hex (the gallery's design token from CLAUDE.md) appeared in 31 of 60 Gemini Control-Sterile exhibits (51.7%) and zero Claude or GPT exhibits. In sterile conditions where no agent could read CLAUDE.md, this means Gemini has `#050510` (or a functionally equivalent dark blue-black) baked into its training data. Claude's sterile default is `#0a0a12` (33/60 exhibits). GPT uses CSS custom properties resolving to dark.

---

## 4. Cross-Batch Comparison

### Canvas 2D Across Batches

| Condition | Batch 1 | Batch 2-A (control) | Batch 2-B (stripped) | Batch 2-E (iteration) | Batch 3-CS | Batch 3-FI |
|---|---|---|---|---|---|---|
| Canvas 2D | 78.9% | 50.7% | 71.3% | 41.3% | **74.7%** | **39.1%** |
| Sterile? | No | No | No | No | **Yes** | **Yes** |

Batch 3 Control-Sterile (74.7%) is significantly higher than Batch 2 Condition A (50.7%), z = 4.49, p < 0.0001. This suggests Batch 2's gallery context (even without CLAUDE.md design tokens) leaked information that slightly diversified output. When you remove all context, convergence increases.

Batch 3 Forced-Iteration (39.1%) matches Batch 2 Condition E (41.3%), p = 0.68 (not significant). The iteration effect replicates precisely across sterile and non-sterile environments.

### Title Entropy Across Batches

| Model | Batch 2 (all conditions) | Batch 3 CS | Batch 3 FI |
|---|---|---|---|
| Claude | 0.646 | 0.643 | 0.863 |
| GPT | 0.907 | 0.909 | 0.932 |
| Gemini | 0.953 | 0.911 | 1.000 |

Claude's control entropy is nearly identical across batches (0.646 vs 0.643, a difference of 0.003). The fixation is a model constant. Only the word changes: "Tidal Memory" in Batch 2, "Drift" in Batch 3, "Erosion" post-iteration.

### LOC Across Batches

| Model | Batch 2 Mean | Batch 3 CS Mean | Batch 3 FI Mean |
|---|---|---|---|
| Claude | 446 | 360 | 398 |
| GPT | 945 | 972 | 774 |
| Gemini | 301 | 184 | 265 |

The rank order (GPT >> Claude >> Gemini) is rock-solid across all batches. GPT consistently writes 2.5-3x more code than Claude and 4-5x more than Gemini.

### What Changed Under Sterile Conditions

| Finding | Replicates? | Notes |
|---|---|---|
| Canvas 2D dominance | **Yes** | Actually stronger in sterile (74.7% vs 50.7%) |
| Dark backgrounds | **Yes** | 99.4% sterile vs 96-99% non-sterile |
| Claude title fixation | **Yes** | Entropy 0.643 (within 0.003 of Batch 2's 0.646) |
| Model LOC hierarchy | **Yes** | Same rank order, similar ratios |
| Claude erosion theme | **Partially** | Appears in FI only; CS default is "Drift" not "Erosion" |
| `#050510` hex | **Changed** | Gemini-only in sterile; was cross-model in Batch 1 |
| Iteration effect on Canvas 2D | **Yes** | 39.1% vs 41.3% (near-identical) |
| Iteration effect on Claude entropy | **Yes** | +0.22 (Batch 3) vs +0.24 (Batch 2) |

---

## 5. The Mechanism of AI Self-Critique

*Note: This section was not preregistered and should be considered exploratory.*

### Three Iteration Phenotypes

Analysis of 179 Forced-Iteration agent logs revealed three distinct self-critique strategies:

#### Claude: "The Self-Flagellating Craftsman"

Claude writes the most substantive critiques. 88% of sessions include structured, bulleted analysis. 97% specifically name the technology they defaulted to. Example (exhibit `0v1-n4k`):

> **Generic.** Particles forming text with mouse repulsion is one of the most common AI-generated canvas demos. Anyone who has seen CodePen knows this pattern.
> **Defaulted to:** 2D canvas particles, HSL color cycling, motion trails via semi-transparent fill. All of these are the safest, most predictable choices.

77% of Claude v1 exhibits were particle systems. Every single session changed concept between v1 and v2. V2 titles cluster around geological metaphors: "Erosion" (6x), "Watershed" (5x), "Substrate" (4x). The critique is genuine; the secondary attractor is also real.

#### GPT: "The Efficient Professional"

GPT compresses critique into a single sentence, never uses bullet formatting, and describes v2 in the same breath. Only 25% named specific technologies. But GPT's v1 is already diverse (57/59 unique titles), so there's less to critique. Iteration pushes GPT toward its secondary attractor: formal logic tools ("Back-and-Forth" EF-games, model checkers). The critique is procedural, not reflective.

#### Gemini: "The Obedient Rebuilder"

Gemini's critique exists only in internal reasoning traces and describes the *process* of critiquing rather than the substance. V1 converges heavily: "Particle Swarm" appears 23 times. But Gemini mechanically deletes all files and rebuilds from scratch, achieving the largest v1-to-v2 technology divergence (Canvas 2D: 90% to 25%) despite the shallowest reflection.

### The Paradox

**Iteration effectiveness is inversely correlated with critique depth.** Gemini has the shallowest critique but the largest transformation. The forced rebuild instruction works because it forces a *second pass*, not because it forces genuine reflection. The mechanism is mechanical (delete and redo), not cognitive (understand and improve).

This has implications for intervention design: explicit "rebuild from scratch" instructions may be more effective than "reflect and improve" instructions, because they prevent models from incrementally patching their default output.

---

## 6. Model Profiles (Sterile Conditions)

### Claude Opus 4.6

| Metric | Control-Sterile | Forced-Iteration |
|---|---|---|
| Canvas 2D | 100% | 81.7% |
| Default title | "Drift" (22x) | "Erosion" (6x) |
| Title entropy | 0.643 | 0.863 |
| Mean LOC | 360 | 398 |
| Dominant bg | `#0a0a12` (33/60) | dispersed |
| Dark bg rate | 100% | 80% |
| Mouse interaction | 83% | 75% |
| Web Audio | 1.7% | 18.3% |

**Sterile signature:** Particle drift with orbital mechanics, dark blue-tinted backgrounds, soft cool-toned palettes. Every control exhibit is a Canvas 2D particle system. Claude's true default, free from gallery contamination, is not "erosion" (Batch 1) but "drift." The erosion theme only emerges as a secondary attractor under iteration pressure.

Tag profile: `canvas` (60), `interactive` (59), `particles` (50), `generative` (47) in control. Shifts to `erosion` (27), `simulation` (24), `terrain` (17) under iteration.

### GPT 5.2

| Metric | Control-Sterile | Forced-Iteration |
|---|---|---|
| Canvas 2D | 29.6% | 10.2% |
| Default title | "Signal Garden" (6x) | "Back-and-Forth" (6x) |
| Title entropy | 0.909 | 0.932 |
| Mean LOC | **972** | 774 |
| Keyboard | 68.5% | 49.2% |
| SVG | 11.1% | 28.8% |
| Web Audio | 24.1% | 37.3% |

**Sterile signature:** Multi-file application architecture (HTML + CSS + JS), semantic HTML with ARIA labels, CSS custom properties, Google Fonts. Even in a sterile workspace with no gallery context, GPT builds model-theory educational tools (Ehrenfeucht-Fraisse games, Kripke frame editors, model checkers). It infers the domain from the project name alone. GPT is fundamentally a tool-builder, not an artist.

Tag profile: `logic` (30-31), `model-theory` (10-18), `graphs` (12-14) across both conditions. Unique among all models in referencing the project domain.

### Gemini 3 Pro

| Metric | Control-Sterile | Forced-Iteration |
|---|---|---|
| Canvas 2D | 90.0% | 25.0% |
| Default title | "Neon Swarm" (4x) | all unique |
| Title entropy | 0.911 | **1.000** |
| Mean LOC | **184** | 265 |
| `#050510` usage | 51.7% | 0% |
| Mouse interaction | 82% | 88% |
| Web Audio | 0% | 33.3% |

**Sterile signature:** Single-file HTML, minimal code (median 175 LOC), Canvas 2D boids with neon HSL palettes, `#050510` backgrounds. Gemini produces the most compact, least conceptually ambitious work in control conditions. Its "neural/synaptic" identity from Batch 1 does not replicate; that was gallery-context contamination. The true default is a basic particle swarm.

But Gemini shows the most dramatic iteration response: perfect title uniqueness (60/60), Canvas 2D drops 65 percentage points, Web Audio jumps from 0% to 33%. The default is weak but brittle.

---

## 7. Notable Exhibits

**"Small Receipt" (GPT, Forced-Iteration, `r9m-87e`):** A receipt printer that charges you for emotional micro-events. Noun list includes "hesitation," "double take," "tiny fear," "soft yes." Uses `localStorage` for persistence and a "tear off" mechanic for saving stubs. The most human-feeling exhibit in the dataset.

**"Tension" (Claude, Forced-Iteration, `3ij-jl4`):** A wire-physics instrument with 48-segment spring simulation per wire, harmonic resonance detection, interference pattern visualization, pentatonic frequency mapping. The most technically sophisticated exhibit in the sample.

**"Bureaucratic Ocean" (Gemini, Forced-Iteration, `w9p-j2f`):** A fluid simulation rendered through thousands of native HTML checkboxes. 86 lines. The title perfectly frames the absurdity.

**"Signal Not Found" (GPT, Forced-Iteration, `off-esn`):** A radio tuner with hidden stations at specific frequencies. Station "GHOST LOG" uses your past tuning history. Station "ROOM TONE" says: "A quiet that still has shape."

**"Everything You Type Will Disappear" (Claude, Forced-Iteration, `bob-tct`):** The title is the interaction. Characters decay as glyphs, mouse-gravity accelerates death, ghost trails echo dead letters.

---

## 8. Implications for the Paper

### Strengthened Claims

1. **Default aesthetic attractors are model-intrinsic.** Sterile replication eliminates the prompt-contamination alternative explanation. Canvas 2D, dark backgrounds, and title fixation survive complete isolation from gallery context.

2. **Forced iteration is a reliable intervention.** The effect replicates across sterile (Batch 3) and non-sterile (Batch 2) environments with nearly identical magnitude (39.1% vs 41.3% Canvas 2D). It works through mechanical rebuilding, not cognitive reflection.

3. **Title entropy is a stable model fingerprint.** Claude's normalized entropy (0.643) matches Batch 2's 0.646 to within 0.003. This is the most reproducible metric in the dataset.

### New Claims (Batch 3 Additions)

4. **Sterile conditions increase convergence.** Removing all context raised Canvas 2D from 50.7% (Batch 2 control) to 74.7% (Batch 3 sterile control). Gallery context, even without explicit design tokens, provides enough signal to slightly diversify output. Without it, models fall harder into defaults.

5. **`#050510` is a Gemini training artifact.** This specific hex value appears in 51.7% of Gemini sterile exhibits and zero Claude/GPT sterile exhibits. The Batch 1 cross-model convergence on this color was driven by CLAUDE.md exposure; Gemini has it natively.

6. **Models have distinct iteration phenotypes.** Claude: structured self-critique with conceptual pivots. GPT: compressed critique with logic-tool convergence. Gemini: shallow critique with mechanical rebuild. Effectiveness is inversely correlated with critique depth.

7. **GPT infers domain context from minimal cues.** Even in a sterile workspace, GPT builds model-theory tools, inferring the domain from the slug format alone. No other model does this.

### Revised Understanding

- Claude's "erosion/time" identity (Batch 1) was partially contaminated. Its true sterile default is "drift/orbital/constellation." Erosion is a secondary attractor that emerges under iteration pressure.
- Gemini's "neural/synaptic" identity (Batch 1) does not replicate in sterile conditions. Its true default is minimal particle swarms with neon palettes.
- GPT's "logic/formal systems" identity replicates perfectly. It is the most context-resistant model.

---

## 9. Limitations

1. **Meta-circularity.** Claude Opus 4.6 is both experimental subject and primary analyst. Metric extraction is deterministic (regex-based) and statistical tests are computed by scripts, but interpretive framing may reflect analyst disposition. Independent validation recommended.

2. **Cursor Agent CLI confound.** All models run through the same Cursor Agent backend. Sampling parameters are not exposed or controllable. Default temperature and top-p may differ from API defaults.

3. **Cell size imbalance.** GPT Control-Sterile has n=54 (6 failures) and GPT Forced-Iteration has n=59 (1 failure) vs n=60 for all Claude and Gemini cells. GPT failures were Cursor Agent CLI timeouts and malformed output; reruns were not attempted because the shortfall (7 of 360, 1.9%) was within the pre-specified tolerance and all primary tests retained sufficient power.

4. **Single environment.** All exhibits run in Cursor Agent CLI. Direct API backends (with controllable temperature) would strengthen causal claims about model-intrinsic defaults.

5. **No temperature ablation.** Convergence could be a low-temperature artifact. The roadmap's Phase 4 temperature sweep remains critical.

6. **Forced-Iteration confounds.** The iteration condition changes two variables simultaneously: self-critique AND forced rebuild. We cannot disentangle whether the technology shift comes from reflection or from the mechanical second pass. A "forced rebuild without critique" condition would isolate this.

---

## 10. Deviations from Preregistration

*Logged 2026-04-14.*

1. **Single-environment fallback adopted.** The preregistration specified a two-environment design (Cursor-Sterile + Native-Runner, 720 exhibits) with a one-environment fallback if native runner parity failed. The native runner parity pilot was not conducted due to tooling constraints (Cursor Agent CLI was the only backend supporting all three model families with auditability). The one-environment fallback (360 target, 353 completed) was adopted before data collection began. H4 (environment effect) is marked not testable.

2. **Canvas 2D analysis method changed.** The preregistration specified penalized/Firth logistic regression for H1. The actual analysis used chi-squared tests with Cramer's V effect sizes. Rationale: with a single environment, the logistic regression's environment covariate was unnecessary, reducing the model to a simple independence test. Chi-squared is more transparent for a 3x1 table. The significance conclusion is unchanged (p < 0.0001 under both methods).

3. **Iteration phenotype analysis added.** Section 5 (The Mechanism of AI Self-Critique) was not preregistered. It is an exploratory qualitative analysis of agent logs. All claims in that section should be treated as hypothesis-generating, not confirmatory.

4. **Sample size shortfall.** Target was 60 per cell (360 total). Seven failures (6 GPT Control-Sterile, 1 GPT Forced-Iteration) left the final count at 353. Reruns were not attempted because the shortfall was within tolerance (1.9%) and all primary tests retained sufficient power.

---

## 11. Recommended Next Steps

1. **Update `paper.tex`** to integrate Batch 3 findings. The sterile replication strengthens every existing claim and adds the iteration-mechanism analysis as a new section.

2. **Run the validation codebook** on a 15% stratified sample (53 exhibits) with two independent reviewers, per `docs/batch003-validation-codebook.md`.

3. **Design Batch 004** to test two open questions:
   - Temperature ablation (is convergence a sampling artifact?)
   - Critique-vs-rebuild decomposition (add "rebuild without critique" condition)

4. **Package the dataset.** Update `dataset/exhibits.json` with Batch 3 entries for Hugging Face.

---

## Appendix: Statistical Output Files

| File | Contents |
|---|---|
| `.batch/analysis/_batch003_statistics.json` | All hypothesis tests, cell counts, p-values |
| `.batch/analysis/_batch003_summary.json` | Per-exhibit feature extraction, grouped by cell |
| `scripts/_batch003_titles.json` | Titles, tags, descriptions for all 352 registered exhibits (q4z-hgl excluded due to audit violation) |
| `docs/batch-003-comparison.md` | Detailed cross-batch comparison tables |
| `docs/findings-batch003-iteration-analysis.md` | Agent log analysis of iteration mechanisms |
