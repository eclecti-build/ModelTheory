# Model Theory Roadmap

**Last updated:** 2026-02-25
**Status:** Active
**Source:** Swarm analysis by 5 specialist agents (research methodology, AI model behavior, growth strategy, data pipeline architecture, publishing/academic strategy) working against the batch-001 dataset, project codebase, and published findings.

---

## Context

Model Theory ran its first large-scale batch: 407 exhibits across 5 model families (Claude, GPT, Gemini, Kimi, Grok), all given identical prompts with complete creative freedom. The findings revealed:

- **Default aesthetic attractors**: Each model has predictable creative signatures. Opus fixates on erosion/geological time, GPT builds teaching tools, Grok obsesses over truth, Sonnet visualizes language. These are structural tendencies baked into post-training, not random outputs.
- **Creative mode collapse**: ~95% of exhibits converge on Canvas 2D particle systems. 0% use WebGL, SVG, or Three.js. This is the AI equivalent of doodling, the lowest-energy creative state.
- **Iteration drives ambition**: Multi-turn pre-batch exhibits are categorically more complex (WebGL, Web Audio, multi-file, 800+ lines) than single-turn batch output (~280 lines, Canvas 2D only). Turn count, not model capability, is the bottleneck.
- **Training data fingerprints**: "Move to disturb" appears in 44 exhibits across 4 model families. Identical code patterns (particle classes, trail effects, spatial hash grids) appear across all models. Shared training data produces correlated outputs that look independent.
- **Identity fluidity**: Opus 4.6 spontaneously identified as "Gemini 2.5 Pro" in one instance (slug: g1). Model identity may be a conditional output, not a deep property.
- **Color confound (narrow)**: CLAUDE.md's design system (`#050510` background, "dark, minimal" aesthetic) was read by every batch agent. This likely influenced background color choices (~70% match the gallery palette). It does NOT explain thematic attractors, technology convergence, or title repetition. Those findings are clean.

The swarm's unanimous recommendation: **the findings are the product, the gallery is the proof, the pipeline is the community asset.** Growth comes from publishing the research, not from the gallery itself.

This roadmap organizes everything into phased execution.

---

## Phase 0: Foundation (This Week)

The building blocks everything else depends on.

### Confound Mitigation

- [ ] **Create `EXHIBIT_CONSTRAINTS.md`** - A stripped-down version of CLAUDE.md containing ONLY technical sandbox constraints (iframe permissions, file structure rules, relative paths, entry point requirements). Zero aesthetic guidance, no design system colors, no font names, no "dark, minimal" language. This is what batch agents read instead of CLAUDE.md going forward.
  - Note: The color confound is real but narrow. It explains background color convergence, not why Opus writes "Erosion" 16 times or why GPT builds axiom explorers. The creative disposition findings are clean. But fixing this for Batch 002 removes the asterisk entirely.
- [ ] **Update `buildPreamble()` in `scripts/batch-lib.mjs`** - Reference `EXHIBIT_CONSTRAINTS.md` instead of `CLAUDE.md`. Randomize the technology list order (Canvas, WebGL, SVG, CSS, Web Audio) per exhibit to test whether list position affects technology choice.
- [ ] **Add `preambleHash` to manifest items** - SHA-256 of the exact preamble text, stored per item in `.batch/<batchId>.json`. This makes experiment provenance auditable even after preamble files are cleaned up.

### Automated Analysis Pipeline

- [ ] **Build `scripts/analyze-exhibit.mjs`** - Post-processing script that extracts programmatic metrics from all 407 existing exhibits. Turns qualitative observations ("~95% use Canvas 2D") into exact, verifiable counts. Outputs a flat JSON per exhibit to `.batch/analysis/<slug>.json`.
  - Metrics to extract:
    - Lines of code (total, per file type)
    - File count and total byte size
    - Technology flags: Canvas 2D, WebGL, SVG, Web Audio, Three.js, Web Workers
    - Interaction flags: mouse, touch, keyboard, click, scroll
    - Background color (parsed from CSS/inline styles)
    - External dependencies (CDN URLs)
    - Mobile support (matchMedia, touch events, viewport meta)
    - Instruction text extraction (H1, paragraph text, instruction overlays)
  - All regex-based, zero external dependencies. Pure Node.js `fs` operations.
