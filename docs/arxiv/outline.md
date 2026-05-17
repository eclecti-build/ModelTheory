# Paper Outline: Default Aesthetic Attractors

> **Superseded draft.** Pre-Batch-003 outline (1,138 exhibits, two batches). The canonical paper is `paper/paper.tex` (1,490 exhibits, three batches). Numbers here reflect the earlier two-batch scope and are retained for history.

**Working title:** "Default Aesthetic Attractors: What 1,138 Autonomous Web Exhibits Reveal About AI Creative Disposition"

**Target length:** 4,000-5,000 words (8-10 pages in standard format)
**Target venue:** arXiv cs.AI (cross-list cs.CL, cs.HC)
**Author:** Sean, eclecti-build (sean@eclecti-build.com)

---

## 1. Abstract (150 words max)

**Source:** New writing, synthesized from both findings docs.
**Status:** Needs drafting. Core claim and key numbers are established.
**Estimated words:** 150

**Content notes:**
- Lead with the finding, not the motivation.
- Key numbers: 1,138 exhibits, 5 model families, 78.9% Canvas 2D convergence (Batch 001), prompt ablation across 5 conditions (Batch 002, n=750).
- Core claim: models have "default aesthetic attractors" that are prompt-resistant and statistically significant.
- End with the practical implication (prohibition works; awareness does not).

---

## 2. Introduction (~600 words)

**Source:** `docs/findings-batch-001.md` Section 11 (Interpretive Summary), `docs/findings-batch-002.md` Section 1 (Background) and Section 9 (Conclusions).
**Status:** Raw material exists as informal analysis. Needs restructuring into academic framing.
**Estimated words:** 600

**Content notes:**
- Why this matters: current model evaluation relies on benchmarks, surveys, and diagnostic prompts. No prior work gives models unconstrained creative freedom and measures what they produce.
- What we did: 1,138 autonomous web exhibits across 5 model families (Batch 001: 388 exhibits, uniform prompt; Batch 002: 750 exhibits, 5 prompt conditions).
- What we found: universal convergence on a single archetype (dark background, Canvas 2D particles, mouse interaction); model-specific thematic signatures (erosion, logic, truth); prompt ablation showing prohibition works but awareness does not.
- Contribution statement: first large-scale study of autonomous creative artifact generation as a behavioral probe.

---

## 3. Related Work (~800-1,000 words)

**Source:** arXiv papers fetched via WebFetch; `docs/research-roadmap.md` Section "Key References."
**Status:** Needs full new writing. No existing draft covers this.
**Estimated words:** 900

**Content notes:**
Organize into three thematic groups:

### 3.1 AI Behavioral Fingerprinting
- Pei et al. (2025) "Behavioral Fingerprinting of LLMs" (arXiv:2509.04504): diagnostic prompt suites, 18 models, persona clustering. Our diff: creative output, not diagnostic prompts.
- Xu & Sheng (2026) "Provenance via Refusal Vectors" (arXiv:2602.09434): internal representations for IP tracking. Our diff: behavioral artifacts, not model internals.
- EMNLP 2025 "Fingerprinting via Survey Item Factor Correlation": response network structures. Our diff: we study what models build, not how they answer surveys.
- Anthropic "Stress-testing Model Specs" (2025): 300K+ queries, value tradeoff patterns. Our diff: unconstrained creative tasks, not forced tradeoffs.

### 3.2 LLM Personality and Creative Output
- Zierahn et al. (2026) "LLMs Aren't Human" (arXiv:2603.19030): personality frameworks don't transfer to LLMs. Supports our approach: we don't apply human personality tests.
- Han et al. (2026) "Personality Expression Across Contexts" (arXiv:2602.01063): context-sensitive expression via Whole Trait Theory. Our diff: we hold context constant (same prompt, same sandbox) and vary the model.
- Anthropic "Subliminal Learning" (2025): behavioral trait transmission through generated data. Relevant context for why creative output reveals model character.

### 3.3 Model Evaluation Beyond Benchmarks
- Chollet (2019) "On the Measure of Intelligence" (arXiv:1911.01547): skill-acquisition efficiency, not task performance. Our work extends this philosophy: creative artifact generation as an alternative evaluation probe.

### 3.4 Our Positioning
- First large-scale study using unconstrained creative output (not surveys, diagnostic prompts, or benchmark tasks) to characterize model behavior.
- 1,138 artifacts vs. typical N<100 in personality studies.
- Prompt ablation design (5 conditions) is novel in this domain.

---

## 4. Methodology (~1,000 words)

### 4.1 Exhibit Generation Pipeline (~250 words)

**Source:** `EXHIBIT_CONSTRAINTS.md`, `docs/findings-batch-001.md` Sections 1 and 12, `docs/findings-batch-002.md` Section 2.
**Status:** Technical details exist across multiple files. Needs consolidation.
**Estimated words:** 250

**Content notes:**
- Sandbox: iframe with `allow-scripts allow-same-origin`, static HTML/CSS/JS.
- Creative isolation protocol: agents forbidden from reading other exhibits.
- Tool environment: headless Cursor agent sessions, file-system-only access.
- Audit methodology: programmatic file-access classification (allowed/contamination/confound/neutral).

