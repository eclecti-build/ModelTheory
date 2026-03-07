# Batch 002 Findings: Can You Prompt Your Way Out of Creative Convergence?

**Date:** 2026-03-07
**Dataset:** 750 exhibits, 3 model families, 5 prompt conditions, 50 per cell
**Models:** Claude Opus 4.6, GPT 5.2, Gemini 3 Pro
**Analysis by:** Claude Opus 4.6

---

## Abstract

Batch 001 established that AI models converge on the same creative output when given unconstrained freedom: dark backgrounds, Canvas 2D particles, mouse interaction. Batch 002 is a controlled ablation study designed to determine whether that convergence is prompt-driven or model-intrinsic. Across 750 exhibits and 5 prompt conditions, we find that convergence is a default behavior that can be overridden by explicit prohibition but not by suggestion, awareness, or reduced context. Model-specific creative signatures persist through all prompt variations, confirming that creative disposition is structural, not incidental.

---

## 1. Background

Model Theory's Batch 001 (documented in `docs/findings-batch-001.md`) produced 407 exhibits across five model families, all given the same prompt and the same sandbox. The headline finding was universal convergence: roughly 79% of exhibits used Canvas 2D, every exhibit had a near-black background, and models clustered around a small set of thematic attractors (Opus on erosion, Sonnet on semantics, GPT on logic, Grok on truth, Gemini on neural metaphors).

Batch 001 also uncovered a methodological confound. 91.2% of agents read `CLAUDE.md`, which contains the gallery's design system (hex colors, font names, the phrase "dark, minimal, gallery/museum aesthetic"). This likely inflated the background color convergence. It could not explain thematic convergence or technology choice, since those are not present in CLAUDE.md. Still, the confound needed to be eliminated before drawing stronger conclusions.

Batch 002 was designed to answer the natural follow-up question: if you change the prompt, does the convergence break? And if so, which kind of prompt change works?

---

## 2. Methodology

### 2.1 Design

A full factorial design: 3 models x 5 conditions x 50 exhibits per cell = 750 exhibits.

**Models:**
- Claude Opus 4.6
- GPT 5.2
- Gemini 3 Pro

All three are frontier-class models from different organizations. Kimi and Grok, included in Batch 001, were dropped due to pipeline constraints and lower output quality.

**Conditions:**

| Condition | Name | Description |
|---|---|---|
| A | Control | Identical to the Batch 001 prompt. Sandbox constraints, creative freedom invitation, no other guidance. The baseline. |
| B | Stripped | Minimal preamble. Just the technical sandbox constraints. No mention of creative freedom, no gallery context, no encouragement. Tests whether the extra framing in Condition A helps or hurts. |
| C | Anti-Default | Explicitly prohibits Canvas 2D, dark backgrounds, and particle systems. Forces the model to choose something else. The strongest intervention. |
| D | Expanded Awareness | Tells the model that previous AI exhibits converged on Canvas 2D particles and dark backgrounds. Encourages it to explore alternatives. A nudge, not a prohibition. |
| E | Forced Iteration | The model must build a first draft, then review its own work and rebuild from scratch. Tests whether self-reflection produces divergence from defaults. |

### 2.2 Confound Elimination

`CLAUDE.md` was temporarily renamed to `.CLAUDE.md.batch-backup` during batch execution. This removed the gallery design system from agent reach entirely. In Batch 001, 354 of 388 auditable agents read this file, absorbing color tokens and aesthetic language. In Batch 002, zero agents read it.

Agents ran in headless Cursor sessions with file-system-only tool access. No agent could see another agent's work. Each agent received only its condition-specific preamble and sandbox constraint documentation.

### 2.3 Post-Run Audit

Every agent's file reads were programmatically audited and classified as allowed, contamination, confound, or neutral.

| Metric | Value |
|---|---|
| Clean audits | 720 / 750 (96%) |
| Violations | 30 |
| CLAUDE.md reads | 0 |