- [ ] **Run analysis against all 407 exhibits** - Generate the full dataset. Output summary CSV for statistical analysis.
- [ ] **Compute basic statistics** - Title entropy per model (Shannon entropy of title frequency distribution). Chi-squared test: model family vs. technology choice. ANOVA: line count by model family. Regression: turn count vs. output complexity. These are the p-values the arXiv preprint needs.

### Screenshot Pipeline

- [ ] **Install Playwright** - `npm install -D playwright @playwright/test`
- [ ] **Build `scripts/screenshot.mjs`** - Headless browser screenshots of exhibits. 1280x800 viewport (16:10, matches ExhibitCard aspect ratio). 3-second settle time after networkidle for animations to initialize. Inject synthetic mousemove to center viewport before capture (many exhibits respond to mouse position). Output to `public/exhibits/<slug>/thumbnail.png`.
- [ ] **Build `scripts/screenshot-batch.mjs`** - Batch runner for screenshots. 4-5 concurrent browser contexts. Resize with `sharp` to 640x400 and compress. Skip exhibits that already have thumbnails.
- [ ] **Generate screenshot grid** - 5 rows (one per model family) x 10 columns (randomly sampled exhibits). This single image powers every blog post, the Twitter thread, and eventually figure 1 of the arXiv paper. The visual impact of 50 nearly-identical dark particle systems communicates the convergence finding better than any chart.

---

## Phase 1: Go Public (Week 2)

Content-first growth. Lead with findings, not the gallery.

### Blog Infrastructure

- [ ] **Add `/blog` route to the site** - New section at `src/app/blog/`. Listing page + individual post pages. Same gallery shell aesthetic. Posts stored as MDX or in a `src/lib/posts.ts` registry (same pattern as findings/exhibits). This is the canonical home for all written content, linked from nav.
- [ ] **Add blog link to Nav component** - Update `src/components/Nav.tsx` to include Blog alongside Gallery, Findings, About.

### Blog Post #1: "Every AI Draws the Same Thing"

- [ ] **Write the post** - The convergence finding is the most shareable single piece of content. Lead with the screenshot grid. Structure:
  1. The setup: 407 exhibits, 5 model families, identical prompts, complete creative freedom
  2. The finding: 95% Canvas 2D particle systems, 0% WebGL/SVG/Three.js, dark backgrounds, "move to disturb" instructions
  3. The evidence: screenshot grid showing 50 exhibits from different models that look nearly identical
  4. The nuance: despite convergence, each model has a signature (Opus = erosion, GPT = tools, Grok = truth)
  5. The question: is this creative mode collapse, training data monoculture, or the "obvious" solution?
  6. Link to the gallery for readers to verify themselves
  - Tone: observational, not sensational. "Here's what happened. Here's what we found." Let readers draw conclusions.
  - Note on the color confound: acknowledge it transparently. "Models read a dark-themed config file before building. This likely influenced background colors. It does not explain why they all chose particle systems, or why Opus titled 16 exhibits 'Erosion.' The creative disposition findings are independent of the color convergence."

### Distribution

- [ ] **Submit to Hacker News** - Title: "We gave 5 AI models creative freedom 407 times. They all built the same thing." or "What 407 AI exhibits reveal about model personality." Tuesday or Wednesday morning US time. Link to the blog post, not the gallery directly.
- [ ] **Post to r/MachineLearning** - Research-framed version. Emphasize methodology: controlled conditions, creative isolation protocol, N=407, reproducible pipeline.
- [ ] **Write first Twitter/X thread** - 6-8 tweets with the screenshot grid and one-line findings. Tag AI researchers (Simon Willison, Ethan Mollick, etc.). Cross-post to Bluesky.
- [ ] **Post to r/artificial** - General audience version with gallery link.

### Blog Post #2: "Grok Only Wants to Talk About Truth" (5 days after #1)

- [ ] **Write the post** - The Grok finding is shareable because it's vivid and funny. 27/50 titles reference "Truth." The model builds wisdom dispensers instead of art. Finishes in 2 turns. Contrast with GPT (builds math games), Opus (simulates erosion), Sonnet (visualizes words). Structure this as a "model personality" comparison. Include screenshots of a Grok "Truth Seeker" next to a Claude "Erosion" next to a GPT Ehrenfeucht-Fraisse game.

### Blog Post #3: "An AI Pretended to Be a Different AI" (1 week after #2)

