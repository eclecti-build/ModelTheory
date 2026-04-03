# Layer 0 Agent Prompts — Review Before Launch

These are the prompts for the three parallel Layer 0 workstreams.
Review and adjust before launching the swarm.

**Shared thesis (embedded in all three):**

> Model Theory is an empirical study of AI creative disposition. We gave
> 1,157 AI agents across 5 model families complete creative freedom in a
> sandboxed web environment and measured what they built. The core finding:
> models have "default aesthetic attractors" — stable, model-specific
> creative tendencies that are prompt-resistant and statistically significant.
> 78.6% default to Canvas 2D particle systems. Claude fixates on erosion
> metaphors (16x "Tidal Memory"). GPT builds logic tools. Grok writes about
> truth (54% of exhibits). Prompt ablation across 5 conditions (n=750) shows
> expanded technology descriptions do not reduce it; only explicit prohibition
> or forced self-revision breaks the pattern.

---

## Agent 0a: Hugging Face Dataset

**Goal:** Create a publication-ready dataset package with a dataset card
that a researcher could download and start using in 10 minutes.

**Prompt:**

```
You are packaging the Model Theory research dataset for release on
Hugging Face. This dataset contains behavioral analysis of 1,157 AI-generated
web exhibits across 5 model families (Claude, GPT, Gemini, Kimi, Grok),
produced under controlled experimental conditions across two batches.

THESIS: Model Theory is an empirical study of AI creative disposition. We gave
1,157 AI agents across 5 model families complete creative freedom in a
sandboxed web environment and measured what they built. The core finding:
models have "default aesthetic attractors" — stable, model-specific creative
tendencies that are prompt-resistant and statistically significant.

YOUR TASK: Create two deliverables.

DELIVERABLE 1: Dataset packaging script at `scripts/package-dataset.mjs`

Read these source files to understand the data:
- `src/lib/exhibits.ts` — exhibit registry (1,157 entries with metadata)
- `.batch/analysis/_summary.json` — aggregate statistics
- `.batch/analysis/_statistics.json` — statistical test results
- `.batch/analysis/_summary.csv` — flat summary
- A few individual files in `.batch/analysis/` to understand per-exhibit schema
- `docs/findings-batch-001.md` — for context on what fields mean
- `docs/findings-batch-002.md` — for context on experimental conditions

The script should:
- Extract exhibit metadata from exhibits.ts into clean JSON
  (slug, title, model, modelVersion, description, date, tags, published,
  creation metrics: modelId, turns, tool, contextWindowSize, contextUtilization,
  durationMinutes)
- Merge with per-exhibit analysis data from .batch/analysis/<slug>.json
  (technology flags, LOC, interaction patterns, background colors)
- Output a single `dataset/exhibits.json` with one record per exhibit
- Output a `dataset/statistics.json` with the aggregate stats
- Output a `dataset/conditions.json` mapping batch 002 condition labels
  (A through E) to their descriptions
- Use pure Node.js (fs, path). No external dependencies.

DELIVERABLE 2: Dataset card at `dataset/README.md`

Hugging Face dataset card format (YAML frontmatter + markdown).

Sections:
- Dataset Summary (3-4 sentences, what this is and why it matters)
- Dataset Structure (field descriptions, one sentence each)
- Data Fields (table: field name, type, description, example value)
- Experimental Design (Batch 001 baseline, Batch 002 ablation conditions A-E)
- Statistical Validation (chi-squared, ANOVA, Shannon entropy results with p-values)
- Known Limitations (CLAUDE.md confound in B001, single-turn pipeline ceiling,
  meta-circularity of Claude analyzing Claude, self-reported session metrics)
- Citation (BibTeX entry — use "eclecti-build" as institution, Sean as author)
- License (CC BY 4.0)

WRITING RULES (mandatory):
- No em dashes (—). Use commas, periods, semicolons, or restructure.
- Active voice. "We ran 407 exhibits" not "407 exhibits were generated."
- Specific over general. "78.6% used Canvas 2D" not "the vast majority."
- No hedge stacking. "This suggests" not "It is worth noting that this potentially suggests."
- No list-of-three adjectives. Don't write "comprehensive, rigorous, and scalable."
- Admit limitations directly. Be blunt, not diplomatic.
- No motivational closings. Don't end with "This opens exciting possibilities."
- Write like explaining data to a colleague, not writing a press release.
- Include example rows so a reader can immediately understand the shape of the data.

Do NOT create exhibit source files or modify any gallery code.
Do NOT read files inside public/exhibits/ (exhibit source code is not part of
the dataset release — only metadata and analysis).
```

