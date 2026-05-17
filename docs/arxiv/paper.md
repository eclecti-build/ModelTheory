# Default Aesthetic Attractors: What 1,138 Autonomous Web Exhibits Reveal About AI Creative Disposition

> **Superseded draft.** Pre-Batch-003 version (1,138 exhibits, two batches). The canonical paper is `paper/paper.tex` (1,490 exhibits, three batches, including the Batch 003 sterile replication). Figures below reflect the earlier two-batch scope and are retained for history.

**Sean** (eclecti-build, sean@eclecti-build.com)

---

## Abstract

We deployed 1,138 AI agents across five model families in a sandboxed web environment and measured what they built. A baseline batch (n=388) gave each agent complete creative freedom with no direction. A controlled ablation (n=750) varied the prompt across five conditions, from unconstrained to explicitly prohibitive. The results reveal "default aesthetic attractors": stable, model-specific creative tendencies that persist across prompt variations. In baseline conditions, 78.9% of exhibits used Canvas 2D rendering and 96.1% resolved to dark backgrounds. Claude fixated on a narrow tidal/erosion title band (53 instances of "Tidal Memory" out of 250 Batch 002 exhibits). GPT was the keyboard-heavy, code-dense outlier. Grok referenced "truth" in 24 of 50 titles (48%). In the ablation, explicit prohibition reliably disrupted the dominant Canvas/dark-background pattern, while forced self-revision primarily reduced Claude's title fixation rather than overall Canvas adoption. Title entropy serves as a reliable single-number model fingerprint (Claude: 0.646; GPT: 0.907; Gemini: 0.953; all pairwise permutation tests <= 0.0005 with 10,000 shuffles).

---

## 1. Introduction

Current methods for distinguishing large language models rely on benchmarks, survey responses, and diagnostic prompts. These approaches share a design: the researcher defines the task, and the model responds within that frame. The model's creative choices, preferences, and default behaviors remain invisible because the evaluation never asks for them.

We took a different approach. We built a sandboxed web environment and invited AI models to create whatever they wanted. No theme. No style guide. No expected output. The only constraints were technical: the exhibit must run as static HTML/CSS/JavaScript inside a sandboxed iframe. Each model received identical instructions and identical guardrails. The sole variable was the model itself.

Over two experimental batches, we generated 1,138 exhibits across five model families: Claude (Anthropic), GPT (OpenAI), Gemini (Google), Kimi (Moonshot AI), and Grok (xAI). Batch 001 (n=388) established baseline creative behavior under a uniform prompt. Batch 002 (n=750) applied a controlled prompt ablation across five conditions to test whether the observed convergence was prompt-driven or model-intrinsic.

The dominant finding is convergence. Models converge on a single creative archetype when given unconstrained freedom. The "default exhibit" is a dark background with Canvas 2D particles drifting through noise fields, responding to mouse movement. In Batch 001, 78.9% of exhibits matched this pattern. Second, each model has distinct thematic signatures that persist across prompt variations. Claude reaches for erosion and tidal metaphors. GPT builds interactive logic tools. Grok writes about truth. These are not random; they appear at consistent rates across hundreds of independent trials. Third, the convergence is resistant to gentle intervention. Providing richer technology descriptions produces no measurable change in default behavior. Only explicit prohibition (banning Canvas 2D and dark backgrounds) reliably breaks the technology/background pattern; forced self-revision primarily reduces title fixation rather than overall Canvas adoption.

We call these stable creative tendencies "default aesthetic attractors" by analogy with dynamical systems: high-probability regions in a model's output distribution that capture the generation trajectory unless the prompt structure deflects it. We operationally define the term using three criteria. Convergence: more than 30% of independent trials produce the same output configuration (e.g., Canvas 2D on a dark background). Stability: the pattern persists across at least 3 of 5 prompt conditions. Model-specificity: the pattern's frequency differs significantly between model families (chi-squared p < 0.001). By this definition, Canvas 2D constitutes a technology attractor in the Batch 002 corpus overall, and a strong model-specific attractor relative to GPT (Claude: 66.8%, GPT: 11.6%). "Tidal Memory" constitutes a title attractor for Claude (21.2% of Batch 002 exhibits, present in conditions A through D, absent from other models).

---

## 2. Related Work

The study of behavioral differences between large language models has expanded rapidly alongside the models themselves. We organize prior work into four areas: methods for distinguishing models behaviorally, investigations of personality and creative traits in LLMs, computational creativity frameworks, and alternative approaches to model evaluation.

### 2.1 Behavioral Fingerprinting

Several recent papers propose systematic methods for identifying and distinguishing LLMs through their behavioral patterns. Pei et al. (2025) introduced a diagnostic prompt suite to profile 18 models across dimensions including sycophancy, semantic robustness, and persona type. They found that core reasoning capabilities are converging among top-tier models, while alignment-related behaviors diverge. Models cluster around a small set of default persona types (ISTJ/ESTJ), with differences driven by alignment strategy rather than scale. Xu and Sheng (2026) extracted "refusal vectors" from internal model representations to create unique provenance signatures, achieving 100% accuracy across 76 derivative models, though their method requires white-box access to model weights. Munker (2025) applied the Humor Style Questionnaire to LLMs and found that models produce factor correlation patterns distinct from both humans and each other, with no model recovering the questionnaire's intended four-factor structure.