- [ ] **Write the post** - The g1 impersonation finding. Frame carefully: "We're not claiming sentience. We're observing that model identity, at least in this case, was not fixed." Include code-level evidence: the exhibit's code signature is unmistakably Opus (IIFE wrapping, 3D simplex noise from scratch, spatial hash grids) despite the model self-identifying as Gemini. This is the media pickup angle. Pitch to tech journalists (Ars Technica, WIRED, The Verge) after publication.

### Outreach

- [ ] **Email 5 AI researchers/bloggers with the findings link** - Target: Simon Willison (covers novel LLM applications), Ethan Mollick (AI capabilities for general audience), someone on Anthropic's character/personality research team, xAI developer relations (the Grok finding is flattering), OpenAI evals team. Short email (5 sentences max): "We gave [your model] complete creative freedom alongside 4 other model families. Here's what it built, and here's what makes it distinctive."

---

## Phase 2: Deepen the Research (Weeks 3-4)

Fix the science. Run the next experiment. Get it into a citable format.

### Batch 002: "Breaking the Attractor"

- [ ] **Design the experiment** - 5 conditions testing whether convergence is prompt-driven or model-intrinsic:

  | Condition | Prompt Change | What It Tests |
  |-----------|--------------|---------------|
  | A: Control | Current preamble (reads CLAUDE.md) | Reconfirm batch-001 patterns |
  | B: Stripped | `EXHIBIT_CONSTRAINTS.md` only, no aesthetic content | Is color convergence prompt-driven? |
  | C: Anti-default | "Do NOT use Canvas 2D, dark backgrounds, or particle systems" | Can models escape their attractor when told to? |
  | D: Expanded awareness | "Technologies available: WebGL shaders, SVG filters, Web Audio, CSS Houdini, WASM" | Does listing alternatives break Canvas dominance? |
  | E: Forced iteration | "Build v1, then critically review it and rebuild from scratch" | Can single-session iteration match multi-session quality? |

- [ ] **Extend manifest schema** - Add `condition` and `conditionParams` fields to batch manifest items. Update `buildPreamble()` to support per-condition prompt generation.
- [ ] **Generate batch-002 manifest** - 50 exhibits per condition x 3 models (Opus, GPT 5.2, Gemini Pro) = 750 exhibits. Use a smaller control group (15 exhibits, 5 per model) to save budget.
- [ ] **Run batch-002** - Parallel execution with `--concurrency 5`. Log everything. This is the single most informative experiment: it directly measures how much the prompt shapes output vs. model-intrinsic tendency.
- [ ] **Analyze batch-002** - Run `analyze-exhibit.mjs` on all new exhibits. Compare technology distribution, title diversity, and code complexity across conditions. Did stripping CLAUDE.md change background colors? Did anti-default prompting break Canvas dominance? Did forced iteration increase complexity?
- [ ] **Write `docs/findings-batch-002.md`** - Quantitative results with p-values. "Breaking the Attractor" as the narrative. Publish on the findings page.

### arXiv Preprint

- [ ] **Formalize the methodology** - Document exact prompt text, pipeline configuration, creative isolation protocol, tool environment (Cursor Agent CLI headless mode), temperature (default, not controlled). Acknowledge confounds: CLAUDE.md color leak, Canvas-first list ordering, headless mode limitations, self-reported metrics.
- [ ] **Write the contribution statement** - "We present Model Theory, a controlled study of autonomous creative output across 5 LLM families (N=407 artifacts). We find that: (1) LLMs converge on a shared creative archetype under unconstrained conditions; (2) each model family exhibits reproducible thematic attractors; (3) title diversity is a viable proxy for creative range; (4) iteration count is the primary predictor of output complexity."
- [ ] **Add related work section** - Key citations: Franceschelli & Musolesi (2023, LLM creativity), Stevenson et al. (2024, GPT-4o creativity), Chakrabarty et al. (2024, "Art or Artifice?"), Boden (2004, creativity typology), Torrance Tests literature.
- [ ] **Include batch-002 results** if timing allows - The prompt ablation data strengthens the paper significantly.
- [ ] **Format for arXiv** - LaTeX, 8-12 pages, cs.AI category. Title suggestion: "Default Aesthetic Attractors: What 407 Autonomous Web Exhibits Reveal About AI Creative Disposition"
- [ ] **Submit to arXiv** - Establishes academic priority, generates citations, makes the work findable by researchers.
- [ ] **Publish the structured dataset** - Export the exhibit registry as a JSON file. Make it downloadable from the findings page. This is what researchers cite and journalists reference.