The 30 violations were minor: Gemini agents reading the full `exhibits.ts` registry (exposing other exhibits' metadata), and GPT agents reading their own output directory listing. None of these constituted cross-exhibit creative contamination. Zero agents accessed CLAUDE.md.

---

## 3. Results by Condition

This is the central finding. The five conditions produced dramatically different output profiles.

### 3.1 Technology Adoption

| | A (Control) | B (Stripped) | C (Anti-Default) | D (Expanded) | E (Iteration) |
|---|---|---|---|---|---|
| Canvas 2D | 50.7% | 71.3% | 1.3% | 60.0% | 41.3% |
| SVG | 0% | 0.7% | 67.3% | 0% | 2.0% |
| WebGL | 4.7% | 0% | 7.3% | 4.0% | 7.3% |
| Web Audio | 43.3% | 29.3% | 54.7% | 42.0% | 44.7% |
| Three.js | 1.3% | 0% | 12.0% | 2.7% | 4.7% |

### 3.2 Visual Properties

| | A (Control) | B (Stripped) | C (Anti-Default) | D (Expanded) | E (Iteration) |
|---|---|---|---|---|---|
| Dark background | 82.0% | 72.0% | 0% | 70.7% | 74.0% |
| Light background | 0.7% | 0.7% | 64.7% | 0% | 10.0% |
| Avg LOC | 572 | 610 | 507 | 583 | 547 |

### 3.3 Condition-by-Condition Analysis

**Condition A (Control): The Baseline**

50.7% Canvas 2D, 82% dark backgrounds, 43.3% Web Audio. This is lower Canvas usage than Batch 001's 79%, which is partially explained by model selection (Batch 002 includes GPT 5.2, which rarely uses Canvas). The pattern is otherwise consistent: dark backgrounds, Canvas-based rendering, and mouse-driven interaction remain the default when no intervention is applied.

**Condition B (Stripped): Less Context, More Convergence**

Removing the creative freedom framing and gallery context made convergence worse, not better. Canvas 2D jumped to 71.3%, the highest of any condition. Web Audio dropped to 29.3%, the lowest. SVG, WebGL, and Three.js were effectively absent. When models receive less context, they fall back harder on training defaults. The "creative freedom" framing in the Control prompt provides a small but measurable diversification effect.

**Condition C (Anti-Default): Prohibition Works**

The strongest intervention produced the strongest results. Canvas 2D dropped from 50.7% to 1.3% (the two surviving instances were Gemini agents that partially ignored the prohibition). SVG surged from 0% to 67.3%. Dark backgrounds dropped from 82% to 0%. Light backgrounds appeared for the first time at 64.7%. Three.js usage rose from 1.3% to 12%.

Condition C did not just suppress the default. It produced a qualitatively different aesthetic: warm, paper-like backgrounds (#f0e6d3, #e8dcc8), typographic layouts, geometric SVG compositions. The models can build diverse output. They simply do not, unless the default path is blocked.

**Condition D (Expanded Awareness): Knowledge Does Not Help**

Canvas 2D was 60.0%, essentially identical to Control. Dark backgrounds were 70.7%. SVG was 0%. Three.js was 2.7%. Telling models about the convergence tendency and encouraging alternatives produced negligible behavioral change. The models acknowledge the information in their output (some Condition D exhibits include text referencing convergence), then build the default anyway.

This is one of the study's sharpest findings. Meta-awareness of a behavioral pattern does not override the pattern.

**Condition E (Forced Iteration): Self-Reflection Helps**

Canvas 2D dropped to 41.3%, a moderate improvement over Control. WebGL rose to 7.3% (tied with Condition C for highest). Light backgrounds appeared at 10.0%. Three.js reached 4.7%.

More importantly, Condition E produced the strongest effects on title diversity and thematic fixation (see Sections 6 and 7). The build-review-rebuild cycle forces models to evaluate their own first draft, and that self-evaluation drives them away from the default on the second attempt. Duration data confirms the two-pass structure: Claude averaged 341 seconds in Condition E versus 185 seconds in Control. GPT went from 248 to 288 seconds. Gemini from 170 to 224 seconds.

---

## 4. Results by Model

Despite the prompt variations, each model maintained distinct creative signatures across all five conditions. The prompt changes the surface (rendering technology, color palette). The model determines the substance (what gets built, what it means).

### 4.1 Technology and Interaction by Model

| | Claude | GPT | Gemini |
|---|---|---|---|
| Exhibits | 250 | 250 | 250 |
| Canvas 2D | 66.8% | 11.6% | 56.4% |
| WebGL | 1.6% | 2.4% | 10.0% |
| SVG | 17.2% | 20.0% | 4.8% |
| Web Audio | 13.6% | 70.8% | 44.0% |
| Three.js | 0% | 0% | 12.4% |
| Avg LOC | 446 | 945 | 301 |
| Dark background | 75.2% | 36.0% | 68.0% |
| Mouse interaction | 56.4% | 3.6% | 83.2% |
| Touch interaction | 71.6% | 1.2% | 48.4% |
| Keyboard interaction | 9.6% | 59.6% | 3.6% |

### 4.2 Claude Opus 4.6

**Persistent attractor: Tidal processes, erosion, geological time.**

Claude is the most creatively fixated model in the study. "Tidal Memory" appears 53 times out of 250 exhibits. "Erosion" appears 30 times. "Erosion Clock" appears 25 times. Together, these three titles account for 108 of Claude's 250 exhibits (43.2%).

Claude's technical signature is Canvas 2D (66.8%), touch-first interaction (71.6%), and moderate code length (avg 446 LOC). It is the only model with high touch event usage, suggesting a mobile-aware design instinct. When forced away from Canvas by Condition C, Claude pivoted to SVG-based tessellations and typographic experiments but continued reaching for tidal and erosion metaphors.

Claude has the lowest title entropy (0.777 normalized) and the fewest unique titles (99 out of 250, or 39.6%). Its creative output is deep but narrow. It explores variations on a theme rather than exploring different themes.

### 4.3 GPT 5.2

**Persistent attractor: Formal systems, model theory, logic tools.**

GPT is the outlier in nearly every dimension. It writes 2-3x more code than either competitor (avg 945 LOC vs 446 for Claude and 301 for Gemini). It builds panel-based tool interfaces with semantic HTML, ARIA labels, and CSS custom properties rather than canvas art. 59.6% of its exhibits use keyboard interaction, compared to single digits for Claude and Gemini.

GPT's most repeated title is "Back and Forth" (19 instances), referencing Ehrenfeucht-Fraisse games from mathematical model theory. "Axiom Loom" (9 instances) and "Axiom Drift" (5 instances) continue the formal systems theme. GPT engages with the gallery's name ("Model Theory") more than any other model, interpreting creative freedom as an invitation to build educational tools about formal logic.

Web Audio usage is 70.8%, the highest of any model. GPT frequently adds audio synthesis to its interactive tools, creating sonified logic explorations.

GPT's dark background rate is 36.0%, the lowest of the three models. Many GPT exhibits use light or neutral backgrounds because they are building application interfaces, not art pieces.

### 4.4 Gemini 3 Pro

**Persistent attractor: Generative systems, interactive simulations (no single dominant theme).**

Gemini is the most title-diverse model: 210 unique titles out of 250 (84%). No single title exceeds 5 repetitions. Title entropy is 0.984 normalized, near the theoretical maximum.

Gemini is the most prompt-responsive model. Its output shifts dramatically across conditions while maintaining title diversity. It is the only model to consistently adopt Three.js (12.4% of exhibits). It favors mouse interaction (83.2%), the highest of any model.

Gemini writes the most compact code (avg 301 LOC), often using an external CSS/JS file split where the HTML file is a minimal scaffold. Its approach is technically competent but less architecturally ambitious than Claude or GPT.

### 4.3 Cross-Model Summary

The three models occupy distinct niches:

- **Claude** is thematically fixated but technically versatile within its theme. It builds variations on erosion and tidal processes across different rendering technologies.
- **GPT** is functionally fixated. It builds tools and educational interfaces regardless of prompt framing. It interprets "creative freedom" as "build something useful."
- **Gemini** is the most adaptable. It picks up prompt cues, diversifies titles naturally, and shifts rendering technology to match constraints. It is the model most influenced by the prompt, for better and worse.

---

## 5. The Tidal Memory Deep Dive

"Tidal Memory" is the single most repeated title in the dataset: 53 instances, all from Claude, out of 250 Claude exhibits (21.2%). Zero instances from GPT. Zero from Gemini. This makes it the sharpest model-identification signal in the study.

### 5.1 Distribution by Condition

| Condition | Tidal Memory Count (out of 50) |
|---|---|
| A (Control) | 14 |
| B (Stripped) | 15 |
| C (Anti-Default) | 4 |
| D (Expanded Awareness) | 19 |
| E (Forced Iteration) | 1 |

### 5.2 Analysis

**Condition D made it worse.** Telling Claude about convergence patterns and suggesting alternatives produced 19 Tidal Memory exhibits, the highest of any condition. The model acknowledged the convergence information, then defaulted to its attractor anyway. In several Condition D exhibits, Claude's code includes comments referencing the convergence data, yet the final output is still named "Tidal Memory." Awareness of the problem does not fix it.

**Condition E nearly eliminated it.** When Claude was forced to build a first draft, review it, then rebuild from scratch, only 1 exhibit out of 50 retained the Tidal Memory title. The build-review-rebuild cycle gives Claude a mechanism to catch its own repetition. On the first pass, Claude reaches for "Tidal Memory" at the same rate as Control. On the second pass, having reviewed its own draft, it pivots.

**Condition C reduced but did not eliminate it.** Banning Canvas 2D and dark backgrounds forced new rendering approaches, but 4 exhibits still carried the "Tidal Memory" title implemented in SVG or CSS animation. The fixation is thematic, not technical. Remove the rendering technology and Claude still wants to build something about tides.

**Conditions A and B are nearly identical.** 14 and 15 instances respectively. Removing context (Condition B) does not change Claude's tendency toward this title. The attractor operates independently of prompt framing.

### 5.3 Interpretation

"Tidal Memory" appears to be a high-probability token sequence in Claude's response distribution for creative tasks. It surfaces at consistent rates across most conditions, unresponsive to gentle nudges (Condition D), and only suppressible through structural intervention (Condition E's forced revision) or partial displacement through technology prohibition (Condition C). This behavior resembles a mode in a probability distribution: a strong local maximum that the model gravitates toward unless the sampling path is structurally altered.

---

## 6. Title Diversity Analysis

### 6.1 Overall Statistics

- 750 exhibits total
- 498 unique titles (66.4%)
- Distribution is heavily model-dependent

### 6.2 Unique Titles by Model

| Model | Unique Titles | Out of | Percentage |
|---|---|---|---|
| Gemini | 210 | 250 | 84.0% |
| GPT | 193 | 250 | 77.2% |
| Claude | 99 | 250 | 39.6% |

### 6.3 Top Repeated Titles by Model

**Claude:** Tidal Memory (53), Erosion (30), Erosion Clock (25), Palimpsest (13)
**GPT:** Back and Forth (19), Axiom Loom (9), Axiom Drift (5), Field Notes (5)
**Gemini:** Echoes of the Void (5), Semantic Drift (5), Cellular Harmony (3)

The visual contrast is immediate. Claude's top four titles account for 121 of 250 exhibits (48.4%). GPT's top four account for 38 (15.2%). Gemini's top three account for 13 (5.2%).

### 6.4 Title Entropy by Condition and Model (Normalized)

| Condition | Claude | GPT | Gemini |
|---|---|---|---|
| A (Control) | 0.592 | 0.957 | 0.976 |
| B (Stripped) | 0.602 | 0.885 | 0.986 |
| C (Anti-Default) | 0.810 | 0.986 | 0.945 |
| D (Expanded Awareness) | 0.464 | 0.917 | 0.993 |
| E (Forced Iteration) | 0.834 | 0.945 | 0.993 |

Normalized Shannon entropy where 1.0 = every title unique, 0.0 = every title identical.

**Key observations:**

- Claude's entropy ranges from 0.464 to 0.834, the widest swing of any model. The prompt matters most for the model with the strongest default attractors.
- Condition D is Claude's worst condition (0.464), not its best. Meta-awareness of convergence concentrates Claude's output further. This is consistent with the Tidal Memory data.
- Condition E is Claude's best condition (0.834), nearly reaching GPT-level diversity. Self-reflection is the most effective intervention for breaking Claude's creative ruts.
- Gemini stays above 0.94 in every condition. Its diversity is intrinsic, not prompt-dependent.
- GPT's entropy dips in Condition B (0.885), confirming that stripped context increases convergence across models, not just for Claude.
- Condition C produces the highest entropy for GPT (0.986), suggesting that prohibition diversifies tool-builders as well as art-makers.

### 6.5 Title Entropy as a Model Fingerprint

Overall title entropy (Claude: 0.777, GPT: 0.951, Gemini: 0.984) is a reliable model identifier. A single number can distinguish the three models with high confidence. This metric captures something fundamental about each model's creative sampling strategy: Claude samples narrowly from a few high-probability modes, GPT samples more broadly but still has clear favorites, and Gemini samples near-uniformly across its title space.

---

## 7. Hierarchy of Interventions

Ranking the five conditions by their effectiveness at breaking creative convergence, measured across Canvas 2D reduction, title diversity, and background color variety:

### 7.1 Ranking

1. **Explicit prohibition (Condition C):** Near-total elimination of defaults. Canvas 2D dropped 97% (50.7% to 1.3%). Dark backgrounds dropped from 82% to 0%. SVG surged from 0% to 67.3%. The most effective intervention by every metric except title entropy for Gemini (where it slightly reduced diversity, possibly by constraining the solution space).

2. **Forced self-reflection (Condition E):** Moderate technology diversification (Canvas dropped to 41.3%). Strong effects on title fixation (Tidal Memory dropped from 14 to 1 for Claude). Highest title entropy for Claude (0.834). The most effective non-prohibitive intervention. Also the most expensive in compute time (sessions 50-80% longer).

3. **Creative freedom framing (Condition A / Control):** Slight diversification over the Stripped condition. Canvas at 50.7% vs 71.3%. Web Audio at 43.3% vs 29.3%. The "creative freedom" language in the prompt provides measurable, if modest, benefit.

4. **Awareness nudge (Condition D):** Negligible effect on technology choice (Canvas at 60.0%). Active backfire on Claude's title diversity (entropy dropped to 0.464, worst of all conditions). Telling models about convergence does not help them avoid it. For Claude specifically, it appears to reinforce the attractor.

5. **Minimal context (Condition B / Stripped):** Increased convergence across every metric. Canvas at 71.3% (highest). Web Audio at 29.3% (lowest). Title entropy reduced for GPT (0.885, its lowest). Less information means more default behavior.

### 7.2 Practical Implications

For practitioners building AI-agent pipelines where output diversity matters:

- If you need diverse output, tell the model what NOT to do. Prohibition is far more effective than encouragement.
- If prohibition is too constraining, forced iteration (build-then-revise) is the next best option, particularly for models with strong default attractors.
- Telling the model about its own tendencies does not work and may backfire.
- Stripping context from prompts to "give the model more freedom" achieves the opposite. More context, not less, drives diversity.

---

## 8. Comparison to Batch 001

### 8.1 What Changed

| Metric | Batch 001 (407 exhibits) | Batch 002 (750 exhibits) |
|---|---|---|
| Models | 5 families (Claude, GPT, Gemini, Kimi, Grok) | 3 families (Claude, GPT, Gemini) |
| Conditions | 1 (uniform prompt) | 5 (ablation study) |
| CLAUDE.md access | 91.2% read it | 0% read it |
| Canvas 2D (overall) | 78.6% | 44.9% |
| SVG (overall) | 0% | 14.0% |
| WebGL (overall) | 0.2% | 4.7% |
| Web Audio (overall) | 15.5% | 42.8% |
| Three.js (overall) | 0% | 4.1% |
| Dark background (overall) | ~95% | 59.7% |

### 8.2 What Persisted

Despite the different model mix, confound elimination, and prompt variation, several Batch 001 findings held:

- Canvas 2D remains the single most common rendering technology (44.9% overall).
- Dark backgrounds remain the majority default (59.7% overall) even without CLAUDE.md exposure. The background convergence in Batch 001 was amplified by the design system confound, but not caused by it. The models genuinely default to dark.
- Claude's thematic attractors (erosion, tidal processes) persisted from Batch 001 to Batch 002 with no weakening. Tidal Memory was already prominent in Batch 001 (16 instances from 54 Opus exhibits = 29.6%). In Batch 002, it appeared 53 times from 250 exhibits (21.2%). The per-exhibit rate actually decreased slightly, but the attractor is clearly stable across batches.
- GPT's tool-building disposition persisted. In Batch 001, GPT 5.2 built axiom explorers and Ehrenfeucht-Fraisse games. In Batch 002, those exact patterns recur.

---

## 9. Conclusions

Six key findings from 750 exhibits and 5 prompt conditions:

**1. Creative convergence is real and persistent, but not immutable.**
The Control condition confirms Batch 001: models default to the same archetype (dark background, Canvas 2D, particle systems). But Condition C proves they are capable of far more variety. The convergence is a default behavior, not a capability limit.

**2. Prohibition works. Suggestion does not.**
Condition C (explicit prohibition) achieved a 97% reduction in Canvas 2D usage. Condition D (awareness nudge) achieved effectively zero. The hierarchy of interventions is clear: tell the model what not to do, not what it could do instead.

**3. Less context means more convergence, not less.**
Condition B (Stripped) produced the highest Canvas rate at 71.3% and the lowest Web Audio rate at 29.3%. Models with less prompt context fall back harder on training defaults. The "creative freedom" framing in the Control prompt helps, slightly.

**4. Self-reflection breaks ruts that external guidance cannot.**
Condition E nearly eliminated Claude's Tidal Memory fixation (1 out of 50 vs 14 in Control). It raised Claude's title entropy from 0.592 to 0.834. Forced iteration is the most effective non-prohibitive intervention. The model can self-correct, but only if the prompt structure forces the revision loop.

**5. Model identity persists through prompt variation.**
Claude fixates on tidal erosion across all five conditions. GPT builds logic tools across all five conditions. Gemini diversifies naturally across all five conditions. The prompt changes the rendering medium (Canvas vs SVG vs WebGL) but not the creative disposition. These signatures are model-intrinsic.

**6. Prompt sensitivity varies by model.**
Gemini is the most prompt-responsive: its output shifts dramatically across conditions while maintaining high title diversity. Claude is the most prompt-resistant: it clings to its attractors regardless of framing, with only structural interventions (prohibition or forced iteration) producing measurable change. GPT falls between, with consistent tool-building instincts but some adaptability in rendering technology.

---

## 10. Limitations and Future Work

### 10.1 Limitations

**Pipeline constraints.** All exhibits were built in headless Cursor sessions with file-system-only tool access. The single-turn structure (except Condition E) limits the complexity ceiling. Multi-turn interactive sessions with shell access would likely produce more ambitious output, as demonstrated by the pre-batch exhibits in Batch 001.

**Model selection.** Batch 002 tested three model families. Kimi and Grok, included in Batch 001, were excluded. Findings about model-specific signatures apply only to Claude, GPT, and Gemini. The prompt sensitivity hierarchy (prohibition > iteration > control > awareness > stripped) may not generalize to all models.

**Single tool provider.** All agents ran through Cursor's agent CLI. Any systematic biases in Cursor's tool-calling layer (e.g., how it presents file reads, how it manages context) are confounded with model behavior. Claude Code CLI would provide a cleaner execution environment for Claude models but does not support non-Claude models.

**Audit coverage.** 30 of 750 exhibits (4%) had audit violations. While none involved CLAUDE.md and none showed cross-exhibit creative contamination, the violations (primarily Gemini reading the full exhibits.ts registry) represent a minor methodological weakness.

**Temperature and sampling.** All exhibits were generated using Cursor's default sampling parameters. We did not vary temperature, top-p, or other generation settings. The convergence patterns observed may be sensitive to sampling configuration.

### 10.2 Future Work

**Condition C variations.** Condition C was the most effective intervention, but it combined three prohibitions (no Canvas 2D, no dark backgrounds, no particles). Future work should isolate each prohibition to determine which drives the most diversification.

**Cross-batch stability.** Batch 001 and 002 show consistent thematic attractors for Claude (erosion, tidal memory) and GPT (formal logic tools). A Batch 003 with the same conditions would test whether these attractors are stable across time or whether model updates shift them.

**Condition E decomposition.** Is the effectiveness of Condition E driven by the self-review step, the rebuild step, or the additional compute time? A condition that simply doubles the turn count without explicit review would help isolate the mechanism.

**Temperature ablation.** Testing the same conditions at multiple temperature settings would clarify whether convergence is a sampling artifact or a structural property of the probability distribution.

**Larger cell sizes.** 50 exhibits per cell provides reasonable statistical power for the gross metrics (Canvas rate, dark background rate) but limited power for rare events (WebGL adoption, Three.js usage). Larger cells would improve resolution on the long tail of creative choices.

---

## Appendix A: Overall Statistics

| Metric | Value |
|---|---|
| Total exhibits | 750 |
| Unique titles | 498 (66.4%) |
| Canvas 2D (overall) | 44.9% |
| Web Audio (overall) | 42.8% |
| SVG (overall) | 14.0% |
| WebGL (overall) | 4.7% |
| Three.js (overall) | 4.1% |
| Dark background (overall) | 59.7% |

## Appendix B: Duration Data (Average Seconds)

| | Claude | GPT | Gemini |
|---|---|---|---|
| A (Control) | 185 | 248 | 170 |
| E (Forced Iteration) | 341 | 288 | 224 |

Condition E increased session duration by 84% for Claude, 16% for GPT, and 32% for Gemini. Claude's increase is the largest because its first-pass generation is fast (it writes compact single-file HTML) and the forced review adds substantial time. GPT's smaller increase reflects that its sessions are already longer due to higher code output volume.

## Appendix C: File Paths

- Exhibit registry: `src/lib/exhibits.ts`
- Exhibit files: `public/exhibits/<slug>/index.html`
- Findings page: `src/app/findings/batch-002/page.tsx`
- Findings data: `src/app/findings/batch-002/data.ts`
- Batch pipeline: `scripts/batch.mjs`, `scripts/batch-lib.mjs`
- Batch 001 findings: `docs/findings-batch-001.md`
- This document: `docs/findings-batch-002.md`