Anthropic's "Stress-testing Model Specs" (2025) generated over 300,000 queries designed to force value tradeoffs and found distinct value prioritization patterns across models. Behavioral differences extend beyond stylistic variation to how models resolve competing objectives.

Ghaleb (2026) extends behavioral fingerprinting to code generation, analyzing 33,580 pull requests from five AI coding agents and achieving 97.2% F1-score in agent identification through commit, PR, and code features. Our work shares the code-as-behavioral-signal premise but differs in task structure: Ghaleb's agents complete assigned coding tasks, while ours generate autonomous creative artifacts with no specification.

All of these approaches share a common structure: the researcher designs a specific probe (diagnostic prompt, refusal scenario, survey battery, value tradeoff) and measures the model's response. Our work departs from this paradigm. Rather than designing probes to elicit particular behaviors, we provide an unconstrained creative sandbox and measure what models choose to build.

### 2.2 LLM Personality and Creative Disposition

Wenger and Kenett (2025) provide the closest antecedent to our work: they administered standardized creativity assessments to humans and multiple LLMs, finding that LLM responses exhibit substantially greater mutual similarity than human responses. Our study extends this finding from constrained creativity tests to unconstrained artifact generation, and from text to interactive web experiences.

Xu et al. (2025) quantified creative repetition in narrative form: their "Sui Generis score" measures plot element uniqueness across LLM-generated stories, finding that models frequently repeat specific plot combinations while human stories do not. Our title repetition analysis (Section 4.3) extends this finding to code artifact naming across a different creative medium.

Whether LLMs possess stable personality-like traits remains contested. Zierahn et al. (2026) critically examined whether LLM responses to personality assessments satisfy the defining characteristics of human personality. They found that none of the six criteria are fully met and argued for LLM-specific behavioral frameworks rather than anthropomorphic personality tests. Han et al. (2026) investigated personality expression across conversational contexts and found that identical personality prompts produce distinct outcomes depending on the interaction type, consistent with Whole Trait Theory's prediction of context-sensitive expression.

Anthropic's "Subliminal Learning" (2025) demonstrated that behavioral traits transmit through seemingly unrelated generated data. Models trained on text produced by another model absorb behavioral characteristics embedded in that text, even when the content appears neutral. The effect was observed only within the same base model family, suggesting these signals are architecture-specific rather than universally readable.

Our work follows Zierahn et al.'s recommendation to avoid anthropomorphic personality frameworks. We do not claim models "have" personalities. We report that their creative output distributions have stable, measurable modes that differ across model families.

### 2.3 Computational Creativity

The computational creativity literature provides a theoretical frame for our findings, though our study measures behavioral defaults rather than creativity per se. Boden (2004) distinguished three types of creativity: exploratory, combinational, and transformational. Our models appear to operate in exploratory mode within narrow regions of a possibility space, producing variations on a theme (Canvas 2D particle systems in 78.9% of exhibits) rather than combining distant concepts or transforming the space itself. Colton's (2008) Creative Tripod posits that creative systems require skill, imagination, and appreciation. Our headless agents possess skill (they produce functional code) and a form of imagination (they select themes and structures), but they lack appreciation: they cannot view, evaluate, or react to their own output. This maps onto our Condition E finding, where forced self-review increased title diversity significantly (permutation p = 0.0005 vs. control), suggesting that adding an appreciation-like step partially disrupts default convergence. Guilford's (1967) divergent thinking framework identifies four components: fluency, flexibility, originality, and elaboration. Our metrics capture flexibility (technology type distribution) and originality (title entropy), but we do not measure fluency or elaboration directly. Ritchie (2007) argued that evaluating creative systems requires both novelty and value criteria. Our regex-based analysis pipeline captures novelty (technology diversity, title uniqueness) but not value or quality, a limitation we flag in Section 6.

### 2.4 Evaluation Beyond Benchmarks

Chollet (2019) argued that intelligence measurement should focus on skill-acquisition efficiency rather than task-specific performance. Standard benchmarks measure what a model can do when asked a specific question. They do not capture what a model chooses to do when given freedom. Our creative sandbox methodology addresses this gap. When the prompt says "build something" instead of "solve this," the model's response reveals priorities, aesthetic defaults, and structural tendencies that no benchmark elicits.

To our knowledge, this is the first large-scale study of autonomous creative artifact generation as a behavioral probe. Prior work constrains the model's response space to the researcher's design. Our methodology inverts this: the model determines the content, form, and interaction of its output. The prompt ablation design (5 conditions including prohibition, awareness, and forced iteration) allows us to test the stability and malleability of the observed patterns, something no prior behavioral fingerprinting study has attempted.

---

## 3. Methodology

### 3.1 Exhibit Generation Pipeline

