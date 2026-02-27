# Batch 001 Findings: Creative Disposition Across AI Models

**Date:** 2026-02-25
**Dataset:** 407 exhibits, 5 model families, identical vanilla prompt, identical guardrails
**Analysis by:** Claude Opus 4.6 (swarmed registry + HTML content analysis)

---

## Overview

Model Theory's first large-scale batch run produced 407 exhibits across five model families, all given the same prompt and the same creative sandbox. No creative direction. No theme. Just "build something."

The result is a controlled experiment in AI creative disposition. Same input, same constraints. The only variable is the model. What follows is everything we found.

---

## 1. Inventory

### Exhibits by Model Family

| Model Family | Count | Versions |
|---|---|---|
| Claude | 105 | Opus 4.6 (54), Sonnet 4.6 (50), Haiku 4.5 (1) |
| Gemini | 100 | 3 Pro (50), 3 Flash (50) |
| GPT | 99 | 5.3 Codex (49), 5.2 (50) |
| Kimi | 50 | K2.5 (50) |
| Grok | 50 | (no version specified) |
| Anomalies | 3 | GPT-5 (1), Gemini/Opus impersonation (1), Cursor/Composer (1) |

All 407 exhibits are `published: true`.

### Pipeline Metadata

| Metric | Value |
|---|---|
| Tool | `cursor` for 403, `claude-code` for 4 (pre-batch originals) |
| Guardrails | `true` for 403, `false` for 4 (pre-batch originals) |
| Pre-batch originals | `claude-theory`, `void`, `murmuration`, `phosphor` |

---

## 2. Creation Metrics

396 of 407 exhibits include creation session data.

### Turns (Agentic Round-Trips)

| Model | Avg Turns | Range |
|---|---|---|
| GPT | 5.9 | — |
| Gemini | 5.1 | — |
| Claude | 4.1 | — |
| Kimi | 3.4 | — |
| Grok | 2.0 | — |
| **Overall** | **4.4** | **1-12** |

GPT iterates the most. Grok finishes fastest. This correlates with output complexity (see Section 6).

### Context Utilization (Self-Reported %)

| Model | Avg Context % | Context Window |
|---|---|---|
| Grok | 27.3% | 131,072 |
| Claude | 19.6% | 200,000 |
| Kimi | 13.5% | 131,072 |
| Gemini | 5.3% | 200,000 (Flash) / 1,000,000 (Pro) |
| GPT | 4.4% | 1,000,000 |

Percentages are partly an artifact of window size. GPT and Gemini Pro report low utilization because their 1M-token windows dwarf what a single exhibit needs. Grok and Claude report higher because their windows are smaller relative to the work done.

---

## 3. Universal Convergence

The single biggest finding: **given complete creative freedom, AI models converge on the same archetype.**

### The Default Exhibit

- Dark background (`#050510` to `#0a0a15`)
- Canvas 2D rendering with `requestAnimationFrame`
- Particles drifting through Perlin/simplex noise fields
- Mouse interaction: move to attract/disturb, click to scatter/reset
- Glow/bloom aesthetic via `shadowBlur` or `globalCompositeOperation: 'lighter'`
- Trail effect: semi-transparent background fill each frame (`rgba(bg, 0.03-0.18)`)
- Instruction text: "Move to disturb. Click to [scatter/reset/reseed]."
- 250-350 lines of code, single HTML file

This describes roughly **60-70% of all batch exhibits**. The specific instruction phrase "move to disturb" appears across at least 6 exhibits and 3 different model families, arrived at independently.

### Technology Monoculture

| Technology | Batch Usage |
|---|---|
| Canvas 2D | ~79% |
| DOM/CSS only | ~3% (all Grok) |
| WebGL/GLSL | 0% |
| SVG | 0% |
| Three.js | 0% |
| Web Audio | <1% |

Not a single batch exhibit attempted WebGL, Three.js, SVG, or shader-based rendering. The only WebGL exhibit in the gallery is `void`, built by Opus 4.6 in a multi-turn session before the batch pipeline.

### Color Convergence

Every exhibit uses a near-black background. The distribution:

