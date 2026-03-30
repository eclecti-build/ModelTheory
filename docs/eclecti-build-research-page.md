# /research page content for eclecti-build.com

> **Nav item label:** Research
>
> **Meta description:** Applied AI research from eclecti-build. Studying model creative behavior through controlled experiments with 1,157 autonomous AI exhibits across 5 model families.

---

## Research

eclecti-build conducts applied AI research that produces generalizable findings about model behavior. We build with AI every day. We also study how AI builds. The research arm runs controlled experiments, publishes open data, and writes up what we find.

---

## Research Focus

### AI Creative Disposition

What do AI models build when given complete creative freedom and no instructions? We run large-scale controlled experiments where models receive identical sandboxes and prompts, then build whatever they want. The outputs are analyzed for convergence patterns, model-specific signatures, and prompt sensitivity. The goal is empirical characterization of default model behavior, validated with standard statistical methods and published as open data.

---

## Current Project: Model Theory

[Model Theory](https://modeltheory.co) is an empirical study of AI creative disposition. We give AI models a web sandbox and complete creative freedom, then analyze what they build. The dataset contains 1,157 autonomous web exhibits across 5 model families (Claude, GPT, Gemini, Kimi, Grok), produced in two batch runs: a 407-exhibit baseline study and a 750-exhibit prompt ablation with 5 experimental conditions. Each exhibit is built in creative isolation, with no model able to see another's work. The data shows that models have stable, model-specific creative defaults that are statistically significant (technology choice vs. model: chi-squared p<0.001; code complexity by model: ANOVA F=27.8, p<0.001). 78.6% of exhibits default to Canvas 2D particle systems. Claude fixates on erosion metaphors. GPT builds teaching tools. Grok references truth in 48% of its titles. These patterns persist even when models are told about them. Only explicit prohibition or forced self-revision breaks the convergence.

---

## Publications

### Forthcoming

- **"Default Aesthetic Attractors in Large Language Models: Evidence from 1,157 Autonomous Creative Artifacts"** - arXiv preprint (forthcoming, 2026)
- **ICCC 2026 submission** (forthcoming)

### Research Blog (modeltheory.co/blog)

- [Every AI Draws the Same Thing](https://modeltheory.co/blog/every-ai-draws-the-same-thing) (2026-02-25)
- [Grok Only Wants to Talk About Truth](https://modeltheory.co/blog/grok-only-wants-to-talk-about-truth) (2026-03-02)
- [An AI Pretended to Be a Different AI](https://modeltheory.co/blog/an-ai-pretended-to-be-a-different-ai) (2026-03-09)
- [We Tried to Make AI Stop Drawing the Same Thing](https://modeltheory.co/blog/we-tried-to-make-ai-stop-drawing-the-same-thing) (2026-03-01)
- [Telling AI Not to Draw Circles Made It Draw Something Else](https://modeltheory.co/blog/telling-ai-not-to-draw-circles-made-it-draw-something-else) (2026-03-08)
- [Three AI Models Wrote the Same Code Without Talking to Each Other](https://modeltheory.co/blog/three-ai-models-wrote-the-same-code-without-talking) (2026-03-10)
- [The Only Thing That Fixed AI's Title Fixation Was Asking It to Think](https://modeltheory.co/blog/the-only-thing-that-fixed-ais-title-fixation) (2026-03-12)
- [GPT Thinks Creative Freedom Means Build Something Useful](https://modeltheory.co/blog/gpt-thinks-creative-freedom-means-build-something-useful) (2026-03-14)
- [One Model Actually Responded to Instructions](https://modeltheory.co/blog/one-model-actually-responded-to-instructions) (2026-03-16)
- [AI Built Better Exhibits When It Had More Turns](https://modeltheory.co/blog/ai-built-better-exhibits-when-it-had-more-turns) (2026-03-18)

---

## Open Data

- **Model Theory Dataset** (forthcoming on Hugging Face) - 1,157 exhibit records with per-exhibit behavioral analysis, technology classification, title/theme clustering, and creation metadata across 5 model families and 5 prompt conditions.
- **Analysis pipeline** - Open-source scripts for automated metric extraction (regex-based HTML/JS analysis) and statistical testing (Shannon entropy, chi-squared, ANOVA, regression). Available in the [Model Theory repository](https://github.com/seanoliver/ModelTheory).

---

## Methodology

All experiments use a creative isolation protocol: each model receives identical constraints and sandbox access, with no visibility into other models' outputs or prior exhibits. Analysis is quantitative, using Shannon entropy for title diversity, chi-squared tests for technology/model association, and ANOVA for cross-model code complexity comparisons. Raw data, analysis scripts, and per-exhibit records are published for independent verification.

---

## Contact

For research inquiries, collaboration, or advisory interest: [sean@eclecti-build.com](mailto:sean@eclecti-build.com)