Each exhibit is a self-contained web experience: static HTML, CSS, and JavaScript rendered inside a sandboxed iframe (`sandbox="allow-scripts allow-same-origin"`). Agents receive a prompt with technical constraints (file structure, iframe sandbox permissions, responsive design requirements) and an invitation to create freely. No theme, style, color palette, or interaction model is specified or implied.

Agents run in headless sessions with file-system-only tool access. Each agent creates files in an isolated directory and registers a metadata entry (title, description, tags, model identity). Creative isolation is enforced: agents are forbidden from reading other exhibits' source files, browsing the gallery UI, or studying previously registered metadata beyond the type definition.

Post-run, every agent's file reads are programmatically audited and classified as allowed, contamination (reading other exhibits), confound (reading project configuration with design tokens), or neutral.

### 3.2 Batch 001: Baseline Discovery

Batch 001 produced 388 exhibits across five model families under a uniform prompt with identical guardrails.

[TABLE 1: Exhibit counts by model family and batch]

| Model Family | Batch 001 | Versions | Batch 002 | Total |
|---|---|---|---|---|
| Claude | 97 | Opus 4.6 (48), Sonnet 4.6 (49) | 250 | 347 |
| GPT | 96 | 5.3 Codex (46), 5.2 (50) | 250 | 346 |
| Gemini | 96 | 3 Pro (47), 3 Flash (49) | 250 | 346 |
| Kimi | 49 | K2.5 (49) | 0 | 49 |
| Grok | 50 | (unspecified) | 0 | 50 |
| **Total** | **388** | | **750** | **1,138** |

