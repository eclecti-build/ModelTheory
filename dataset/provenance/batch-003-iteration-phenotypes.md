# Batch 003 Iteration Phenotypes

## Overview

In the Forced-Iteration condition, each agent built a first version, self-critiqued against four structured questions, deleted its files, and rebuilt from scratch. Agent logs from 179 Forced-Iteration sessions show three distinct per-model self-critique styles. This document summarizes them. Full analysis in `docs/findings-batch003-iteration-analysis.md`.

Note: this analysis was not preregistered and is exploratory.

## Claude Opus 4.6: "Self-Flagellating Craftsman"

Structured, bulleted, specific self-critique followed by a genuine conceptual pivot.

- Bulleted critique format: 53/60 (88%)
- Names the specific technology defaulted to (e.g., "Canvas 2D particles," "HSL color cycling"): 58/60 (97%)
- Addresses "defaulted to without considering" question: 49/60 (82%)
- Addresses "more ambitious version" question: 36/60 (60%)
- V1 built particles: 46/60 (77%)
- V2 title changed: 60/60 (100%, including 26 sessions where the v1 title was not registered)
- V2 title cluster: "Erosion" (6x), "Watershed" (5x), "Substrate" (4x), "Strata" (3x), "Palimpsest" (3x)

Claude's critique is diagnostic: it names specific patterns, identifies them as cliche, and proposes an alternative that directly addresses the diagnosed weakness. V1 is typically particles; V2 is typically reaction-diffusion, cellular automata, text-based generative art, or geological simulation. Aesthetic subject matter (erosion, time, decay) persists into V2 even when concept changes.

## GPT 5.2: "One-Liner Compressor"

Compressed, single-sentence critique embedded in workflow narration. No structured format.

- Bulleted critique format: 0/59 (0%)
- Names the specific technology defaulted to: 15/59 (25%)
- V1 title uniqueness: 57/59 (97%) unique titles
- V2 title uniqueness: 47/59 (80%) unique titles
- V2 title changed from V1: 40/59 (68%)
- V2 attractor: "Back and Forth" / "Back-and-Forth" (10/59 = 17%)
- Average final LOC: 119 (lowest of the three models)
- Average assistant text length: 9,315 chars (highest, driven by long planning narration, not critique depth)

GPT's critique reads as a transition marker rather than analysis. It acknowledges V1 is "familiar" or "predictable" in a single sentence and immediately pivots to V2. V1 titles are already varied (57/59 unique), so V1 is less generic than other models. V2 converges on a small set of logic-flavored game concepts (bisimulation games, model-checking tools, Kripke frame editors), likely influenced by the "model theory" framing in the slug.

## Gemini 3 Pro: "Mechanical Rebuilder"

Critique happens only inside internal thinking traces and is vague and process-oriented rather than specific. The mechanical action (delete files, rebuild) is reliably executed.

- Bulleted critique format: 0/60 (0%)
- Names the specific technology defaulted to: 20/60 (33%)
- Mentions anything "generic" or "predictable": 20/60 (33%)
- Uses exact phrasing of any of the four prompt questions: 0/60 (0%)
- Used explicit `deleteToolCall` before rebuilding: 41/60 (68%, highest of the three)
- V1 title "Particle Swarm" literal match: 23/60 (38%); generic-particle-system variants push V1 convergence to ~62%
- V2 title uniqueness: 58/60 (97%, highest of the three)
- V2 technology diversity: 19 distinct tech combinations (vs. Claude 12, GPT 12)

Gemini's thinking traces describe the act of critiquing ("I'm now contemplating originality") without performing the critique. Despite shallow reflection, the mechanical rebuild reliably produces a genuinely different V2. V1 is the most generic of any model; V2 is the most diverse of any model.

## Cross-Model Observation

Iteration effectiveness is inversely correlated with critique depth. Gemini has the shallowest critique (no bulleted format, no prompt-question phrasing, vague thinking traces) and achieves the largest V1-to-V2 delta (most-generic V1, most-diverse V2, V = 0.657 for its Canvas 2D shift). Claude has the deepest critique but its V2 clusters around its secondary attractors (erosion, geology, time). GPT sits in the middle on both dimensions.

This suggests the mechanical instruction to rebuild matters more than the reflective quality of the intervening critique.

## Summary Table

| Metric | Claude | GPT | Gemini |
|---|---|---|---|
| Sessions analyzed | 60 | 59 | 60 |
| Bulleted critique format | 53 (88%) | 0 (0%) | 0 (0%) |
| Names specific defaulted tech | 58 (97%) | 15 (25%) | 20 (33%) |
| V1 title uniqueness | 37/60 | 57/59 | 37/60 |
| V2 title uniqueness | 35/60 | 47/59 | 58/60 |
| Average final LOC | 398 | 119 | 179 |
| Canvas 2D CS to FI delta | 100% to 81.7% | 29.6% to 10.2% | 90.0% to 25.0% |

## Source

Full per-log extraction and examples: `docs/findings-batch003-iteration-analysis.md`.