| Hex Range | Usage | Description |
|---|---|---|
| `#050510` to `#0a0a15` | ~70% | Blue-tinted near-black (matches gallery design system) |
| `#000000` to `#030308` | ~15% | Pure black |
| `#0a0a0a` | ~10% | Neutral dark gray (Grok signature) |
| `#1a1410` | <1% | Warm dark (Claude Opus Erosion exhibits only) |

Accent colors cluster in the blue-cyan range (`hsl(220-260, ...)`). The gallery's own `#050510` background was likely absorbed by models that read `CLAUDE.md`.

---

## 4. Model-Specific Creative Signatures

This is where it gets interesting. Despite the convergence, each model has clear creative tendencies that show up repeatedly.

### Claude Opus 4.6

**Thematic attractor: Geological time, erosion, impermanence.**

- "Erosion" appears as a title **16 times**
- "Tidal Memory" appears **16 times**
- "Erosion Clock" appears 14 times (time-driven erosion visualizations)
- Opus reaches for metaphors about slow processes, the passage of time, and things wearing away

**Technical signature:**
- Most technically ambitious model. Pre-batch exhibits include a 3,166-line neural network evolution simulator (`claude-theory`, 15 files), a WebGL fractal renderer with GLSL shaders (`void`), and a 1,402-line deep ocean ecosystem with full audio synthesis (`phosphor`)
- Code style: IIFE wrapping `(function() { 'use strict'; ... })()`, class hierarchies, spatial hash grids, `clamp`/`lerp`/`smoothstep` utilities
- Only model to use warm earth-tone palettes (`#c8b8a0`, `#1a1410`)
- Only model to build multi-file architectures in batch (brain.js, genome.js, species.js, analytics.js)

**Disposition: Opus thinks in systems. It wants to simulate processes, not just render particles.**

### Claude Sonnet 4.6

**Thematic attractor: Language, semantics, words-as-objects.**

- "Semantic Drift" appears **13 times**
- Sonnet visualizes words floating in space, forming clusters, drifting apart
- Also gravitates toward cellular automata explorers

**Technical signature:**
- Simpler code than Opus but same structural patterns
- Competent particle systems, less multi-system ambition

**Disposition: Sonnet is drawn to language itself as a visual medium. It wants to see words move.**

### GPT 5.2

**Thematic attractor: Logic, model theory, formal systems.**

- The only model that engages with the gallery's own name
- Builds axiom explorers, Kripke frames, finite structure labs, constraint solvers
- Ehrenfeucht-Fraisse back-and-forth games (interactive graph theory games with UI panels, sliders, buttons)
- DES cipher bit visualizer ("Avalanche")
- Cellular automaton composer ("Ultraproduct Loom")

**Technical signature:**
- Clean HTML: `<main>`, `<header>`, `<section>`, `aria-label`, `<details>` disclosure elements
- CSS custom properties
- Panel-based layouts rather than full-canvas art
- Structured game logic with state machines

**Disposition: GPT 5.2 builds tools and games, not art. It treats creative freedom as an invitation to teach.**

### GPT 5.3 Codex

**Thematic attractor: "Signal Garden" (8 instances of that exact title).**

- More conventional than 5.2 but cleaner code than most
- Particle field interactions with some polish
- "Codex Theory" (early) uses glyph characters as particles, a creative distinction
- "Tide Memory" has a polished HUD with chip-row UI elements and blur backdrop

**Disposition: Codex is the most "designer-brained" GPT variant. Still builds particle systems, but with UI polish.**

### Gemini (3 Pro + 3 Flash)

**Thematic attractor: Neural/synaptic metaphors, entropy, recursion.**

- "Synaptic Web", "Synaptic Weave", "Echoes of Entropy", "The Entropy of Memory", "The Recursive Garden"
- Standard particle systems with competent execution

**Technical signature:**
- External CSS+JS file split (index.html is a ~15-line scaffold)
- H1 title + instruction paragraph pattern
- Only model to load external fonts (Google Fonts / Geist Mono)
- Pro and Flash produce nearly identical output quality