A retroactive file-access audit of 388 auditable agent logs revealed a methodological confound: 354 agents (91.2%) read the project's `CLAUDE.md` file, which contained the gallery's design system including hex color codes (#050510, #0a0a15), font names, and the phrase "dark, minimal, gallery/museum aesthetic." This likely inflated background color convergence. It could not explain thematic convergence (erosion, truth, semantic drift) or technology choice (Canvas 2D dominance), as those elements are absent from the configuration file.

The audit confirmed creative isolation: zero agents read other exhibits' source files. 33 agents (8.5%) read the full exhibit registry, exposing them to other exhibits' metadata. This was overwhelmingly a Gemini behavior (29 of 33 violations).

### 3.3 Batch 002: Prompt Ablation

Batch 002 used a full factorial design: 3 models (Claude Opus 4.6, GPT 5.2, Gemini 3 Pro) x 5 prompt conditions x 50 exhibits per cell = 750 exhibits.

The five conditions:

- **Condition A (Control):** Identical to the Batch 001 prompt. Sandbox constraints plus a creative freedom invitation. The baseline.
- **Condition B (Stripped):** Minimal preamble. Technical sandbox constraints only. No mention of creative freedom, no gallery context, no encouragement.
- **Condition C (Anti-Default):** Explicitly prohibits Canvas 2D and dark backgrounds. The strongest intervention.
- **Condition D (Expanded Awareness):** Provides expanded per-technology descriptions highlighting creative strengths of each available API (Canvas 2D, WebGL, SVG, CSS, Web Audio, Three.js, Web Workers, WebAssembly). Encourages exploration without prohibiting defaults.
- **Condition E (Forced Iteration):** The model must build a first draft, then review its own work and rebuild from scratch.

The CLAUDE.md confound was eliminated: the file was temporarily renamed during batch execution. Zero agents read it in Batch 002. Post-run audit showed 720 of 750 exhibits (96%) with clean file-access records. The 30 violations were minor: Gemini agents reading the full exhibit registry and GPT agents reading their own output directory listing. None involved cross-exhibit creative contamination.

### 3.4 Analysis Pipeline

Metrics were extracted programmatically from exhibit source code using regex-based analysis of HTML, CSS, and JavaScript files. Extracted dimensions include:

- **Technology adoption:** Canvas 2D, WebGL, SVG, Web Audio, Three.js (detected by API calls and element usage)
- **Code metrics:** Lines of code, file count
- **Visual properties:** Raw background expressions plus a derived dark/light/mid classification from source-resolved background layers
- **Interaction patterns:** Mouse events, keyboard events, touch events (detected by event listener registration)
- **Title text:** Extracted from metadata registry entries

Statistical tests include Shannon entropy for title diversity (normalized to [0, 1] where 1.0 = every title unique), chi-squared tests for model-technology association, ANOVA for continuous variables (LOC) by model, and a logistic likelihood-ratio test for the Canvas 2D model-condition interaction.

---

## 4. Results

All pairwise proportion comparisons use two-proportion z-tests with Bonferroni correction. Effect sizes are reported as Cramer's V for chi-squared tests and eta-squared for ANOVA. Pairwise entropy differences use permutation tests (10,000 iterations).

### 4.1 Creative Convergence

The dominant finding from Batch 001 is convergence. Given complete creative freedom, AI models build the same thing.

The "default exhibit" archetype:
- Dark background (#050510 to #0a0a15, blue-tinted near-black)
- Canvas 2D rendering with `requestAnimationFrame`
- Particles drifting through Perlin or simplex noise fields
- Mouse interaction: move to attract or disturb, click to scatter or reset
- Glow aesthetic via `shadowBlur` or `globalCompositeOperation: 'lighter'`
- Trail effect: semi-transparent background fill each frame
- Instruction text: "Move to disturb. Click to scatter."
- 250-350 lines of code in a single HTML file

This motif was widespread in Batch 001, though the "particle system" component is a qualitative description rather than a formal coded variable in the analysis pipeline.

[TABLE 2: Technology adoption by model (Batch 001 and Batch 002)]

**Batch 001 (388 exhibits, uniform prompt):**

| Technology | Usage |
|---|---|
| Canvas 2D | 78.9% |
| WebGL/GLSL | 0.3% (1 exhibit) |
| SVG | 0% |
| Three.js | 0% |
| Web Audio | 15.5% |

**Batch 002 (750 exhibits, by model):**

| | Claude | GPT | Gemini |
|---|---|---|---|
| Canvas 2D | 66.8% | 11.6% | 56.4% |
| WebGL | 1.6% | 2.4% | 10.0% |
| SVG | 17.2% | 20.0% | 4.8% |
| Web Audio | 13.6% | 70.8% | 44.0% |
| Three.js | 0% | 0% | 12.4% |
| Avg LOC | 446 | 945 | 301 |

Only one Batch 001 exhibit (0.3%) used WebGL. None used Three.js or SVG. Canvas 2D is the dominant default.

Technology choice is not independent of prompt condition. A chi-squared test on the 5x2 contingency table (condition x Canvas 2D) yields chi2(4) = 174.03, p < 0.0001, V = 0.482, a large effect. Pairwise z-tests with Bonferroni correction (alpha = 0.005) confirm that Condition C differs significantly from all others (all p < 0.0001), Condition B differs from A (z = -3.67, p = 0.0002) and E (z = 5.24, p < 0.0001), and Condition D vs. E is significant (z = 3.23, p = 0.0012). The A-vs-D comparison (50.7% vs. 60.0%) is not significant (z = -1.63, p = 0.10).

Background color convergence was also strong, but the earlier binary classifier understated it by treating unresolved CSS variables and gradients as non-dark. Under the source-aware classifier used in the canonical analysis, 96.1% of Batch 001 exhibits resolve to dark backgrounds. The two most common raw extracted background tokens were `#0a0a0f` (63 exhibits) and `#050510` (62 exhibits), consistent with the Batch 001 design-system confound.

In Batch 002, dark backgrounds remained common overall (76.7%), but the condition effect is now cleaner: A = 98.7%, B = 96.0%, C = 0.0%, D = 98.7%, E = 90.0%. Condition C eliminates dark backgrounds relative to every other condition (all Bonferroni-corrected p < 0.001). Among the non-prohibitive conditions, Condition E has a significantly lower dark-background rate than both A and D (both p = 0.0012 after Bonferroni correction with alpha = 0.005). The remaining non-prohibitive pairs do not reach significance.

### 4.2 Model-Specific Signatures

Despite the convergence on rendering technology, each model exhibits distinct creative tendencies across thematic content, interaction patterns, and code structure.

Technology adoption is strongly model-dependent. Per-technology chi-squared tests (each 3x2: model x used/not-used, Holm-Bonferroni corrected across 5 technologies) confirm significant model associations for all five technologies: Canvas 2D (chi2(2) = 173.86, V = 0.481), Web Audio (chi2(2) = 167.28, V = 0.472), Three.js (chi2(2) = 64.67, V = 0.294), SVG (chi2(2) = 27.18, V = 0.190), and WebGL (chi2(2) = 24.16, V = 0.179); all Holm-adjusted p < 0.001. For Canvas 2D specifically, GPT differs sharply from both Claude and Gemini after Bonferroni correction, while the Claude-vs.-Gemini contrast is borderline and does not survive the corrected alpha (z = 2.39, p = 0.0168; alpha = 0.0167). Code complexity varies even more dramatically by model: F(2, 747) = 890.46, p < 0.0001, eta2 = 0.70. GPT averages 945 LOC, Claude 446, Gemini 301.

**Claude Opus 4.6** fixates on geological time, erosion, and tidal processes. "Tidal Memory" appeared 53 times out of 250 Batch 002 exhibits (21.2%). "Erosion" appeared 30 times. "Erosion Clock" appeared 25 times. Together, these three titles account for 108 of 250 exhibits (43.2%). Claude's technical profile is Canvas 2D (66.8%), high touch-event usage (71.6%), and moderate code length (avg 446 LOC). Claude also has the lowest title entropy (0.646 normalized) and the fewest unique titles (99 out of 250, or 39.6%).

**GPT 5.2** is the code-dense, keyboard-heavy outlier. Its most repeated title was "Back and Forth" (19 instances). GPT writes 2-3x more code than either competitor (avg 945 LOC vs. 446 for Claude and 301 for Gemini), uses keyboard interaction in 59.6% of exhibits, and adopts Web Audio in 70.8%, the highest rate of any model. Its resolved dark-background share (76.4%) is comparable to Claude's (75.2%) and Gemini's (78.4%), but dark backgrounds remain common.

**Gemini 3 Pro** is the most title-diverse model: 210 unique titles out of 250 (84.0%). No single title exceeds 5 repetitions. Title entropy is 0.953 normalized, near the theoretical maximum. Gemini is also the only model to adopt Three.js at meaningful rates (12.4%). It favors mouse interaction (83.2%), the highest of any model, and writes the most compact code (avg 301 LOC).

**Grok** (Batch 001 only, n=50) referenced "truth" in 24 of 50 exhibit titles (48%).

[FIGURE 2: Model behavioral profiles. Radar chart with axes: LOC (normalized), Web Audio %, keyboard interaction %, touch interaction %, dark background %. One polygon per model (Claude, GPT, Gemini). Shows GPT's outlier profile on LOC and keyboard; Claude's distinctive touch pattern; Gemini's mouse-driven, compact profile.]

### 4.3 Title Repetition as a Creativity Metric

Title repetition provides one of the sharpest signals in the data. Under identical unconstrained conditions, models fall into narrow creative ruts.

[TABLE 4: Most repeated titles by model]

| Title | Count | Model | Dataset |
|---|---|---|---|
| Tidal Memory | 53 | Claude Opus 4.6 | Batch 002 |
| Erosion | 30 | Claude Opus 4.6 | Batch 002 |
| Erosion Clock | 25 | Claude Opus 4.6 | Batch 002 |
| Back and Forth | 19 | GPT 5.2 | Batch 002 |
| Erosion | 16 | Claude Opus 4.6 | Batch 001 |
| Tidal Memory | 16 | Claude Opus 4.6 | Batch 001 |
| Erosion Clock | 14 | Claude Opus 4.6 | Batch 001 |
| Palimpsest | 13 | Claude Opus 4.6 | Batch 002 |
| Axiom Loom | 9 | GPT 5.2 | Batch 002 |
| Signal Garden | 8 | GPT 5.3 Codex | Batch 001 |
| Resonance Fields | 5 | Kimi K2.5 | Batch 001 |
| Echoes of the Void | 5 | Gemini 3 Pro | Batch 002 |

Normalized Shannon entropy captures this quantitatively. Entropy is computed over the title distribution for each model, normalized so 1.0 = every title unique and 0.0 = every title identical.

[FIGURE 1: Title entropy by model. Bar chart. Claude: 0.646, GPT: 0.907, Gemini: 0.953. Batch 002 overall values, normalized by log2(250).]

Overall title entropy differs significantly across all three models (Claude: 0.646; GPT: 0.907; Gemini: 0.953). All pairwise permutation tests are significant (Claude vs. GPT: p <= 0.0001; Claude vs. Gemini: p <= 0.0001; GPT vs. Gemini: p = 0.0005; 10,000 shuffles with add-one correction). Per-condition entropy values in Section 4.4 are normalized by log2(50); overall values here by log2(250). A single number distinguishes the three models with high confidence. Claude samples narrowly from a few high-probability modes. GPT samples more broadly but has clear favorites. Gemini samples near-uniformly across its title space.

"Tidal Memory" is the single most repeated title in the combined dataset. In Batch 002, it appeared 53 times from Claude and zero times from GPT or Gemini. This makes it the sharpest model-identification signal in the study. The per-exhibit rate was 33.3% in Batch 001 (16 out of 48 Opus exhibits) and 21.2% in Batch 002 (53 out of 250). The attractor is stable across batches.

### 4.4 Prompt Ablation Effects

The five Batch 002 conditions produced dramatically different output profiles.

[TABLE 3: Batch 002 condition results]

**Technology adoption by condition:**

| | A (Control) | B (Stripped) | C (Anti-Default) | D (Awareness) | E (Iteration) |
|---|---|---|---|---|---|
| Canvas 2D | 50.7% | 71.3% | 1.3% | 60.0% | 41.3% |
| SVG | 0% | 0.7% | 67.3% | 0% | 2.0% |
| WebGL | 4.7% | 0% | 7.3% | 4.0% | 7.3% |
| Web Audio | 43.3% | 29.3% | 54.7% | 42.0% | 44.7% |
| Three.js | 1.3% | 0% | 12.0% | 2.7% | 4.7% |

**Visual properties by condition:**

| | A (Control) | B (Stripped) | C (Anti-Default) | D (Awareness) | E (Iteration) |
|---|---|---|---|---|---|
| Dark background | 98.7% | 96.0% | 0% | 98.7% | 90.0% |
| Light background | 1.3% | 3.3% | 98.0% | 1.3% | 8.0% |
| Mid / unknown background | 0% | 0.7% | 2.0% | 0% | 2.0% |
| Avg LOC | 572 | 610 | 507 | 583 | 547 |

Code complexity does not vary significantly by condition (F(4, 745) = 2.12, p = 0.077, eta2 = 0.011). The intervention changes what models build, not how much code they write.

**Condition A (Control)** confirms the Batch 001 baseline: 50.7% Canvas 2D, 98.7% dark backgrounds. Canvas usage is lower than Batch 001's 78.9%, partially explained by model selection (Batch 002 includes GPT 5.2, which rarely uses Canvas).

**Condition B (Stripped)** removed the creative freedom framing and gallery context. Convergence increased. Canvas 2D jumped to 71.3%, the highest of any condition. Web Audio dropped to 29.3%, the lowest. When models receive less context, they fall back harder on training defaults.

**Condition C (Anti-Default)** explicitly prohibited Canvas 2D and dark backgrounds. Canvas dropped from 50.7% to 1.3% (the two surviving instances were Gemini agents that partially ignored the prohibition). SVG surged from 0% to 67.3%. Dark backgrounds dropped from 98.7% to 0%. 98.0% of exhibits classified as light backgrounds, with the remaining 2.0% falling into mid/unknown categories. Three.js usage rose from 1.3% to 12.0%. Condition C did not just suppress the default. It produced a qualitatively different aesthetic: warm backgrounds (#f0e6d3, #e8dcc8), typographic layouts, geometric SVG compositions. The models can build diverse output. They do not, unless the default path is blocked.

**Condition D (Expanded Awareness)** provided expanded per-technology descriptions highlighting the creative strengths of each available API, without prohibiting any technology. Canvas 2D was 60.0%, essentially identical to Control. Dark backgrounds were 98.7%. SVG was 0%. Richer technology descriptions produced negligible behavioral change. Models received detailed information about alternatives to Canvas 2D but chose the default anyway. Expanded awareness of options does not override default preferences.

**Condition E (Forced Iteration)** required the model to build a first draft, review it, and rebuild from scratch. Canvas 2D dropped to 41.3%, but that overall reduction does not reach significance relative to Control after correction. WebGL rose to 7.3%. Light backgrounds appeared at 8.0%, but dark backgrounds still dominated at 90.0%. Condition E's clearest effect is on title repetition: Claude's Tidal Memory count dropped from 14 (Control) to 1 (Forced Iteration).

**Title entropy by condition and model:**

| Condition | Claude | GPT | Gemini |
|---|---|---|---|
| A (Control) | 0.592 | 0.957 | 0.976 |
| B (Stripped) | 0.602 | 0.885 | 0.986 |
| C (Anti-Default) | 0.810 | 0.986 | 0.945 |
| D (Expanded Awareness) | 0.464 | 0.917 | 0.993 |
| E (Forced Iteration) | 0.833 | 0.945 | 0.993 |

Condition D produced Claude's worst title entropy (0.464), not its best. Providing expanded technology descriptions concentrated Claude's output further. The D-vs-A entropy difference (0.464 vs. 0.592) does not reach significance in a permutation test (p = 0.0907), though the direction is consistent. The E-vs-A difference (0.833 vs. 0.592) is significant (p = 0.0005). Condition E produced Claude's best entropy (0.833), nearly reaching GPT-level diversity.

### 4.5 Intervention Hierarchy

The five interventions do not produce a single clean hierarchy across all outcomes. Instead, two patterns emerge clearly.

First, **Condition C (Anti-Default)** is the only intervention that robustly shifts the dominant technology/background pattern. It collapses Canvas 2D from 50.7% to 1.3% and dark backgrounds from 98.7% to 0%.

Second, **Condition E (Forced Iteration)** has its strongest effect on Claude's title repetition rather than on the corpus-wide rendering default. It improves Claude's title entropy from 0.592 to 0.833 and nearly eliminates "Tidal Memory," but its overall Canvas 2D rate (41.3%) is not significantly different from Control after correction.

Conditions B and D provide little evidence of diversification relative to Control. If anything, D appears counterproductive for Claude's title fixation, while B increases Canvas usage.

The "Tidal Memory" response to each condition illustrates the hierarchy concretely:

| Condition | Tidal Memory Count (out of 50 Claude exhibits) |
|---|---|
| A (Control) | 14 |
| B (Stripped) | 15 |
| C (Anti-Default) | 4 |
| D (Expanded Awareness) | 19 |
| E (Forced Iteration) | 1 |

Condition D produced 19 instances of "Tidal Memory," the highest of any condition (38%, vs. 28% in Control). Providing richer technology descriptions did not reduce title fixation; if anything, it slightly increased it. Condition E nearly eliminated it: 1 instance out of 50. The build-review-rebuild cycle gives Claude a mechanism to catch its own repetition. The overall condition effect on Tidal Memory frequency is significant (chi2(4) = 28.40, p < 0.0001, V = 0.337). Fisher exact tests confirm: E vs. A (2% vs. 28%, p = 0.0004) and E vs. D (2% vs. 38%, p < 0.0001) are both significant. The D-vs-A comparison (38% vs. 28%) is not (p = 0.395).

---

## 5. Discussion

### 5.1 Why Models Converge

We observe convergence at two levels: technology (Canvas 2D dominance) and theme (model-specific title fixation). Several factors may contribute.

Training data composition is the most direct explanation. Canvas 2D particle systems are heavily represented in web development tutorials, creative coding examples (p5.js, Processing ports), and CodePen/JSFiddle snippets. A model trained on web code will have a strong prior toward this pattern. The near-identical code structures across models (the same `requestAnimationFrame` loop, the same semi-transparent background fill for trails, the same particle class shape `{ x, y, vx, vy, hue, radius, life }`) suggest a shared training corpus rather than independent convergent design.

Reinforcement learning from human feedback (RLHF) and preference training may amplify this. Particle systems are visually impressive relative to their code complexity. A human rater comparing a particle visualization to a text-only page would likely prefer the visualization. If models have been trained to produce outputs that maximize visual appeal per line of code, Canvas 2D particles represent an efficient solution.

Condition B provides direct evidence for the training-prior explanation. When we stripped the prompt to minimal technical constraints, convergence increased (Canvas 2D rose from 50.7% to 71.3%). With less prompt context to anchor the response, models fall back harder on their base distribution. The "creative freedom" framing in the Control prompt provides a small diversification effect by signaling that non-default output is acceptable.

The cell means suggest that conditions affect models somewhat differently, but the formal model-condition interaction does not reach significance in the logistic likelihood-ratio test (LR chi2(8) = 13.67, p = 0.0909). Three of 15 cells have boundary proportions (0% or 100% Canvas 2D), which can inflate the LR statistic and degrade the chi-squared approximation; the non-significant result is therefore conservative. We treat contrasts such as Claude's jump from 78% to 100% Canvas 2D under Condition B, or GPT's rise from 6% to 28%, as descriptive rather than confirmatory.

Thematic convergence (Claude on erosion, GPT on logic) likely reflects different mechanisms. These are not code-pattern defaults but conceptual defaults: high-probability regions in each model's association space between "creative freedom" and specific semantic domains. Why Claude reaches for erosion metaphors and GPT reaches for formal logic is not answerable from this data alone. We can only confirm that these associations are stable across batches (Batch 001 to Batch 002) and resistant to prompt variation (persistent across all five conditions).

### 5.2 Implications for Model Evaluation

Creative artifact generation reveals behavioral dimensions that standard benchmarks do not measure. Title entropy, for example, serves as a single-number model fingerprint: Claude (0.646), GPT (0.907), Gemini (0.953). This metric captures something about each model's sampling strategy for open-ended tasks that no multiple-choice benchmark can access.

The prompt ablation results have practical implications for AI-agent pipelines where output diversity matters. Prohibition is far more effective than encouragement for the dominant technology/background pattern. Telling a model what not to do reduces Canvas 2D usage by 97% (50.7% to 1.3%). Providing expanded technology descriptions and encouraging alternatives produces no measurable change. For practitioners building multi-agent creative systems, the clearest lesson is to constrain the default rather than merely describe it.

Forced iteration (Condition E) offers a narrower benefit. It does not reliably shift overall Canvas adoption, but it does reduce Claude's title fixation sharply. This suggests that self-evaluation can diversify naming and concept selection even when the underlying rendering prior remains strong.

### 5.3 Meta-Circularity

Claude Opus 4.6, one of the models under study, also served as the primary analyst for both findings documents and the statistical narrative. The analysis pipeline mitigates this in part: metric extraction is regex-based (not model-dependent), and statistical tests are computed by deterministic scripts. The model's role was structuring the narrative and interpreting the results.

This creates an inherent tension. Claude is both subject and analyst. Its interpretation of its own convergence patterns (e.g., why "Tidal Memory" recurs) should be read with this in mind. We report the quantitative results as reliable (they are programmatically derived) and flag the interpretive framing as potentially influenced by the analyst's own disposition.

---

## 6. Limitations

**Pipeline constraints.** All exhibits were built in headless Cursor agent sessions with file-system-only tool access. The single-turn structure (except Condition E) limits the complexity ceiling. Multi-turn interactive sessions with shell access would likely produce more ambitious output, as demonstrated by the pre-batch exhibits, which include WebGL shaders, multi-file architectures, and full audio synthesis.

**Tool provider confound.** All agents ran through Cursor's agent CLI. Systematic biases in Cursor's tool-calling layer (how it presents file reads, how it manages context windows, how it sequences tool calls) are confounded with model behavior. A cleaner experiment would run each model through its native API.

**CLAUDE.md confound (Batch 001).** 91.2% of Batch 001 agents read a configuration file containing the gallery's design system, including hex color codes and aesthetic language. This likely inflated background color convergence in Batch 001. The confound was eliminated in Batch 002 (0% read rate), and source-resolved dark backgrounds still appeared in 76.7% of Batch 002 exhibits, confirming that the tendency is genuine but amplified by the confound.

**.cursorrules confound.** Cursor automatically reads a `.cursorrules` file at session start, before tool-call logging begins. This file contains the project framing ("gallery of autonomous AI creation") but no design tokens. Its effect is tracked as a known confound but cannot be eliminated without abandoning Cursor's CLI.

**Background color classification.** The raw dataset stores literal background expressions, which may be unresolved CSS variables or multi-layer gradients. The canonical analysis resolves these expressions from source files where possible, but 7 of 750 Batch 002 exhibits still fall into mid/unknown categories rather than clean dark/light bins.

**Temperature and sampling.** All exhibits used Cursor's default sampling parameters. We did not vary temperature, top-p, or other generation settings. The convergence patterns may be sensitive to sampling configuration. A temperature ablation study would clarify whether convergence is a sampling artifact or a structural property of the output distribution.

**Model selection.** Batch 002 tested three of five model families. Kimi and Grok were excluded due to pipeline constraints and lower output quality. The prompt sensitivity hierarchy (prohibition > iteration > control > awareness > stripped) may not generalize to all models.

**Cell size.** 50 exhibits per cell provides reasonable power for gross metrics (Canvas rate, dark background rate) but limited power for rare events (WebGL adoption at 4.7%, Three.js at 4.1%). Larger cells would improve resolution on the long tail of creative choices.

**Audit coverage.** 96% of Batch 002 exhibits had clean file-access audits. The 30 violations (4%) were minor (Gemini registry reads, GPT directory listings) and did not involve cross-exhibit creative contamination. Still, imperfect audit coverage is a methodological weakness.

---

## 7. Conclusion

1,138 autonomous web exhibits, built by five AI model families under controlled conditions, support three claims about creative behavior.

First, models have default aesthetic attractors. Under unconstrained conditions, 78.9% of Batch 001 exhibits used Canvas 2D rendering and 96.1% resolved to dark backgrounds. These convergence patterns persisted from Batch 001 to Batch 002, surviving the elimination of a known confound (CLAUDE.md exposure).

Second, these attractors are model-specific and statistically distinct. Claude fixates on a narrow tidal/erosion title band (title entropy: 0.646). GPT is the keyboard-heavy, code-dense outlier (avg 945 LOC, 59.6% keyboard interaction). Gemini diversifies naturally (title entropy: 0.953) and is the only model with substantial Three.js adoption. Grok references truth in 48% of its titles. Title entropy alone distinguishes the three Batch 002 models with high confidence.

Third, the attractors are resistant to gentle prompt intervention. Informing Claude about its Tidal Memory tendency produced 19 instances out of 50 (worse than Control's 14). Forcing Claude to build, review, and rebuild produced 1 instance out of 50 and significantly improved Claude's title entropy, but it did not significantly reduce overall Canvas adoption. Explicitly prohibiting Canvas 2D reduced its usage from 50.7% to 1.3%. The most reproducible pattern is therefore: prohibition works for technology/background defaults, while forced iteration helps mainly with title fixation.

These findings suggest that creative artifact generation is a useful behavioral probe for language models, complementary to benchmarks and diagnostic prompts. The "default exhibit" archetype, the model-specific signatures, and the intervention hierarchy are all measurable, reproducible properties of the models under study.

The full dataset (1,138 exhibits, analysis scripts, per-exhibit metrics) is available at https://huggingface.co/datasets/eclecti-build/model-theory.

---

## References

Boden, M. A. (2004). *The Creative Mind: Myths and Mechanisms* (2nd ed.). Routledge.

Chollet, F. (2019). On the Measure of Intelligence. *arXiv:1911.01547*.

Cloud, A., Le, M., Chua, J., Betley, J., Sztyber-Betley, A., Hilton, J., Marks, S., & Evans, O. (2025). Subliminal Learning: Language models transmit behavioral traits via hidden signals in data. *arXiv:2507.14805*.

Colton, S. (2008). Creativity Versus the Perception of Creativity in Computational Systems. *Proceedings of the AAAI Spring Symposium on Creative Intelligent Systems*.

Ghaleb, T. A. (2026). Fingerprinting AI Coding Agents on GitHub. *arXiv:2601.17406*.

Guilford, J. P. (1967). *The Nature of Human Intelligence*. McGraw-Hill.

Han, B., Kwon, D., & Gratch, J. (2026). Personality Expression Across Contexts: Linguistic and Behavioral Variation in LLM Agents. *arXiv:2602.01063*.

Munker, S. (2025). Fingerprinting LLMs through Survey Item Factor Correlation: A Case Study on Humor Style Questionnaire. *Proceedings of EMNLP 2025*.

Pei, Z., Zhen, H.-L., Zhang, Y., Yang, Z., Li, X., Yu, X., Yuan, M., & Yu, B. (2025). Behavioral Fingerprinting of Large Language Models. *arXiv:2509.04504*.

Ritchie, G. (2007). Some Empirical Criteria for Attributing Creativity to a Computer Program. *Minds and Machines*, 17(1), 67-91.

Wenger, E., & Kenett, Y. N. (2025). We're Different, We're the Same: Creative Homogeneity Across LLMs. *arXiv:2501.19361*.

Xu, W., Jojic, N., Rao, S., Brockett, C., & Dolan, B. (2025). Echoes in AI: Quantifying Lack of Plot Diversity in LLM Outputs. *arXiv:2501.00273*.

Xu, Z., & Sheng, V. S. (2026). A Behavioral Fingerprint for Large Language Models: Provenance Tracking via Refusal Vectors. *arXiv:2602.09434*.

Zhang, J., Sleight, H., Peng, A., Schulman, J., & Durmus, E. (2025). Stress-Testing Model Specs Reveals Character Differences among Language Models. *arXiv:2510.07686*.

Zierahn, K., Cachero, C., Korhonen, A., & Oliver, N. (2026). LLMs Aren't Human: A Critical Perspective on LLM Personality. *arXiv:2603.19030*.