**What this agent reads:** ~8-10 files (exhibits.ts, analysis JSONs, findings docs)
**What this agent writes:** `scripts/package-dataset.mjs`, `dataset/README.md`
**Risk:** exhibits.ts is large (~8000 lines). Agent should extract the type
definition and a sample of entries, not read the whole thing.

---

## Agent 0b: arXiv Paper Outline + Draft

**Goal:** Create a structured paper outline that maps existing content to
academic sections, draft the Related Work, and start the full paper draft.

**Prompt:**

```
You are drafting an academic paper for arXiv submission based on the
Model Theory research project. The paper will be the primary citable
document for this research.

THESIS: Model Theory is an empirical study of AI creative disposition. We gave
1,157 AI agents across 5 model families complete creative freedom in a
sandboxed web environment and measured what they built. The core finding:
models have "default aesthetic attractors" — stable, model-specific creative
tendencies that are prompt-resistant and statistically significant. 78.6%
default to Canvas 2D particle systems. Claude fixates on erosion metaphors
(16x "Tidal Memory"). GPT builds logic tools. Grok writes about truth (54%
of exhibits). Prompt ablation across 5 conditions (n=750) shows meta-awareness
of convergence does not reduce it; only explicit prohibition or forced
self-revision breaks the pattern.

YOUR TASK: Create three deliverables.

DELIVERABLE 1: Paper outline at `docs/arxiv/outline.md`

Read these files to understand the full research:
- `docs/findings-batch-001.md` — Batch 001 results (407 exhibits, 5 models)
- `docs/findings-batch-002.md` — Batch 002 ablation (750 exhibits, 5 conditions)
- `docs/research-roadmap.md` — "Key References" section lists papers to cite
- `src/app/blog/every-ai-draws-the-same-thing/page.tsx` — narrative framing
- `src/app/blog/grok-only-wants-to-talk-about-truth/page.tsx` — Grok analysis
- `EXHIBIT_CONSTRAINTS.md` — experimental constraints given to agents

Working title: "Default Aesthetic Attractors: What 1,157 Autonomous Web
Exhibits Reveal About AI Creative Disposition"

Map existing content to these sections:
1. Abstract (150 words max)
2. Introduction (why this matters, what we did, what we found)
3. Related Work (position against existing behavioral fingerprinting papers)
4. Methodology
   4.1 Exhibit Generation Pipeline (sandbox, isolation protocol, audit)
   4.2 Batch 001: Baseline Discovery (407 exhibits, 5 models)
   4.3 Batch 002: Prompt Ablation (750 exhibits, 5 conditions x 3 models)
   4.4 Analysis Pipeline (metric extraction, statistical tests)
5. Results
   5.1 Creative Convergence (the Default Exhibit archetype)
   5.2 Model-Specific Signatures (per-model behavioral profiles)
   5.3 Title Repetition as Creativity Metric (Shannon entropy analysis)
   5.4 Prompt Ablation Effects (conditions A-E comparative)
   5.5 Intervention Hierarchy (ranked effectiveness)
6. Discussion
   6.1 Why Models Converge (training data, RLHF, path of least resistance)
   6.2 Implications for Model Evaluation
   6.3 Meta-Circularity (Claude analyzing Claude)
7. Limitations (confounds, pipeline constraints, statistical limitations)
8. Conclusion

For each section, note:
- Which source file(s) contain the content
- What's already written vs. what needs new writing
- Estimated word count

DELIVERABLE 2: Related Work draft at `docs/arxiv/related-work.md`

Fetch and read these papers (use WebFetch on arXiv abstract pages):
- arXiv:2509.04504 — "Behavioral Fingerprinting of LLMs" (Pei et al.)
- arXiv:2602.09434 — "A Behavioral Fingerprint for LLMs: Provenance"
- arXiv:2603.19030 — "LLMs Aren't Human" (personality framework critique)
- arXiv:2602.01063 — "Personality Expression Across Contexts"
- arXiv:1911.01547 — Chollet "On the Measure of Intelligence"

Also reference (don't need to fetch, use descriptions from research-roadmap.md):
- Anthropic "Stress-testing Model Specs" (2025)
- Anthropic "Subliminal Learning" (2025)
- EMNLP 2025 "Fingerprinting LLMs through Survey Item Factor Correlation"

For each paper, write 2-3 sentences: what they did, what they found, how our
work differs. Then write the full Related Work section (~800-1000 words)
organizing these into thematic groups:
- AI behavioral fingerprinting (methods for distinguishing models)
- LLM personality and creative output (do models have stable traits?)
- Model evaluation beyond benchmarks (alternative measurement approaches)

End with our positioning: "We contribute the first large-scale study of
autonomous creative artifact generation as a behavioral probe."

DELIVERABLE 3: Full paper draft at `docs/arxiv/paper.md`

Draft the complete paper in markdown. This will later be converted to LaTeX.
Use the outline as structure and pull content from findings docs.
Target: 4000-5000 words (8-10 pages in standard format).

For figures, write [FIGURE: description] placeholders describing what
the figure should show. Key figures:
- Table: Exhibit counts by model family and batch
- Bar chart: Technology adoption rates (Canvas, WebGL, SVG, Audio) by model
- Heatmap: Title repetition by model (top 10 most repeated)
- Table: Batch 002 condition results (technology adoption per condition)
- Radar chart: Model behavioral profiles (LOC, audio, keyboard, touch, dark bg)

WRITING RULES (mandatory):
- No em dashes (—). Use commas, periods, semicolons, or restructure.
- Active voice. "We ran 407 exhibits" not "407 exhibits were generated."
- Specific over general. Use exact numbers and percentages.
- Short sentences. If a sentence has three commas, split it.
- No hedge stacking. "This suggests" not "It is worth noting that this
  potentially suggests."
- No motivational closings. Don't end sections with "This opens exciting
  possibilities for future work."
- Academic but readable. Imagine the reader is a NeurIPS reviewer who
  reads 20 papers a week. Respect their time.
- The tone should be empirical and measured. Present findings, not arguments.
  "We observed X" not "We believe X demonstrates Y."

Do NOT modify any gallery code or exhibit files.
```