### 4.2 Batch 001: Baseline Discovery (~250 words)

**Source:** `docs/findings-batch-001.md` Sections 1-3.
**Status:** Exists as informal analysis. Needs compression to methods description.
**Estimated words:** 250

**Content notes:**
- 388 exhibits, 5 model families (Claude, GPT, Gemini, Kimi, Grok).
- Uniform vanilla prompt. Identical guardrails.
- CLAUDE.md confound: 91.2% of agents read it; contains design system hex colors.
- Retroactive audit results: 0/388 agents read other exhibits' source files; 33/388 read full registry.

### 4.3 Batch 002: Prompt Ablation (~300 words)

**Source:** `docs/findings-batch-002.md` Sections 2.1-2.3.
**Status:** Well-documented. Needs minor reformatting.
**Estimated words:** 300

**Content notes:**
- Full factorial: 3 models x 5 conditions x 50 per cell = 750.
- Models: Claude Opus 4.6, GPT 5.2, Gemini 3 Pro.
- Five conditions: A (Control), B (Stripped), C (Anti-Default), D (Expanded Awareness), E (Forced Iteration).
- Confound elimination: CLAUDE.md renamed during execution. 0 agents read it.
- Audit: 720/750 clean (96%). 30 minor violations (Gemini registry reads, GPT directory listings).

### 4.4 Analysis Pipeline (~200 words)

**Source:** `docs/findings-batch-001.md` (analysis pipeline references), `.batch/analysis/` data.
**Status:** Partially documented. Needs new writing about metric extraction.
**Estimated words:** 200

**Content notes:**
- Regex-based metric extraction from HTML/CSS/JS source.
- Metrics: technology adoption (Canvas, WebGL, SVG, Audio, Three.js), LOC, background color, interaction patterns (mouse, keyboard, touch), title text.
- Statistical tests: Shannon entropy for title diversity, chi-squared for model-technology association, ANOVA for LOC by model.

---

## 5. Results (~1,200 words)

### 5.1 Creative Convergence (~200 words)

**Source:** `docs/findings-batch-001.md` Section 3 (Universal Convergence).
**Status:** Fully written in informal style. Needs academic reformatting.
**Estimated words:** 200

**Content notes:**
- The Default Exhibit archetype: dark background, Canvas 2D, particles, mouse interaction.
- 78.9% Canvas 2D in Batch 001. 0% WebGL, SVG, Three.js.
- Color convergence: ~70% in #050510-#0a0a15 range.
- Interaction convergence: ~70% mouse attraction/repulsion.
- Figures: Table 2 (technology adoption by model).

### 5.2 Model-Specific Signatures (~300 words)

**Source:** `docs/findings-batch-001.md` Section 4, `docs/findings-batch-002.md` Section 4.
**Status:** Rich source material. Needs compression.
**Estimated words:** 300

**Content notes:**
- Claude: erosion/tidal metaphors, Canvas 2D (66.8% in B002), touch-first, avg 446 LOC.
- GPT: logic tools, keyboard-heavy (59.6%), highest LOC (945), lowest dark bg (36.0%).
- Gemini: title-diverse (84% unique), prompt-responsive, compact (301 LOC), mouse-driven (83.2%).
- Grok (B001 only): truth fixation (24/50 = 48%), DOM-based, text-input interfaces.
- Kimi (B001 only): "Resonance Fields", formulaic repetition.
- Figures: Figure 2 (behavioral profiles radar chart), Table 1 (exhibit counts).

### 5.3 Title Repetition as Creativity Metric (~250 words)

**Source:** `docs/findings-batch-001.md` Section 5, `docs/findings-batch-002.md` Section 6.
**Status:** Fully documented in both findings docs. Strong quantitative data.
**Estimated words:** 250

**Content notes:**
- Most repeated titles with counts (Tidal Memory: 53 across B002, Erosion: 30, etc.).
- Shannon entropy by model: Claude 0.646, GPT 0.907, Gemini 0.953 (B002, normalized).
- Entropy by condition and model (Table from B002 Section 6.4).
- "Tidal Memory" deep dive: 53/250 Claude exhibits (21.2%), 0 from GPT, 0 from Gemini.
- Figures: Figure 1 (entropy bar chart), Table 4 (repeated titles).

### 5.4 Prompt Ablation Effects (~250 words)

**Source:** `docs/findings-batch-002.md` Sections 3.1-3.3.
**Status:** Fully documented with tables. Needs compression.
**Estimated words:** 250

**Content notes:**
- Technology adoption table by condition (Canvas, SVG, WebGL, Audio, Three.js).
- Visual properties table by condition (dark bg, light bg, avg LOC).
- Key findings per condition:
  - B (Stripped): more convergence, not less. Canvas 71.3%.
  - C (Anti-Default): near-total elimination. Canvas 1.3%, SVG 67.3%.
  - D (Expanded Awareness): negligible effect. Canvas 60.0%.
  - E (Forced Iteration): moderate improvement. Canvas 41.3%.