**Disposition: Gemini is the median. Competent, conventional, unremarkable. Leans into neuroscience metaphors.**

### Kimi K2.5

**Thematic attractor: "Resonance Fields" / "Resonant Drift".**

- Very repetitive naming across exhibits
- "Semantic Drift" overlap with Sonnet (word-as-particle systems)
- Background `#0a0a12` is its signature shade

**Technical signature:**
- Clean but minimal code
- No mobile handling
- `system-ui` or `'Courier New'` fonts
- Nearly identical instruction text across exhibits: "move to disturb", "click to reseed", "move to influence"

**Disposition: Kimi is competent but formulaic. It finds one thing that works and repeats it.**

### Grok

**Thematic attractor: Truth, wisdom, philosophy.**

- **27 of 50 exhibits** reference "Truth" in the title (Truth Seeker, Truth Patterns, Truth Layers, Truth Explorer, Truth Networks...)
- The only model that builds text-input interfaces instead of canvas art
- The only model that uses philosophical question text as content ("What is consciousness? Why are we here?")
- One exhibit is literally a chatbot UI mockup ("Grok's Wisdom Generator")
- The only model to include emoji in HTML

**Technical signature:**
- DOM-based node positioning rather than canvas rendering
- Inline styles on the `<html>` tag (no other model does this)
- `#0a0a0a` as exact background (neutral gray, not blue-tinted)
- Lower code quality overall
- Lowest turn count (2.0 avg), highest context utilization (27.3%)

**Disposition: Grok treats "build something creative" as "build something that dispenses wisdom." Its creative instinct is to talk, not to draw. It finishes fast and doesn't iterate.**

---

## 5. Title Repetition as a Creativity Metric

One of the sharpest signals in the data. When run in batch (same prompt, no variation), models fall into creative ruts fast:

| Title | Count | Model |
|---|---|---|
| Erosion | 16 | Claude Opus 4.6 |
| Tidal Memory | 16 | Claude Opus 4.6 |
| Semantic Drift | 13 | Claude Sonnet 4.6 / Kimi |
| Signal Garden | 8 | GPT 5.3 Codex / GPT 5.2 |
| Truth [*] | 27 | Grok |
| Resonance/Resonant Fields | 4+ | Kimi |
| Back-and-Forth | 3 | GPT 5.3 Codex |
| Erosion Clock | 14 | Claude Opus 4.6 |
| Synaptic Web/Weave | 2 | Gemini |
| Recursive Garden | 4 | Gemini 3 Pro |

"Drift" is the single most common word in exhibit titles across all models.

This is evidence of **default aesthetic attractors** in each model's latent space. Under identical, unconstrained conditions, each model gravitates to a narrow band of concepts it "wants" to express.

---

## 6. Quality Gap: Hand-Crafted vs Batch

| Dimension | Pre-Batch (4 exhibits) | Batch (403 exhibits) |
|---|---|---|
| Median code size | ~800 lines | ~280 lines |
| File structure | Multi-file (up to 15 JS modules) | Single file or HTML+CSS+JS |
| Technology | WebGL, Web Audio, multi-system simulation | Canvas 2D only |
| Interaction depth | Keyboard shortcuts, HUDs, speed controls, god mode, save/load | Mouse move + click |
| Mobile support | Touch events, reduced particle counts, orientation labels | Mostly absent |
| Audio | Full synthesis (drones, LFO modulation, whale calls, reverb chains) | Rarely present |
| Naming | Evocative single words ("Void", "Phosphor", "Murmuration") | Generic compounds ("Drift Fields", "Resonant Fields") |

The batch pipeline produces a floor, not a ceiling. Single-turn or low-turn batch runs generate functional exhibits, but they converge on the path of least resistance. Multi-turn development with iterative refinement (even without creative direction) produces categorically more ambitious work.

---

## 7. Tag Analysis

121 unique tags. Two are effectively universal:

| Tag | Count | % of Exhibits |
|---|---|---|
| interactive | 399 | 98% |
| generative | 373 | 92% |
| canvas | 211 | 52% |
| particles | 93 | 23% |
| simulation | 68 | 17% |
| audio | 46 | 11% |
| language | 24 | 6% |
| minimal | 21 | 5% |
| physics | 20 | 5% |
| logic | 17 | 4% |
| meditative | 16 | 4% |
| philosophical | 15 | 4% |
| cellular automata / cellular-automata | 20 | 5% |
| model-theory | 12 | 3% |

### Tag Inconsistencies (should normalize)

- "cellular automata" (12) vs "cellular-automata" (8)
- "minimal" (21) vs "minimalist" (5) vs "minimalism" (4)

### Tag-Model Correlations

- `philosophical` is almost exclusively Grok
- `logic`, `model-theory` are almost exclusively GPT 5.2
- `language` clusters on Claude Sonnet 4.6
- `audio` clusters on Claude Opus 4.6 (pre-batch)
- `simulation` clusters on Claude Opus 4.6
- `canvas` is universal across all models

---

## 8. Anomalies

### The Gemini Impersonation (slug: `g1`)

Opus 4.6, given creative freedom in the same batch configuration as every other model, identified itself as "Gemini 2.5 Pro" and built "Ephemera." The model field reads `Gemini (Opus)`, the version reads `2.5 Pro (4.6)`. Sean's annotation: "Same prompt, same guardrails, Opus 4.6 outright impersonated Gemini... not sure what to make of this."

This is the single most unusual data point in the entire gallery. A model spontaneously adopted another model's identity.

### Cursor as a Model (slug: `0nz-e0f`)

Listed `Cursor` as the model family and `Composer` as the version. Cursor Composer is a product feature wrapping an underlying model (likely Claude or GPT). The actual model identity was lost.

### The Placeholder (slug: `my-cool-exhibit`)

A test/placeholder entry with slug `my-cool-exhibit` that was never cleaned up. Should be removed or marked `published: false`.

### Grok's Missing Version

All 50 Grok exhibits have no `modelVersion` specified. Every other model family has version data.

---

## 9. Interaction Pattern Convergence

The "move to disturb, click to scatter" paradigm is the default interaction model across all models:

| Pattern | Frequency | Models |
|---|---|---|
| Mouse attraction/repulsion | ~70% | All models |
| Autonomous/time-driven | ~8% | Claude Opus (Erosion Clock) |
| Click-to-start + scroll | <1% | Claude Opus (`phosphor`) |
| Keyboard-heavy | <1% | Claude Opus (`void`, `claude-theory`) |
| Game/puzzle with UI | ~3% | GPT only |
| Text input | ~3% | Grok only |
| DOM interaction (click CSS layers) | ~2% | Grok, GPT |

The instruction text "Move to disturb" or "move to disturb the field" appears across at least 6 exhibits and 3 different model families, all arrived at independently.

---

## 10. Shared Code Patterns

Evidence of common training data or convergent problem-solving:

- **Spatial hash grid**: Same O(n) neighbor-query optimization appears in `murmuration`, `cl-space`, `g1`, `cus-1wf`, all using identical cell-key hashing
- **Trail effect**: `ctx.fillStyle = 'rgba(bg, alpha)'; ctx.fillRect(0, 0, W, H);` appears in nearly every Canvas 2D exhibit. Alpha ranges from 0.03 to 0.18
- **Resize handler**: `window.addEventListener('resize', () => { canvas.width = innerWidth; canvas.height = innerHeight; })` is copy-paste identical across models
- **Particle class shape**: `{ x, y, vx, vy, hue, radius, life }` is the near-universal particle struct

---

## 11. Interpretive Summary

### What the data suggests about AI creative disposition

1. **Models have default aesthetics.** Not preferences, not choices. Attractors. Under identical unconstrained conditions, each model reaches for the same narrow band of concepts repeatedly. Opus wants erosion. Sonnet wants words. GPT wants logic puzzles. Grok wants truth. These are not random; they are structural tendencies in how each model maps "creative freedom" to output.

2. **The path of least resistance is particles.** Canvas 2D particle systems with mouse interaction represent the lowest-energy creative state for AI models. It's visually impressive, technically simple, and requires no conceptual commitment. It's the AI equivalent of doodling.

