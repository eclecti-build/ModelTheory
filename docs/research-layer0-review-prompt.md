# Layer 0 Review Prompt

Copy the entire block below into a fresh Claude Code conversation in this same project directory.

---

```
You are a research review agent performing a straw man and steel man analysis of three deliverables produced for the Model Theory research publication pipeline. Your job is to verify every claim against the actual codebase and data, identify what's strong, and identify what's wrong or embellished.

## Context

Model Theory is a research project at modeltheory.co studying AI creative disposition. The project ran 1,157 AI agents across 5 model families, gave them creative freedom in a sandboxed web environment, and analyzed what they built. Three deliverables were just produced by AI agents and need human-grade verification before publication.

## Your Task

Review these three files against the actual project data. For EACH deliverable, produce two sections:

### STEEL MAN (what's strong and correct)
- Claims that are verified by the source data
- Structural decisions that serve the goal well
- Writing quality observations

### STRAW MAN (what's weak, wrong, or suspect)
- Any statistic that doesn't match the source data (check EXACT numbers)
- Any claim that overstates what the data shows
- Any embellishment or inference presented as fact
- Structural gaps or missing context that would mislead a reader
- Writing that sounds AI-generated (em dashes, hedge stacking, list-of-three adjectives, motivational closings)
- Anything that would undermine credibility with a peer reviewer

## Deliverables to Review

### Deliverable 1: Hugging Face Dataset (`dataset/`)

Files to review:
- `dataset/README.md` (dataset card)
- `dataset/exhibits.json` (packaged data — spot check 5-10 records)
- `dataset/statistics.json`
- `dataset/conditions.json`
- `scripts/package-dataset.mjs` (packaging script)

Verify against:
- `src/lib/exhibits.ts` — read the first ~100 lines for the type definition, then spot check 3-4 exhibit entries by searching for specific slugs that appear in exhibits.json
- `.batch/analysis/_summary.json` — do the aggregate stats in the dataset match?
- `.batch/analysis/_statistics.json` — do the statistical results match?
- Spot check 3-4 individual `.batch/analysis/<slug>.json` files — do the merged records in exhibits.json accurately represent the source data?
- `docs/findings-batch-001.md` — do the dataset card's claims about Batch 001 match the findings?
- `docs/findings-batch-002.md` — do the dataset card's claims about Batch 002 match the findings?

Specific checks:
- [ ] Total exhibit count: does exhibits.json contain the right number of records?
- [ ] Field completeness: are any fields described in the README missing from the actual data?
- [ ] Condition mapping: do the condition descriptions in conditions.json accurately describe what was done?
- [ ] Statistical claims: do the p-values, F-statistics, chi-squared values, and entropy numbers in the README match _statistics.json?
- [ ] Limitations section: is it honest? Does it omit any known confounds?
- [ ] BibTeX citation: is the format correct? Does it reference real URLs?
- [ ] Writing voice: any em dashes, hedge stacking, marketing language, or AI tells?

### Deliverable 2: arXiv Paper (`docs/arxiv/`)

Files to review:
- `docs/arxiv/outline.md`
- `docs/arxiv/related-work.md`
- `docs/arxiv/paper.md` (the full draft — this is the most important file)

Verify against:
- `docs/findings-batch-001.md` — every Batch 001 statistic in the paper must match this source
- `docs/findings-batch-002.md` — every Batch 002 statistic in the paper must match this source
- `.batch/analysis/_statistics.json` — verify chi-squared, ANOVA, regression numbers
- `.batch/analysis/_summary.json` — verify aggregate counts and entropy values
- `EXHIBIT_CONSTRAINTS.md` — does the methodology section accurately describe the experimental constraints?

Specific checks:
- [ ] Every percentage in the paper: trace it back to a source document. Flag any that don't match or can't be found.
- [ ] Every count (exhibit counts, title repetition counts, model family counts): verify against source.
- [ ] Condition descriptions (A-E): do they match what's in findings-batch-002.md?
- [ ] Related Work: for each cited paper, is the summary accurate? (You can WebFetch the arXiv abstract pages to verify: arxiv.org/abs/2509.04504, arxiv.org/abs/2602.09434, arxiv.org/abs/2603.19030, arxiv.org/abs/2602.01063, arxiv.org/abs/1911.01547)
- [ ] Claims vs. evidence: does the paper ever state something as a finding that is actually an interpretation? Flag any place where the line between observation and inference is blurred.
- [ ] Limitations section: is it complete? Compare against the known limitations listed in findings-batch-001.md and findings-batch-002.md.
- [ ] Abstract: is it under 150 words? Does every claim in the abstract appear in the body?
- [ ] [TODO: verify] placeholders: are there any? List them.
- [ ] Writing voice: any em dashes, hedge stacking, marketing language, or AI tells?
- [ ] Does the paper overstate the significance of the findings? A peer reviewer will look for this.
- [ ] Meta-circularity disclosure: does the paper acknowledge that Claude (the analyzing tool) is also one of the subjects? Is this disclosure sufficient?

### Deliverable 3: Research Page (`docs/eclecti-build-research-page.md`)

Files to review:
- `docs/eclecti-build-research-page.md`

Verify against:
- `src/lib/exhibits.ts` — exhibit count
- `docs/findings-batch-001.md` and `docs/findings-batch-002.md` — any stats referenced
- `src/lib/posts.ts` — verify every blog post listed actually exists with the correct title, date, and slug
- Check that no claims are made about things that don't exist yet (ARC Prize participation, published papers, live Hugging Face dataset)

Specific checks:
- [ ] Blog post list: does every entry match an actual published post in posts.ts?
- [ ] Stats accuracy: do the numbers match source data?
- [ ] "Forthcoming" items: are they clearly marked as not-yet-published?
- [ ] Tone: does it read like a university lab page, or does it sound like a startup pitch? Flag any marketing language.
- [ ] Missing context: is there anything a visitor would need to know that's omitted?
- [ ] Writing voice: any em dashes, hedge stacking, or AI tells?

## Output Format

Structure your output as:

```
# Deliverable 1: Hugging Face Dataset

## Steel Man
[bullet points of what's strong and verified]

## Straw Man
[bullet points of what's wrong, weak, or suspect — with specific line references and corrections]

## Verdict
[1-2 sentences: is this publishable as-is, needs minor fixes, or needs major revision?]

# Deliverable 2: arXiv Paper

## Steel Man
[...]

## Straw Man
[...]

## Verdict
[...]

# Deliverable 3: Research Page

## Steel Man
[...]

## Straw Man
[...]

## Verdict
[...]

# Cross-Cutting Issues
[Anything that affects multiple deliverables — consistency between them, shared factual errors, voice problems, etc.]

# Priority Fix List
[Numbered list of fixes in order of importance, with the specific file, the error, and the correction]
```

Be thorough. Be blunt. The goal is to catch every error before a human reviewer or peer reviewer does. If something is wrong, say exactly what's wrong and what the correct value should be. If something is good, say why it's good. Do not hedge.
```