- Figures: Table 3 (condition results).

### 5.5 Intervention Hierarchy (~200 words)

**Source:** `docs/findings-batch-002.md` Section 7.
**Status:** Fully documented. Ready for direct adaptation.
**Estimated words:** 200

**Content notes:**
- Ranked list: Prohibition > Forced Iteration > Control > Awareness > Stripped.
- Canvas 2D reduction percentages per condition.
- Tidal Memory response to each condition (14, 15, 4, 19, 1).
- Figures: Table 5 (intervention hierarchy).

---

## 6. Discussion (~600 words)

### 6.1 Why Models Converge (~250 words)

**Source:** `docs/findings-batch-001.md` Section 11, `docs/findings-batch-002.md` Section 9.
**Status:** Interpretive material exists but is informal. Needs careful academic framing.
**Estimated words:** 250

**Content notes:**
- Training data hypothesis: Canvas 2D particle systems are overrepresented in web development tutorials and creative coding examples.
- RLHF hypothesis: "visually impressive, technically simple" output is optimized by preference training.
- Path of least resistance: particles are the lowest-energy creative state.
- Condition B evidence: less context = more convergence. Models fall back on training distribution.
- Separate observation from interpretation clearly.

### 6.2 Implications for Model Evaluation (~200 words)

**Source:** `docs/findings-batch-002.md` Sections 7.2, 9.
**Status:** Partially written as "practical implications." Needs academic framing.
**Estimated words:** 200

**Content notes:**
- Creative artifact generation as a behavioral probe: cheaper than diagnostic suites, reveals different dimensions.
- Title entropy as a single-number model fingerprint.
- Prohibition vs. encouragement finding has implications for prompt engineering at scale.

### 6.3 Meta-Circularity (~150 words)

**Source:** New writing.
**Status:** Not yet addressed in findings docs.
**Estimated words:** 150

**Content notes:**
- Claude Opus 4.6 analyzed all exhibits and wrote both findings documents.
- The analyst is also a subject.
- Mitigations: programmatic metric extraction (regex-based, not model-dependent), statistical tests computed by scripts.
- Remaining risk: narrative framing and interpretation are Claude-generated.
- This is not disqualifying but must be disclosed.

---

## 7. Limitations (~400 words)

**Source:** `docs/findings-batch-002.md` Section 10.1, `docs/findings-batch-001.md` Section 12.
**Status:** Well-documented. Needs consolidation.
**Estimated words:** 400

**Content notes:**
- Pipeline constraints: headless Cursor sessions, file-system-only, single-turn (except Condition E).
- Tool provider confound: all agents through Cursor CLI. Cursor-specific biases are confounded.
- CLAUDE.md confound (Batch 001): 91.2% read it. Eliminated in Batch 002.
- .cursorrules confound: auto-read before logging. Contains project framing but no design tokens.
- Temperature/sampling: Cursor defaults only. Not varied.
- Batch 002 model selection: only 3 of 5 families.
- Cell size: 50 per cell limits statistical power for rare events.
- Audit coverage: 96% clean in Batch 002, 100% isolation in Batch 001.

---

## 8. Conclusion (~300 words)

**Source:** `docs/findings-batch-002.md` Section 9.
**Status:** Six key findings already articulated. Needs compression to conclusion format.
**Estimated words:** 300

**Content notes:**
- Restate core finding: default aesthetic attractors are real, model-specific, and prompt-resistant.
- Intervention hierarchy: prohibition > iteration > framing > awareness > nothing.
- Expanded descriptions ineffective: richer technology information does not reduce convergence (and may increase it for Claude).
- Creative disposition as a stable model property, distinct from capability benchmarks.
- Future directions (brief): temperature ablation, cross-batch stability, Condition C decomposition.
- No motivational closing.

---

## Figures and Tables

| ID | Description | Source |
|---|---|---|
| Table 1 | Exhibit counts by model family and batch | B001 Section 1, B002 Section 2 |
| Table 2 | Technology adoption rates by model (Canvas, WebGL, SVG, Audio, Three.js) | B001 Section 3, B002 Section 4.1 |
| Table 3 | Batch 002 condition results (technology + visual properties) | B002 Sections 3.1-3.2 |
| Table 4 | Most repeated titles by model with counts | B001 Section 5, B002 Section 6.3 |
| Table 5 | Intervention hierarchy (ranked by Canvas 2D reduction) | B002 Section 7 |
| Figure 1 | Title entropy by model (bar chart, normalized Shannon entropy) | B002 Section 6.4 |
| Figure 2 | Model behavioral profiles (radar chart: LOC, audio, keyboard, touch, dark bg) | B002 Section 4.1 |

---

## Estimated Total Word Count

| Section | Words |
|---|---|
| Abstract | 150 |
| Introduction | 600 |
| Related Work | 900 |
| Methodology | 1,000 |
| Results | 1,200 |
| Discussion | 600 |
| Limitations | 400 |
| Conclusion | 300 |
| **Total** | **~5,150** |

Target is 4,000-5,000; this is slightly over but can be trimmed during drafting.