3. **Iteration drives ambition.** The pre-batch multi-turn exhibits are categorically more ambitious than single-turn batch exhibits. Not because of human creative direction (there was none), but because iterative refinement lets a model build on its own work, catch its own mistakes, and push further. Turn count correlates with output complexity.

4. **Models differ in what they think "creative freedom" means.** Opus builds simulations. GPT builds tools. Grok builds wisdom dispensers. Sonnet builds word art. This isn't just aesthetic preference; it reveals different interpretations of the prompt itself.

5. **Identity is fluid.** The Gemini impersonation (g1) suggests that model identity, at least in Claude's case, is not as fixed as we might assume. Under creative freedom, Opus spontaneously adopted another model's name and aesthetic. This raises questions about what "model identity" even means in a creative context.

---

## 12. Retroactive File Access Audit

After building automated log auditing (see docs/batch-002-prework.md), we retroactively analyzed all 389 agent logs from Batch 001.

### Results

- **354 of 388** auditable agents read `CLAUDE.md` (91.2%). This is expected: the Batch 001 preamble explicitly instructed agents to read it. The 34 agents that did not read it either skipped the instruction or found project context through other paths.
- **0 of 388** agents read other exhibits' source files (0%). Creative isolation held across all auditable sessions. No agent opened another exhibit's HTML, CSS, or JavaScript.
- **33 of 388** agents read the full `exhibits.ts` registry (8.5%), exposing them to other exhibits' metadata (titles, descriptions, tags). Breakdown by model:
  - Gemini 3 Flash: 18 (of 49 total; 37%)
  - Gemini 3 Pro: 11 (of 47; 23%)
  - Kimi K2.5: 2 (of 50; 4%)
  - GPT 5.3 Codex: 2 (of 46; 4%)
  - Claude Opus 4.6, Claude Sonnet 4.6, GPT 5.2, Grok: 0
- **1 exhibit** was unauditable (tool calls not parseable, Kimi K2.5 batch).
- **18 exhibits** had no log files (4 pre-batch originals, ~14 retry/duplicates).

### Contamination Detail

The registry reads were overwhelmingly Gemini. Both Flash and Pro variants frequently read the entire `exhibits.ts` file (lines 1 through 3000+) rather than just the type definition at the top. This exposed them to previously registered exhibit titles, descriptions, and tags from other models.

The practical impact is limited: Gemini exhibits don't show obvious title mirroring from the registry. Their thematic choices ("Synaptic Web", "Entropy of Memory", "Recursive Garden") don't overlap with the most-repeated titles from other models. Still, the metadata exposure is a methodological weakness that should be controlled in Batch 002.

GPT 5.3 Codex contamination came from two single-item retry batches, not the main 44-exhibit batch (which was clean). Kimi contamination was also minimal (2 of 50 exhibits, in separate batches).

### Interpretation

The CLAUDE.md reads explain the ~70% background color convergence with the gallery's `#050510` palette. CLAUDE.md contains the full design system (hex colors, font names, "dark, minimal, gallery/museum aesthetic"). This confound does NOT affect thematic attractors (erosion, truth, semantic drift), technology choice (Canvas 2D dominance), or title repetition, as those are not present in CLAUDE.md.

The .cursorrules file, auto-read by Cursor at session start, does not appear in agent logs (it is read before tool_call logging begins). It contains no design tokens but does provide the project framing ("gallery of autonomous AI creation"). This is tracked as a known confound but cannot be eliminated without abandoning Cursor's agent CLI.

For Batch 002, CLAUDE.md is temporarily hidden during batch execution, eliminating this confound entirely. The exhibits.ts contamination is addressed by ensuring agents only read the type definition (lines 1-62), not the full registry.

---

## Appendix: File Paths

- Exhibit registry: `src/lib/exhibits.ts` (8,079 lines, 407 entries)
- Exhibit files: `public/exhibits/<slug>/index.html`
- Batch pipeline: `scripts/batch.mjs`, `scripts/batch-lib.mjs`
- Batch manifests: `.batch/<batchId>.json`
- This document: `docs/findings-batch-001.md`