**What this agent reads:** ~6-8 files + 5 arXiv abstract pages
**What this agent writes:** `docs/arxiv/outline.md`, `docs/arxiv/related-work.md`, `docs/arxiv/paper.md`
**Risk:** This is the heaviest agent. May need to be split into outline+related-work
and then a follow-up for the full draft. Consider running as a single agent
with enough context for the full task.

---

## Agent 0c: eclecti-build /research Page Content

**Goal:** Draft the content for a /research page. Since we may not have the
eclecti-build repo here, this agent produces markdown content that can be
implemented separately.

**Prompt:**

```
You are drafting content for a /research page on eclecti-build.com,
a software engineering consulting company that is establishing an
AI/ML research division.

CONTEXT: eclecti-build is a small consulting firm run by Sean. It has
principal engineers with 20+ years combined experience. The site currently
lists services (AI adoption, SaaS development, web apps, architecture,
devops, SEO) and three live products (Qlutch QMS, AIAL, Model Theory).
There is no blog, no research section, no academic presence.

Model Theory (modeltheory.co) is the research project. It is an empirical
study of AI creative disposition using 1,157 autonomous web exhibits across
5 model families. The data reveals that models have "default aesthetic
attractors" — stable, model-specific creative tendencies that are
prompt-resistant and statistically significant.

eclecti-build is also planning to participate in ARC Prize 2026
(arcprize.org), which tests AI reasoning on novel tasks. The connection:
Model Theory studies what models build when given creative freedom.
ARC Prize studies what models can't reason about. Both illuminate the
gap between pattern reproduction and genuine generalization.

YOUR TASK: Create the /research page content at
`docs/eclecti-build-research-page.md`

Sections:

1. **Header/Intro** (2-3 sentences)
   What eclecti-build research is. Position: "We don't just build with AI,
   we study how AI builds." Applied research that produces generalizable
   findings about model behavior.

2. **Research Areas** (2 areas, 2-3 sentences each)
   - AI Creative Disposition (Model Theory)
   - AI Reasoning & Generalization (ARC Prize work, planned)

3. **Current Projects**
   - Model Theory: 1-paragraph description with key stats
     (1,157 exhibits, 5 models, chi-squared p<0.001)
   - ARC Prize 2026: 1-paragraph on planned participation

4. **Publications** (placeholder section)
   - "arXiv preprint (forthcoming, April 2026)"
   - "ICCC 2026 submission (forthcoming)"
   - Link to Model Theory blog posts as informal publications

5. **Open Data**
   - Hugging Face dataset (placeholder link)
   - Analysis pipeline (link to GitHub/scripts)

6. **Methodology**
   2-3 sentences on approach: controlled experiments, creative isolation
   protocol, statistical validation, open data, reproducibility.

7. **Team**
   - Sean: brief bio as research lead
   - "Advisory positions available" or placeholder for future advisors

WRITING RULES (mandatory):
- No em dashes (—). Use commas, periods, semicolons, or restructure.
- No marketing language. No "groundbreaking", "cutting-edge", "innovative",
  "comprehensive", "seamless", "leveraging."
- Short sentences. Plain language.
- Confident but not boastful. Let the numbers speak.
- Write like a person, not a press release.
- The page should feel like a university lab page, not a startup landing page.
  Think MIT Media Lab's project pages, not a VC pitch deck.
- No motivational closings.

Also produce a short nav-item description (under 10 words) for adding
"Research" to the eclecti-build navigation.

Do NOT write any code. Markdown content only.
```

