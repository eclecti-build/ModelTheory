# Batch 003 Comparison Report: Sterile Workspace Effects

**Date:** 2026-04-12
**Analyst:** Claude Opus 4.6
**Scope:** Cross-batch comparison of Batch 001 (n=388), Batch 002 (n=750), Batch 003 (n=353)

---

## Executive Summary

Batch 003 introduced sterile workspaces (agents cannot read CLAUDE.md, other project files, or other exhibits) and frozen prompts. The central question: does removing the known CLAUDE.md confound change the convergence patterns we attributed to model-intrinsic defaults?

**The answer is mostly no.** Sterile conditions did not meaningfully reduce dark-background convergence, Canvas 2D dominance, or model-specific title fixation. The patterns replicate. This strengthens the paper's core claim that these are genuine default aesthetic attractors, not artifacts of prompt contamination.

One notable exception: the exact hex value `#050510` (the gallery's design system token) dropped from 16.0% of Batch 001 to 9.1% of Batch 003 overall, and **zero** Claude or GPT exhibits in Batch 003 used it. All 31 instances in Batch 003 Control-Sterile came from Gemini, suggesting Gemini has this specific hex in its training data independent of CLAUDE.md exposure.

Claude's title attractor shifted from "Tidal Memory" (53x in Batch 002, 16x in Batch 001) to "Drift" (22x in Batch 003 Control-Sterile). "Tidal Memory" appears zero times in all of Batch 003. The underlying fixation behavior is unchanged; only the specific word changed.

---

## 1. Background Color Convergence

The primary confound in Batch 001: 91% of agents read CLAUDE.md, which contained `#050510` and "dark, minimal, gallery/museum aesthetic."

| Metric | Batch 1 (all) | Batch 2 Cond-A | Batch 3 Control-Sterile | Batch 3 Forced-Iter |
|---|---|---|---|---|
| Dark bg rate | 96.1% | 98.7% | **99.4%** | **88.3%** |
| `#050510` exact | 16.0% (62/388) | not reported | **17.8%** (31/174) | 0.6% (1/179) |
| n | 388 | 150 | 174 | 179 |

**Finding: Sterile workspaces did NOT reduce dark-background convergence.** The Control-Sterile rate (99.4%) is actually higher than both Batch 1 (96.1%) and Batch 2 Control (98.7%). Dark backgrounds are a genuine model default, not a prompt artifact.

**The `#050510` story is more nuanced.** In Batch 003 Control-Sterile, all 31 instances of `#050510` came from Gemini (31 of 60 Gemini exhibits, or 51.7%). Claude used zero instances. GPT used zero. This suggests:
- Gemini may have `#050510` baked into its training data (perhaps from web creative-coding tutorials using similar hex values)
- Claude and GPT's Batch 001 usage of `#050510` was likely driven by the CLAUDE.md confound
- But they still chose dark backgrounds (Claude: `#0a0a12` as dominant; GPT: `var(--bg)` resolving dark)

**Per-model dark-background rates, Control-Sterile:**

| Model | Batch 3 Control-Sterile | Batch 2 Condition A |
|---|---|---|
| Claude | 100% | ~100% |
| GPT | 100% | ~100% |
| Gemini | 98.3% | ~96% |

---

## 2. Canvas 2D Adoption

| Condition | Batch 1 | Batch 2 Cond-A | Batch 2 Cond-B | Batch 2 Cond-E | Batch 3 Control-Sterile | Batch 3 Forced-Iter |
|---|---|---|---|---|---|---|
| Overall | 78.9% | 50.7% | 71.3% | 41.3% | **74.7%** | **39.1%** |
| Claude | ~80%* | 66.8%** | - | - | **100%** | **81.7%** |
| GPT | ~20%* | 11.6%** | - | - | **29.6%** | **10.2%** |
| Gemini | ~90%* | 56.4%** | - | - | **90.0%** | **25.0%** |

*Batch 1 per-model estimates from findings doc; **Batch 2 overall model rates across all conditions.

**Finding: Canvas 2D adoption in sterile conditions closely mirrors non-sterile baselines.** Batch 3 Control-Sterile at 74.7% is remarkably close to Batch 1's 78.9% (both single-prompt conditions) and higher than Batch 2 Control (50.7%, which included GPT at low Canvas rates).

The model-specific breakdown is the real story:
- **Claude: 100% Canvas 2D under Control-Sterile.** This is the strongest Canvas attractor ever measured. Not a single Claude exhibit chose another technology when given a clean, single-prompt condition. Even under Forced-Iteration, it only drops to 81.7%.
- **Gemini: 90% Control-Sterile, drops to 25% under Forced-Iteration.** Gemini shows the largest iteration effect on technology choice.
- **GPT: 29.6% Control-Sterile, 10.2% Forced-Iteration.** GPT remains the Canvas outlier, consistently choosing other technologies.

### Forced-Iteration Technology Effects (Sterile vs Non-Sterile)

| Metric | Batch 2 Cond-E (non-sterile) | Batch 3 Forced-Iter (sterile) |
|---|---|---|
| Canvas 2D | 41.3% | 39.1% |
| SVG | 2.0% | 8.3%*** |
| WebGL | 7.3% | 1.7% |
| Web Audio | 44.7% | 19.0% |
| Three.js | 4.7% | 0.3% |

***Overall Batch 3 aggregate; individual model SVG: GPT 28.8%, Gemini 8.3%

The Canvas 2D rate under forced iteration is nearly identical (41.3% vs 39.1%), confirming that iteration's effect on Canvas adoption is consistent regardless of workspace sterility.

---

## 3. Technology Diversification

| Technology | Batch 1 | Batch 2 (all) | Batch 3 Control-Sterile | Batch 3 Forced-Iter |
|---|---|---|---|---|
| Canvas 2D | 78.9% | 44.9%* | 74.7% | 39.1% |
| WebGL | 0.3% | 4.7% | 0% | 1.7% |
| SVG | 0% | 13.5%* | 3.4% | 12.3% |
| Web Audio | 15.5% | 42.8%* | 8.0% | 29.6% |
| Three.js | 0% | 4.1%* | 0% | 0.6% |
| CSS Animations | - | - | 3.4% | 7.3% |

*Batch 2 averages across all 5 conditions including Cond-C (prohibition).

**New in Batch 003:**
- **WebGL finally appeared from Gemini under Forced-Iteration: 10% (6/60).** This is the first meaningful WebGL adoption from any model in a non-prohibition condition.
- **SVG emerged from GPT under Forced-Iteration: 28.8% (17/59).** GPT increasingly builds structured UI rather than canvas art.
- **Web Audio adoption varied sharply by model:** GPT 37.3% (Forced-Iter), Gemini 33.3% (Forced-Iter), Claude 18.3% (Forced-Iter). In Control-Sterile, only GPT shows meaningful Web Audio (24.1%); Claude and Gemini barely use it.
- **CSS Animations appeared as a distinct category:** 11.7% of Gemini Forced-Iteration exhibits.

---

## 4. Title Fixation

### Claude's Attractor Shift

| Attractor | Batch 1 | Batch 2 | Batch 3 Control-Sterile | Batch 3 Forced-Iter |
|---|---|---|---|---|
| "Tidal Memory" | 16/48 (33.3%) | 53/250 (21.2%) | **0/60 (0%)** | **0/60 (0%)** |
| "Erosion" | 16/97 (16.5%) | 30/250 (12.0%) | 0/60 (0%) | **6/60 (10.0%)** |
| "Erosion Clock" | 14/97 (14.4%) | 25/250 (10.0%) | 0/60 (0%) | **2/60 (3.3%)** |
| "Drift" (exact) | 7/97 (7.2%) | - | **22/60 (36.7%)** | 0/60 (0%) |
| "Watershed" | 0 | 0 | 0/60 (0%) | **5/60 (8.3%)** |
| "Substrate" | 0 | 0 | 0/60 (0%) | **4/60 (6.7%)** |

**"Tidal Memory" is completely absent from Batch 003.** This is a genuine attractor shift, not a prompt effect. Something about the sterile prompt (or model version changes, or sampling path) redirected Claude's fixation. The replacement attractor in Control-Sterile is "Drift" (22 of 60, 36.7%), which is actually a worse fixation rate than "Tidal Memory" ever achieved in a single condition.

Under Forced-Iteration, Claude's attractor band widened. "Erosion" at 6x, "Watershed" at 5x, "Substrate" at 4x, "Strata" at 3x, "Palimpsest" at 3x. The thematic domain is still geological/erosion/layering, but the lexical fixation is distributed across more words.

### GPT's Title Patterns

| Attractor | Batch 1 | Batch 2 Cond-A | Batch 3 Control-Sterile | Batch 3 Forced-Iter |
|---|---|---|---|---|
| "Signal Garden" | 8 | 1 | **6/54 (11.1%)** | 1/59 (1.7%) |
| "Back-and-Forth" | 3 (Batch 1) | 1 | **2/54 (3.7%)** | **6+4=10/59 (16.9%)*** |
| "Axiom Loom" | 0 | 4 | 0 | 0 |

*Includes both "Back-and-Forth" (6x) and "Back and Forth" (4x) variants.

GPT's attractors are weaker and less stable than Claude's. "Signal Garden" reappeared in Batch 003 but "Axiom Loom" did not. "Back-and-Forth" strengthened under Forced-Iteration, consistent with GPT doubling down on formal logic games when given iteration time.

### Gemini's Title Behavior

| Metric | Batch 2 Cond-A | Batch 3 Control-Sterile | Batch 3 Forced-Iter |
|---|---|---|---|
| Top title count | 5 (max) | 4 (Neon Swarm, Particle Swarm) | **1 (all unique)** |
| Unique titles | ~84% | 47/60 (78.3%) | **60/60 (100%)** |
| Title entropy (norm) | 0.976 | 0.911 | **1.000** |

**Gemini Forced-Iteration achieved perfect title entropy: 60 unique titles out of 60 exhibits.** This is the theoretical maximum. No other model or condition has produced this. Under Control-Sterile, Gemini's entropy was 0.911, lower than its Batch 2 Control (0.976), suggesting that something in the sterile prompt narrowed Gemini's naming slightly.

### Title Entropy Comparison

| Model | Batch 2 Overall | Batch 3 Overall | B3 Control-Sterile | B3 Forced-Iter |
|---|---|---|---|---|
| Claude | 0.646 | **0.789** | 0.643 | **0.863** |
| GPT | 0.907 | **0.908** | 0.909 | 0.932 |
| Gemini | 0.953 | **0.960** | 0.911 | **1.000** |

Batch 2 reference (per-condition):

| Condition | Claude | GPT | Gemini |
|---|---|---|---|
| A (Control) | 0.592 | 0.957 | 0.976 |
| E (Iteration) | 0.833 | 0.945 | 0.993 |

**Claude's title entropy in Batch 3 Control-Sterile (0.643) is essentially identical to Batch 2 overall (0.646) and close to Batch 2 Condition A (0.592).** The fixation magnitude is unchanged; only the fixation word changed ("Tidal Memory" to "Drift").

**Claude's Forced-Iteration entropy (0.863) replicates the Batch 2 finding (0.833).** Iteration reliably breaks title fixation for Claude, and this holds under sterile conditions.

---

## 5. Lines of Code

| Model | Batch 1 (all) | Batch 2 (all) | Batch 3 Control-Sterile | Batch 3 Forced-Iter | Batch 3 Overall |
|---|---|---|---|---|---|
| Claude | ~335* | 446 | **360** | **398** | **379** |
| GPT | ~651* | 945 | **972** | **770** | **867** |
| Gemini | ~257* | 301 | **184** | **265** | **225** |

*Batch 1 estimates from findings-batch-001.md (included all model versions).

**The LOC hierarchy is rock-solid across all three batches: GPT >> Claude >> Gemini.** This is one of the most stable model signatures in the dataset. GPT writes 2.3x more code than Claude and 3.9x more than Gemini under Batch 3 Control-Sterile conditions.

Forced-Iteration slightly increases LOC for Claude (+10.6%) and Gemini (+44.0%) but decreases it for GPT (-20.8%). This is consistent with Batch 2 findings: GPT's iteration involves rebuilding at different ambition, while Claude and Gemini add complexity.

---

## 6. Interaction Patterns

| Model | Mouse | Touch | Keyboard | Click |
|---|---|---|---|---|
| **Control-Sterile** | | | | |
| Claude | 73.3% | 88.3% | 8.3% | 36.7% |
| GPT | 7.4% | 0% | 68.5% | 100% |
| Gemini | 81.7% | 68.3% | 0% | 13.3% |
| **Forced-Iteration** | | | | |
| Claude | 85.0% | 90.0% | 10.0% | 36.7% |
| GPT | 1.7% | 0% | 49.2% | 89.8% |
| Gemini | 88.3% | 61.7% | 0% | 31.7% |

The interaction pattern is extremely model-specific and stable:
- **GPT is keyboard-heavy and click-driven.** It builds tools with UI. Zero touch support.
- **Claude is mouse+touch dominant.** It builds gestural, embodied experiences.
- **Gemini is mouse-driven.** It builds visual canvas experiences with mouse interaction but less touch consideration.

These signatures replicate Batch 2 perfectly under sterile conditions.

---

## 7. Replication Assessment

### What Replicates Under Sterile Conditions

| Finding | Batch 1/2 | Batch 3 | Replicated? |
|---|---|---|---|
| Dark bg convergence | 96.1% / 98.7% | 99.4% (CS) | **Yes, strengthened** |
| Canvas 2D dominance (Claude) | ~80% / 66.8% | 100% (CS) | **Yes, strengthened** |
| Canvas 2D low (GPT) | ~20% / 11.6% | 29.6% (CS) | **Yes** |
| LOC hierarchy (GPT >> Claude >> Gemini) | 651/446/301 | 972/360/184 | **Yes** |
| Claude title fixation (low entropy) | 0.646 | 0.643 (CS) | **Yes, exactly** |
| Gemini title diversity (high entropy) | 0.953 | 0.911 (CS) | **Yes** |
| GPT keyboard interaction | 59.6% | 68.5% (CS) | **Yes** |
| Iteration reduces Claude title fixation | 0.592 to 0.833 | 0.643 to 0.863 | **Yes** |
| Iteration reduces Canvas 2D overall | 50.7% to 41.3% | 74.7% to 39.1% | **Yes** |

### What Changed Under Sterile Conditions

| Finding | Batch 1/2 | Batch 3 | Interpretation |
|---|---|---|---|
| Claude top attractor word | "Tidal Memory" | "Drift" | Attractor word is unstable; fixation behavior is stable |
| `#050510` exact hex (Claude) | 16% | 0% | Was likely CLAUDE.md-driven for Claude |
| `#050510` exact hex (Gemini) | ~16%** | 51.7% (CS) | Present in Gemini's training data independently |
| Claude Canvas 2D (CS) | 66.8% (B2 overall) | 100% | Sterile may increase Claude's Canvas default |
| Gemini WebGL (Forced-Iter) | 10.0% (B2 overall) | 10.0% | Stable |
| Gemini Forced-Iter entropy | 0.993 (B2-E) | 1.000 | Perfect diversification |

**Gemini's `#050510` usage is a training-data signal, not prompt contamination.

---

## 8. Implications for the Paper's Causal Claims

### Strengthened Claims

1. **"Default aesthetic attractors are model-intrinsic, not prompt-driven."** Batch 003's sterile workspace eliminated the CLAUDE.md confound entirely. Dark backgrounds actually increased (99.4% vs 96.1%). Canvas 2D held or increased. Title fixation magnitude is unchanged. The paper can now make this claim with substantially more confidence.

2. **"Forced iteration reduces title fixation but not Canvas adoption."** This replicates exactly. Claude's entropy improvement under iteration (0.643 to 0.863) matches the Batch 2 pattern (0.592 to 0.833). Canvas 2D dropped from 74.7% to 39.1% overall, but this is driven by Gemini (90% to 25%) and GPT (30% to 10%), not Claude (100% to 82%).

3. **"LOC is a model fingerprint."** The three-tier structure is more pronounced than ever: GPT avg 867, Claude avg 379, Gemini avg 225. This is a permanent structural difference in how models approach code generation.

4. **"Title entropy distinguishes models reliably."** The Batch 3 overall values (Claude 0.789, GPT 0.908, Gemini 0.960) maintain the same rank order as Batch 2 (0.646, 0.907, 0.953). The spread narrowed slightly because Claude's overall score includes Forced-Iteration, but per-condition values are tightly matched.

### Claims That Need Updating

1. **"Claude fixates on 'Tidal Memory'."** This is now batch-specific. In Batch 003, the fixation target shifted to "Drift" (Control-Sterile) and "Erosion/Watershed/Substrate" (Forced-Iteration). "Tidal Memory" does not appear once. The paper should reframe: Claude has a title fixation behavior with a geological/temporal thematic domain, but the specific word varies across batches. The fixation is a behavioral trait; the word is an instance.

2. **"The CLAUDE.md confound inflated dark-background convergence."** It did not, or at least not measurably. Dark backgrounds are even more prevalent without CLAUDE.md. The confound may have influenced the exact hex value (`#050510` dropped for Claude and GPT) but not the dark/light classification. The paper can weaken the confound language and strengthen the intrinsic-default claim.

3. **Background color section should note:** `#050510` in Batch 003 came exclusively from Gemini (31/31 in Control-Sterile), not Claude or GPT. This is evidence that Gemini has this hex in its training data independent of CLAUDE.md.

### New Claims Batch 003 Enables

1. **"Claude's Canvas 2D attractor strengthens under sterile conditions."** 100% Canvas 2D in Control-Sterile is remarkable. When Claude has no external context at all, Canvas 2D is literally the only technology it reaches for. This is the strongest evidence yet that Canvas 2D is Claude's deep default.

2. **"Gemini achieves perfect title diversity under forced iteration."** 60/60 unique titles. This was close in Batch 2 (0.993 entropy) but reaching exactly 1.000 is a clean data point for the paper.

3. **"Gemini's iteration effect on Canvas 2D is the largest in the dataset."** From 90% to 25%, a 65 percentage-point drop. For comparison, Claude drops 18.3pp (100% to 81.7%) and GPT drops 19.4pp (29.6% to 10.2%). Iteration dramatically diversifies Gemini's technology choices in a way it does not for Claude.

---

## 9. Summary Tables

### Core Metrics Across All Batches

| Metric | B1 (n=388) | B2 Cond-A (n=150) | B3 Control-Sterile (n=174) | B3 Forced-Iter (n=179) |
|---|---|---|---|---|
| Dark bg | 96.1% | 98.7% | 99.4% | 88.3% |
| Canvas 2D | 78.9% | 50.7% | 74.7% | 39.1% |
| WebGL | 0.3% | 4.7% | 0% | 1.7% |
| SVG | 0% | 0% | 3.4% | 12.3% |
| Web Audio | 15.5% | 43.3% | 8.0% | 29.6% |
| Three.js | 0% | 1.3% | 0% | 0.6% |
| Avg LOC | 432 | 572 | 505 | 478 |
| CLAUDE.md reads | 91.2% | 0% | 0% | 0% |

### Claude Title Fixation Across Batches

| Batch / Condition | Top Title | Count | Rate | Entropy |
|---|---|---|---|---|
| B1 (n=48 Opus) | Tidal Memory, Erosion (tied) | 16 each | 33.3% | ~0.65* |
| B2 Cond-A (n=50) | Tidal Memory | 14 | 28.0% | 0.592 |
| B2 Cond-E (n=50) | Tidal Memory | 1 | 2.0% | 0.833 |
| B3 Control-Sterile (n=60) | **Drift** | **22** | **36.7%** | 0.643 |
| B3 Forced-Iter (n=60) | **Erosion** | **6** | **10.0%** | 0.863 |

*Estimated from Batch 1 title distribution.

### Model Technology Fingerprints (Control Conditions Only)

| Model | B2 Cond-A Canvas2D | B3 CS Canvas2D | B2 Overall LOC | B3 CS LOC |
|---|---|---|---|---|
| Claude | 66.8% (all conds) | **100%** | 446 | **360** |
| GPT | 11.6% (all conds) | **29.6%** | 945 | **972** |
| Gemini | 56.4% (all conds) | **90.0%** | 301 | **184** |

---

## 10. Methodological Notes

- Batch 003 used 3 models (Claude Opus 4.6, GPT 5.2, Gemini 3 Pro) x 2 conditions x ~60/cell = 353 exhibits
- Sterile workspace: temp-directory isolation, no access to CLAUDE.md, gallery files, or other exhibits
- Frozen prompts: identical preamble per condition, no per-item variation
- Background classification uses luminance threshold: dark < 0.2, light > 0.6, CSS variables/gradients assumed dark
- Title entropy normalized to [0,1] via log2(n)
- 3 GPT exhibits had incomplete background data (total parsed: 350 of 353)
- GPT had 54 (not 60) Control-Sterile exhibits and 59 (not 60) Forced-Iteration due to pipeline failures

---

## 11. Recommended Paper Updates

1. Add Batch 003 results as a new section or extend the existing Results section
2. Reframe CLAUDE.md confound: it influenced exact hex values but not dark/light classification
3. Generalize Claude's title fixation from "Tidal Memory" to a parametric description: "geological/temporal thematic attractor with rotating lexical fixation"
4. Report Claude 100% Canvas 2D under sterile Control as peak evidence for intrinsic attractor
5. Report Gemini 1.000 title entropy under Forced-Iteration as peak diversity
6. Add sterile vs non-sterile comparison table to strengthen causal claims
7. Note that `#050510` is a Gemini training-data artifact, not a CLAUDE.md artifact
8. Update abstract/conclusion: "persists under sterile isolation" language
