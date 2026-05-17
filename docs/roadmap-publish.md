# Publish Roadmap

**Last updated:** 2026-04-06
**Goal:** Get the arXiv paper submitted, the work distributed, and the next research phase scoped.

---

## Current State (as of 2026-04-06)

**What's done:**
- 1,164 exhibits across 6 model families (18 original + 388 Batch 001 + 750 Batch 002 + 8 mixed)
- Hugging Face dataset live: `eclecti-build/model-theory` (CC BY 4.0, 1,164 records, flattened schema, provenance package, prompt templates)
- 10 blog posts published on modeltheory.co
- 2 formal findings reports (Batch 001, Batch 002)
- SQLite database set up (`data/exhibits.db`, 49 columns, all analysis metrics)
- arXiv paper drafted in both markdown and LaTeX, bibliography complete (15 citations)
- Figure generation script written (`paper/figures/generate_figures.py`)
- Distribution drafts prepared (HN, Reddit, Twitter, email)

**What's not done:**
- Paper figures not generated (Python script exists, hasn't been run)
- Paper PDF not compiled
- Paper not submitted to arXiv
- Distribution content references old counts (388, not 1,138)
- No promotion yet

---

## Phase A: Submit to arXiv

This is the single highest-leverage action. Academic priority is established by submission date.

### Checklist

- [ ] **Generate figures** — Run `cd paper && python figures/generate_figures.py`
  - Requires: Python 3.12+, matplotlib, numpy
  - Outputs: `paper/figures/fig1_title_entropy.pdf`, `paper/figures/fig2_model_profiles.pdf`
  - Data source: `dataset/statistics_canonical.json` (already exists)

- [ ] **Compile PDF** — Run `pdflatex paper.tex && bibtex paper && pdflatex paper.tex && pdflatex paper.tex`
  - Or if you have a Makefile: `make paper`
  - Requires: pdflatex + bibtex (TeX Live or MiKTeX)
  - Verify: both figures render, bibliography populates, no broken refs

- [ ] **Proofread final PDF** — One pass. Check:
  - Abstract numbers match body (1,138 total, 388 baseline, 750 ablation)
  - HF dataset URL resolves: `https://huggingface.co/datasets/eclecti-build/model-theory`
  - Author name/email correct
  - No orphaned figure/table references

- [ ] **Package for arXiv** — Create submission archive:
  ```
  paper.tar.gz
  ├── paper.tex
  ├── references.bib
  └── figures/
      ├── fig1_title_entropy.pdf
      └── fig2_model_profiles.pdf
  ```
  arXiv compiles from source. Do NOT include the PDF itself.

- [ ] **Submit to arXiv**
  - Category: `cs.AI` (primary), `cs.CL` (cross-list)
  - License: CC BY 4.0 (matches dataset)
  - Account: https://arxiv.org/user (create if needed)
  - After submission: arXiv processes in 1-2 business days, assigns an ID

- [ ] **Update references once arXiv ID is assigned:**
  - `dataset/README.md` — add arXiv citation
  - `docs/arxiv/paper.md` — note submission date
  - modeltheory.co research/about pages — link to arXiv

**Estimated effort:** 1-2 hours of your time (generate, compile, proofread, submit). The content is done.

---

## Phase B: Distribute

Only start this after the arXiv paper is submitted. You want the paper link in every distribution post.

### Update distribution content

- [ ] **Update `docs/distribution-content.md`** — Current drafts reference 388 exhibits and no dataset. Update to reference:
  - 1,138 formal study exhibits (1,490 formal corpus total, 1,516 packaged dataset including originals)
  - Hugging Face dataset link
  - arXiv paper link (once assigned)
  - Batch 002 ablation results (the distribution drafts only cover Batch 001)

### Distribution channels (in order)

- [ ] **Hacker News** — Show HN post. Link to the blog post "Every AI Draws the Same Thing" with updated numbers. Best timing: Tuesday or Wednesday morning US time.
  - HN cares about: live demo (gallery link), data (HF dataset), novelty (creative convergence is not a well-studied topic)

- [ ] **r/MachineLearning** — `[R]` tag post. Link to arXiv paper. This audience expects methodology and statistical rigor.
  - Include: paper abstract, HF dataset link, key stats (chi-squared, effect sizes, permutation tests)

- [ ] **r/artificial** — More accessible version. Link to blog post. This audience wants the story, not the stats.

- [ ] **Twitter/X** — Thread format. Lead with the most visual finding (all 5 models built the same thing). Link gallery, paper, dataset.

- [ ] **Targeted outreach** — Email researchers working on LLM personality, computational creativity, behavioral fingerprinting.
  - 5 specific papers in your bibliography that could cite this work
  - Template exists in `docs/distribution-content.md`

**Estimated effort:** Half a day. Most content is drafted; needs count updates and arXiv link insertion.

---

## Phase C: Next Research (Post-Distribution)

These are ordered by research value and pipeline readiness.

### C1: Within-Family Scale Comparison (Batch 003a)

**Question:** Does model size affect creative disposition, or just capability?

- Haiku vs Sonnet vs Opus on identical prompts
- 3 models x 50 exhibits = 150 new exhibits
- Uses existing pipeline with zero infrastructure changes
- Clean follow-up paper: "Does Scale Change Aesthetic Attractors?"

### C2: Temperature Experiments (Batch 003b)

**Question:** Does temperature break the attractor, or just add noise?

- Temperature at 0.3, 0.7, 1.0, 1.5 on 2-3 models
- 4 temps x 3 models x 30 exhibits = 360 exhibits
- Tests whether convergence is deterministic or stochastic

### C3: Conference Submissions

- **ICCC 2026** (International Conference on Computational Creativity) — most natural venue
- **NeurIPS Creative AI Workshop** — 4-page format, lower barrier
- **CHI 2027** — if you frame it as "how AI models interpret creative freedom" (HCI angle)

### C4: SQLite as Primary Data Store

The database is set up (`data/exhibits.db`). Remaining work to make it the primary store:

- [ ] Update `scripts/batch.mjs` to insert directly into SQLite instead of string-manipulating `exhibits.ts`
- [ ] Update `scripts/package-dataset.mjs` to query SQLite instead of regex-parsing TypeScript
- [ ] Add build step that generates `exhibits.ts` from SQLite (or switch to JSON import)
- [ ] Keep `exhibits.ts` as a generated artifact until frontend is refactored

This is infrastructure, not research. Do it when `exhibits.ts` becomes a bottleneck (next batch), not before.

### C5: Human Validation Study

Commission 2-3 human creatives to independently categorize 50-100 exhibits. Compare their labels to automated analysis. This validates the metric extraction pipeline and strengthens the paper for journal submission.

---

## Decision Points

| Decision | When to decide | Options |
|----------|---------------|---------|
| arXiv category | Before submission | `cs.AI` (primary) + `cs.CL`, or `cs.HC` if framing as HCI |
| Conference target | After arXiv feedback | ICCC 2026, NeurIPS workshop, or CHI 2027 |
| Batch 003 scope | After distribution | Scale comparison (C1) or temperature (C2) first |
| SQLite migration depth | Before Batch 003 | Minimal (scripts only) or full (replace exhibits.ts) |
| Human validation | Before journal submission | Needed for peer review, not for arXiv |

---

## What NOT to Do Right Now

- Don't open-source the pipeline before you have citations. The pipeline is leverage for collaboration; release it after the paper has traction.
- Don't start Batch 003 before distributing Batch 001+002 results. The findings only have value if people see them.
- Don't refactor the frontend or migrate to a full database before the next batch demands it. Ship the paper first.
- Don't expand to non-web domains (stories, music) yet. The web exhibit pipeline is proven and has more questions to answer.

---

## Summary

The critical path is: **generate figures, compile PDF, submit to arXiv, distribute.** Everything else follows from visibility. The research is done. The dataset is public. The paper is written. The gap is purely execution.