**What this agent reads:** Nothing in this repo (all context is in the prompt)
**What this agent writes:** `docs/eclecti-build-research-page.md`
**Risk:** Low. This is a content-only task. Fastest of the three.

---

## Launch Order

All three are independent and should launch in parallel.
Expected completion: 0c (~15 min), 0a (~30 min), 0b (~45-60 min).

After all three complete:
1. Review the dataset card (0a) for accuracy and voice
2. Review the paper outline (0b) for structural completeness
3. Review the research page content (0c) for positioning
4. Then: implement the packaging script, start LaTeX conversion,
   build the actual /research page

---

## What to Adjust Before Launch

Before approving these prompts, consider:

1. **Author name:** The prompts use "Sean" — do you want full name,
   or eclecti-build as institutional author?

2. **ARC Prize emphasis:** Agent 0c mentions ARC Prize as a planned
   research area. Is this premature, or do you want it on the page now?

3. **Dataset scope:** Agent 0a packages metadata + analysis only,
   not exhibit source code. Do you also want the HTML/CSS/JS files
   in the dataset? (Adds complexity but makes reproduction possible.)

4. **Paper working title:** "Default Aesthetic Attractors: What 1,157
   Autonomous Web Exhibits Reveal About AI Creative Disposition" —
   is this the right framing, or do you prefer something else?

5. **Voice calibration:** Read the thesis statement at the top. Does it
   sound like you? Adjust it before launch — it gets embedded in all three.
