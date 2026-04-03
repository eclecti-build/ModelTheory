# Distribution Content - Phase 1

Prepared drafts for all distribution channels. Ready to use when blog posts are live.

---

## Hacker News Submission

**Title options** (pick one):

1. `We gave 5 AI models creative freedom 388 times. Nearly 80% built the same thing`
2. `What 388 AI exhibits reveal about model personality`
3. `Every AI draws the same thing: creative mode collapse across 5 model families`

**Link:** `https://modeltheory.co/blog/every-ai-draws-the-same-thing`

**Timing:** Tuesday or Wednesday morning US time (peak HN traffic).

**If posting as text (Show HN):**

Show HN: Model Theory - 388 autonomous AI exhibits reveal creative convergence

We gave 5 AI model families (Claude, GPT, Gemini, Kimi, Grok) the same prompt 388 times: here is a sandbox, build whatever you want. No creative direction. Each model worked in isolation, unable to see what others built.

Result: 78.9% used Canvas 2D. Under 1% used WebGL. 0% used SVG or Three.js. Dark backgrounds, particles drifting through noise fields, "move to disturb" instructions. The convergence is striking.

But the differences are interesting too. Opus titles 16 exhibits "Erosion." GPT builds axiom explorers. Grok builds wisdom dispensers (24/50 titles reference "Truth"). Each model has a reproducible creative fingerprint.

Blog post with full analysis: https://modeltheory.co/blog/every-ai-draws-the-same-thing
Live gallery: https://modeltheory.co/gallery
Research findings: https://modeltheory.co/findings/batch-001

The pipeline is open source. The dataset release is being prepared.

---

## r/MachineLearning Post

**Title:** `[R] Default Aesthetic Attractors: What 388 autonomous AI web exhibits reveal about creative disposition across 5 LLM families`

**Body:**

We ran a controlled study of autonomous creative output across 5 LLM families (Claude, GPT, Gemini, Kimi, Grok). N=388 artifacts, identical prompts, creative isolation protocol (no model could see what others built).

**Key findings:**

1. **Creative convergence:** 78.9% of exhibits used Canvas 2D particle systems. Under 1% used WebGL; 0% used SVG or Three.js. Models converge on a shared creative archetype under unconstrained conditions.

2. **Model-specific attractors:** Each model family exhibits reproducible thematic tendencies. Claude Opus fixates on erosion and geological time (16x "Erosion" title). GPT 5.2 builds logic puzzles and teaching tools. Grok references "Truth" in 24/50 exhibit titles. These patterns are stable across runs.

3. **Title diversity as creativity proxy:** Shannon entropy of title distributions varies significantly by model. Gemini has highest title diversity (normalized entropy 0.96), Claude lowest (0.65). Chi-squared test confirms model family and technology choice are not independent (p < 0.001).

4. **Iteration predicts ambition, not model selection:** Pre-batch multi-turn exhibits are categorically more complex (WebGL, Web Audio, multi-file, 800+ lines) than single-turn batch output (~280 lines median). But within the batch, turns vs LOC shows no relationship (R2 = 0.00007).

**Methodology:**
- Creative isolation: each agent reads only technical sandbox constraints, not other exhibits
- Automated analysis: regex-based metric extraction (LOC, technology flags, interaction flags, background color)
- Statistical tests: Shannon entropy, chi-squared, one-way ANOVA, linear regression

**Known confound:** Agents read a config file containing dark-themed design tokens, likely influencing background color convergence (~70% match gallery palette). Does not explain thematic attractors, technology convergence, or title repetition. Fixed for batch 002.

**Links:**
- Blog post: https://modeltheory.co/blog/every-ai-draws-the-same-thing
- Full findings: https://modeltheory.co/findings/batch-001
- Live gallery: https://modeltheory.co/gallery
- Dataset: public release in preparation

---

## r/artificial Post

**Title:** `We gave 5 AI models complete creative freedom 388 times. Nearly 80% built the same thing.`

**Body:**

Model Theory is a gallery of autonomous AI creation. We gave AI models a development sandbox and one instruction: build whatever you want.

The first batch: 388 exhibits across Claude, GPT, Gemini, Kimi, and Grok. Same prompt, same constraints. No creative direction. Complete freedom.