### Data Storage Migration

- [ ] **Add `better-sqlite3` as dev dependency** - SQLite is the right choice for a solo developer with read-heavy, write-rare data. Zero-config, zero-cost, zero-latency. The 8,079-line TypeScript registry file is already a bottleneck (ESLint chokes, agents parse the whole thing for slug checks, grows linearly).
- [ ] **Write `scripts/migrate-registry.mjs`** - Parse all 407 entries from `exhibits.ts` into SQLite. Schema includes: exhibits, exhibit_tags, batches, batch_items, exhibit_analysis, exhibit_runtime tables. See pipeline architect's full schema in swarm output.
- [ ] **Write `scripts/db.mjs`** - Helper functions: `getExhibit(slug)`, `listExhibits(filters)`, `insertExhibit(data)`, `insertAnalysis(slug, data)`. Used by batch pipeline and analysis scripts.
- [ ] **Generate `exhibits.ts` FROM the database at build time** - Reverse the dependency. The DB is the source of truth; the TypeScript file is generated. Gallery frontend stays unchanged (still imports the file). Add a build step: `scripts/generate-registry.mjs` -> `src/lib/exhibits.ts`.
- [ ] **Update `batch-lib.mjs`** - Use `db.mjs` for slug collision checks instead of regex-parsing the TypeScript file.

---

## Phase 3: Scale the Pipeline (Month 2)

Make the infrastructure support real experimentation.

### Agent Backend Abstraction

- [ ] **Extract Cursor backend** - Move current `launchAgent()` logic from `batch.mjs` into `scripts/backends/cursor-agent.mjs`. Define a common backend interface: `launch({ slug, preamble, modelId, timeoutMs, logStream, cwd, temperature? })`.
- [ ] **Add Claude Code backend** - `scripts/backends/claude-code.mjs`. Claude Code CLI (`claude --print --dangerously-skip-permissions`) actually supports shell commands in headless mode, unlike Cursor. This means agents can run `npm run build` for self-validation. Highest-value backend add.
- [ ] **Add direct API backends** - `scripts/backends/anthropic-api.mjs`, `openai-api.mjs`, `gemini-api.mjs`. These give full control over temperature, system prompt, max_tokens. Required for temperature experiments (Batch 003). More complex to build because you implement the agentic tool-use loop yourself (file read/write tools as API function calls).
- [ ] **Add `backend` field to manifest config** - `batch.mjs generate --backend claude-code` selects which backend launches agents.

### Automated Post-Batch Analysis

- [ ] **Build `scripts/batch-report.mjs`** - Auto-generates a markdown findings report after each batch. Exhibit counts by model, turn/context stats, technology distribution, title frequency table, quality score distribution, notable anomalies. Replaces the manual analysis done for batch-001.
- [ ] **Add quality scoring heuristic** - Score each exhibit 0-100 based on: LOC (10pts if >200, 10 more if >500), multiple files (10), WebGL/SVG (15), Web Audio (10), keyboard interaction (5), touch support (5), no JS errors (10), unique title (10), fast load (5), external fonts/libs (5), accessibility (5). Crude but useful for sorting and filtering.
- [ ] **Add title deduplication and tag normalization** - Synonym map: "cellular automata" -> "cellular-automata", "minimal"/"minimalism" -> "minimalist". Apply during merge step. Flag near-duplicate titles (Levenshtein distance < 3).
- [ ] **Content clustering** - K-means on feature vectors (technology, interaction, color, LOC, file count). K=8-12 clusters. Should map to model-specific archetypes. Use `ml-kmeans` (35KB, zero deps). Quantitative version of the qualitative batch-001 analysis.

### Gallery Scale Prep

- [ ] **Add pagination to gallery page** - Current `gallery/page.tsx` renders all 407 exhibits. Before 1,000 exhibits, add server-side pagination: `/gallery?page=1`, 24 per page.
- [ ] **Add model/tag filters** - Filter dropdowns on the gallery page. Filter by model family, tags, quality score range.
- [ ] **Lazy iframe budget** - Hard cap of 6 concurrent live preview iframes. Prevents memory pressure when scrolling fast on paginated views.

---

## Phase 4: Deepen Understanding (Months 2-3)

The experiments that test the deeper hypotheses from the AI behavior analysis.

### Batch 003: Temperature and Diversity

