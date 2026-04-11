# Peer Review Request: "Default Aesthetic Attractors"

## What this is

An arXiv preprint on AI creative behavior. We deployed 1,138 AI agents (Claude, GPT, Gemini, Kimi, Grok) in a sandboxed web environment, gave them complete creative freedom, and measured what they built. The core finding: models converge on a narrow set of default outputs (Canvas 2D particles on dark backgrounds), and each model has distinct thematic signatures that persist across prompt variations.

Target venue: arXiv cs.AI (primary), cs.CL (cross-list). This is independent research, not affiliated with any AI lab.

## Key files to review

**The paper (primary focus):**
- `paper/paper.tex` — Full LaTeX source (~8,500 words, 15 pages)
- `paper/paper.pdf` — Compiled PDF (start here for a read-through)
- `paper/references.bib` — 15 citations
- `paper/figures/fig1_title_entropy.pdf` — Bar chart: title entropy by model
- `paper/figures/fig2_model_profiles.pdf` — Radar chart: behavioral profiles

**Supporting methodology:**
- `docs/arxiv/reproducibility-audit.md` — Every correction made to the stats pipeline, with impact analysis
- `docs/arxiv/batch003-plan.md` — Confirmatory replication design (not yet executed)
- `paper/figures/generate_figures.py` — Figure generation script (reads from canonical stats JSON)

**Dataset:**
- `dataset/README.md` — Dataset card (schema, license, methods summary)
- `dataset/exhibits.json` — 1,164 exhibit records with per-exhibit analysis metrics
- `dataset/statistics_canonical.json` — Aggregated statistics used in the paper
- Public mirror: https://huggingface.co/datasets/eclecti-build/model-theory

## What I want feedback on

1. **Claims vs. evidence** — Do the three operational criteria for "default aesthetic attractor" (convergence >30%, stability across 3/5 conditions, model-specificity at p<0.001) hold up? Are they well-supported by the data presented?

2. **Statistical rigor** — Are the methods (chi-squared, ANOVA, permutation tests, Bonferroni correction) appropriate for the data? Any tests missing or misapplied?

3. **Methods clarity** — Could someone replicate this from the paper alone? Flag anything under-specified.

4. **Meta-circularity** — Claude (Anthropic) is both a subject and the primary analysis tool. The paper discloses this. Is the disclosure sufficient, or does it need stronger mitigation?

5. **Related work** — Missing citations? Mis-characterized prior work?

6. **Writing quality** — Clarity, structure, tone. Is the abstract accurate? Does the title land? Any sections that drag or confuse?

7. **Weaknesses an arXiv reviewer would flag** — What are the most likely objections, and are they already addressed in the Limitations section?

## Context that may help

- Batch 001 (n=388): Baseline, uniform prompt, complete creative freedom
- Batch 002 (n=750): 5 prompt conditions x 3 models x 50 exhibits. Conditions: (A) control, (B) stripped/minimal, (C) explicit prohibition of defaults, (D) expanded tech awareness, (E) forced self-revision
- The gallery is live at modeltheory.co — every exhibit is viewable
- The author is not affiliated with any AI company. This is independent work.