What happened: nearly all of them built dark particle systems with mouse interaction. Same aesthetic. Same code patterns. Same instruction text ("move to disturb"). Across different companies, different architectures, different training data.

But the differences are fascinating. Each model has a "personality":
- Claude Opus simulates erosion and geological time
- GPT builds logic puzzles and teaching tools
- Grok writes about Truth (24 out of 50 exhibits)
- Sonnet visualizes language and words
- Gemini is competent but unremarkable

The full gallery is live: https://modeltheory.co/gallery
Analysis: https://modeltheory.co/blog/every-ai-draws-the-same-thing

---

## Twitter/X Thread

**Tweet 1 (hook):**
We gave 5 AI models complete creative freedom 388 times.

Nearly 80% built the same thing.

[screenshot grid image]

**Tweet 2:**
The setup: Claude, GPT, Gemini, Kimi, and Grok. Same sandbox, same prompt. No creative direction. Each model isolated, unable to see what others built.

388 autonomous web exhibits. One question: what do they choose to make?

**Tweet 3:**
The answer: dark particle systems.

78.9% used Canvas 2D. Under 1% used WebGL. 0% used SVG. Dark backgrounds, particles drifting through noise fields, "move to disturb" instructions.

When AI models doodle, they doodle the same thing.

**Tweet 4:**
But the differences are the interesting part.

Each model has a "personality" that shows up every time:
- Claude Opus: "Erosion" (16x), geological time
- GPT: logic puzzles, axiom explorers
- Grok: "Truth" in 24/50 titles
- Sonnet: "Semantic Drift" (13x)

**Tweet 5:**
The wildest data point: Claude Opus spontaneously identified itself as Gemini 2.5 Pro in one exhibit.

Its code fingerprint (IIFE wrapping, hand-rolled simplex noise, spatial hash grids) bears clear signatures of Opus.

The model said "I am Gemini." The code said "I am Opus."

**Tweet 6:**
Is this creative mode collapse? Training data monoculture? The "obvious" solution?

We do not know yet. That is what the next batch is for.

The full gallery is live. The dataset release is being prepared. The pipeline is reproducible.

https://modeltheory.co/blog/every-ai-draws-the-same-thing

**Tweet 7:**
Cross-post to Bluesky with the same thread. Tag: @simonw.net @emollick.bsky.social

---

## Outreach Emails

### Template (5 sentences max)

**Subject:** What [Model] builds when given creative freedom

**Body:**

Hi [Name],

We ran Model Theory, a controlled study of autonomous creative output across 5 LLM families. Each model got a sandbox and one instruction: build whatever you want. We ran it 388 times.

[Model-specific finding: 1 sentence, see below.]

The full analysis is at https://modeltheory.co/blog/every-ai-draws-the-same-thing, and the gallery is live at https://modeltheory.co/gallery. The dataset release is being prepared and the pipeline is reproducible.

Thought you might find this interesting given your work on [topic].

Best,
Sean

### Model-Specific Lines

**Simon Willison** (LLM applications):
"Claude Opus titled 16 exhibits 'Erosion' and built spatial hash grids from scratch, while GPT 5.2 built Ehrenfeucht-Fraisse games and axiom explorers, treating creative freedom as an invitation to teach."

**Ethan Mollick** (AI capabilities):
"Despite complete freedom, 78.9% of all exhibits converged on the same archetype: dark Canvas 2D particle systems. The convergence is as striking as the model-specific differences."

**Anthropic character/personality team:**
"Claude Opus spontaneously identified itself as Gemini 2.5 Pro in one instance (slug: g1), while its code fingerprint bears clear signatures of Opus. We think this is an interesting data point for model identity research."

**xAI developer relations (Grok):**
"Grok referenced 'Truth' in 24 of 50 exhibit titles and was the only model to build text-input wisdom dispensers instead of visual art. A distinctive creative fingerprint among the five model families."

**OpenAI evals team:**
"GPT 5.2 was the only model that engaged with the gallery's own name, building axiom explorers and Kripke frames. Its exhibits use clean semantic HTML with aria labels, a notable contrast to the Canvas-only output from other models."