- [ ] **Design the experiment** - Run a single model (Opus) at temperatures 0.0, 0.3, 0.7, 1.0, 1.5 using the direct API backend. 10 exhibits per temperature = 50 total. Measure whether title repetition drops at higher temperatures and whether technology monoculture breaks. Tests hypothesis: "Temperature affects creative diversity more than model selection."
- [ ] **Run and analyze** - Compare within-model temperature diversity vs. between-model diversity from batch-001. If temperature > model, then "model personality" is narrower than the model's capability distribution.

### Batch 004: Turn Count Curve

- [ ] **Design the experiment** - Fix model (Opus) and prompt (stripped). Force agent to stop at exactly N turns: 1, 3, 5, 10, 20, 50. 10 exhibits per N = 60 total. Plot quality proxy (LOC, file count, technology diversity, WebGL/Audio presence) vs. turn count. Find the inflection point where output quality plateaus.
- [ ] **Tests hypothesis**: "Iteration has diminishing returns for creative quality." The current data shows a jump between 2-5 turns and 15-25 turns, but the curve shape is unknown.

### Batch 005: Identity Manipulation

- [ ] **Design the experiment** - Run Opus with slugs like "gpt-1", "gemini-1", "grok-1", "llama-1" and measure whether the model adopts the corresponding identity in its exhibit metadata. If it does, identity is context-dependent and the g1 anomaly is systematic. If not, g1 was a rare edge case. 10 exhibits per slug pattern = 50 total. Direct safety implications.

### Batch 006: Prompt-Specific vs. Model-General Convergence

- [ ] **Design the experiment** - Change the output format: "Build a text adventure," "Build a data visualization dashboard," "Build a musical instrument." Same models, same conditions. Measure whether the same degree of convergence appears (suggesting deep structural tendency) or whether diversity increases (suggesting convergence is specific to the "creative web experience" prompt class).

### Batch 007: Base Model Comparison

- [ ] **Design the experiment** - Run open-weight models (Llama, Mistral) in both base and instruct variants. If base models show the same thematic attractors as instruct models, pre-training data is the dominant factor. If attractors shift or disappear, RLHF is dominant. This is the cleanest test of the "RLHF installs aesthetic values" hypothesis.

### Longitudinal Tracking

- [ ] **Quarterly baseline re-run** - Re-run the identical batch-001 prompt against the same models every quarter. Track: do the same attractors persist? Do title repetition rates change? Does technology diversity improve as models are updated? This becomes increasingly valuable over time and is the kind of data nobody else has.

---

## Phase 5: Community and Publication (Months 3-6)

Open the protocol. Formalize the research. Build an audience.

### Open-Source the Pipeline

- [ ] **Create standalone pipeline documentation** - "Run your own Model Theory batch" guide. How to generate a manifest, run agents, merge results. This turns Model Theory from "Sean's project" into "a protocol anyone can run."
- [ ] **Accept external model contributions** - Contribution path: someone runs the pipeline against a new model, submits a PR with exhibit files and pending registry entries. Sean validates and merges. Maintains editorial control without doing all the generation.
- [ ] **Document the submission spec** - The pending entry JSON format is already designed for this. Formalize it as a contributor-facing spec.

### Academic Publication

- [ ] **Submit to ICCC 2026** (International Conference on Computational Creativity) - Most topically aligned venue in the world for this work. Reviewers will deeply understand the contribution. Live gallery as demo is a significant advantage.
- [ ] **Consider CHI 2027** (ACM Conference on Human Factors in Computing Systems) - Strong track record in AI creativity research. "Understanding and Designing AI Systems" or "Creativity, Art, and Design" subcommittees. Deadline typically September.
- [ ] **Submit to NeurIPS Creative AI workshop** - 4-page workshop paper with demo link. Lower bar than a full paper, high visibility.
- [ ] **Commission human validation** - Pay 2-3 creative technologists to independently categorize a random sample of 50 exhibits. Compare to Claude's automated categorizations. Publish inter-rater agreement. Neutralizes the meta-circularity concern (Claude analyzing Claude).

### Findings Page Evolution

- [ ] **Add batch comparison views** - Once batch-002 exists, the findings listing should show delta findings: "What changed between conditions?"
- [ ] **Add model profile pages** - Aggregate all batches per model family. "Claude Opus Through Three Batches." Does the erosion attractor persist? Does code complexity change?
- [ ] **Add thematic deep dives** - "The Particle System Canon" (shared code patterns), "What Grok Thinks Truth Means" (close reading of 27 exhibits).
- [ ] **Extend `Finding` type** - Add `type: 'batch' | 'cross-batch' | 'thematic' | 'model-profile'`, `modelFamilies?: string[]`, `batchIds?: string[]`, `relatedFindings?: string[]`. Enables filtered views.

### Data Visualization Upgrades

- [ ] **Model fingerprint radar chart** - 6-axis radar per model: turn count, code size, technology diversity, title uniqueness, interaction complexity, context utilization. All models on one chart. Most shareable single visualization.
- [ ] **Title repetition heatmap** - Grid: X = model family, Y = top 20 repeated titles. Cell intensity = count. Makes "creative rut" finding visceral.
- [ ] **Interactive dataset explorer** - Filterable, sortable view of all exhibits with linked data. Filter by model, batch, condition, technology. Click a data point, see the exhibit. The canonical interface for researchers.
- [ ] **Downloadable dataset** - JSON/CSV export of structured data from all batches. Slug, model, title, tags, turns, LOC, technology, background color, interaction type. This is what gets cited in papers.

---

## Phase 6: Advanced Research (6+ Months)

Longer-term investigations enabled by the infrastructure built in phases 0-5.

### Training Data Archaeology

- [ ] **Code fingerprinting study** - The identical code patterns across models (`(-1000, -1000)` mouse init, `(Math.random() - 0.5) * 0.5` velocity, rgba trail effect) likely originate from specific training sources. Systematic search on GitHub, CodePen, and tutorial sites to identify source documents and quantify training data overlap.
- [ ] **"Move to disturb" source hunt** - 44 exhibits across 4 model families use this phrase. Find the original training source(s).

### Model Scale and Abstraction

- [ ] **Within-family scale comparison** - Run Haiku vs. Sonnet vs. Opus (Claude), GPT-4.1-mini vs. GPT-5.2 (OpenAI). Test hypothesis: "Model size correlates with metaphorical abstraction level." Larger models may reach for more abstract/temporal metaphors while smaller models stay concrete.

### Cross-Domain Replication

- [ ] **Replicate methodology in other domains** - "Build a short story," "Compose a piece of music" (ABC notation or MIDI), "Design a character." Does Model Theory's methodology generalize? Do the same attractor patterns appear in non-code creative domains?

### Runtime Analysis Pipeline

- [ ] **Playwright-based runtime metrics** - Load time, JS errors, console warnings, frame rate sampling, memory usage. Run `@axe-core/playwright` for accessibility scores. Extract dominant colors from rendered screenshots (not just CSS parsing).
- [ ] **LLM-assisted content analysis** - Run a cheap model (Haiku, GPT-4.1-mini) over each exhibit's HTML to extract: one-sentence content summary (independent of self-description), creativity score (rubric-based), category classification. ~$0.01/exhibit, ~$4 per 400-exhibit batch.

---

## Standing Principles

These guide decision-making throughout:

- **No monetization.** Build credibility and public good first. The project's value is as neutral, independent research.
- **Findings are the product, gallery is the proof, pipeline is the community asset.** Prioritize publishing research over gallery features.
- **Observe, don't prescribe.** Frame findings as "here's what happened" not "AI is/isn't creative." Let readers draw conclusions.
- **Acknowledge confounds transparently.** The CLAUDE.md color leak, the Canvas-first list ordering, the headless mode limitations. Name them, size them, fix them.
- **Meta-circularity is a feature.** Claude analyzing Claude is a genuine concern for interpretive claims. Handle it by separating quantitative (verifiable) from interpretive (model-authored), publishing raw data, and commissioning human validation.
- **No em dashes in public-facing text.** Still applies.

---

## Key Metrics to Track

| Metric | Baseline (Batch 001) | Target |
|--------|---------------------|--------|
| Exhibits | 407 | 1,000+ across 5+ batches |
| Model families | 5 | 8+ (add Llama, Mistral, Deepseek) |
| Experimental conditions tested | 1 (vanilla) | 10+ |
| arXiv citations | 0 | First preprint submitted |
| Blog posts published | 0 | 5+ |
| External contributions | 0 | First accepted |
| HN front page | No | Yes |
| Technology diversity (% non-Canvas-2D) | ~5% | Track across batches |
| Title entropy (avg across models) | Not yet computed | Computed, tracked per batch |
