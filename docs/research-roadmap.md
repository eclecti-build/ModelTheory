# Research Publication Roadmap

**Created:** 2026-03-28
**Status:** Active
**Owner:** Sean (eclecti-build)
**Goal:** Establish eclecti-build as a credible independent AI research entity through Model Theory publications, open datasets, and academic engagement.

---

## Dependency Map

```
                    ┌─────────────────────┐
                    │  GROUND ZERO (Now)  │
                    └─────────┬───────────┘
                              │
          ┌───────────────────┼───────────────────┐
          ▼                   ▼                   ▼
   ┌──────────────┐  ┌───────────────┐  ┌─────────────────┐
   │  Hugging Face │  │ arXiv Paper   │  │ /research page  │
   │  Dataset      │  │ Planning +    │  │ on eclecti-build│
   │  (Layer 0a)   │  │ Drafting      │  │ (Layer 0c)      │
   │               │  │ (Layer 0b)    │  │                 │
   └──────┬────────┘  └──────┬────────┘  └────────┬────────┘
          │                  │                     │
          │     ┌────────────┼────────────┐        │
          │     ▼            ▼            ▼        │
          │  ┌────────┐ ┌─────────┐ ┌──────────┐   │
          │  │ arXiv  │ │  ICCC   │ │ NeurIPS  │   │
          │  │ Post   │ │  ECS    │ │ Workshop │   │
          │  │(Lay 1a)│ │(Lay 1b) │ │(Lay 1c)  │   │
          │  └───┬────┘ └────┬────┘ └────┬─────┘   │
          │      │           │           │         │
          │      └─────┬─────┘           │         │
          │            ▼                 │         │
          │  ┌──────────────────┐        │         │
          │  │  Advisor         │        │         │
          │  │  Recruitment     │        │         │
          │  │  (Layer 2)       │◄───────┘         │
          │  └────────┬─────────┘                  │
          │           │                            │
          ▼           ▼                            ▼
   ┌──────────────────────────────────────────────────────┐
   │               LAYER 3: INFRASTRUCTURE                │
   │  OSF Pre-registration · ARC Prize · NSF STTR        │
   └──────────────────────────────────────────────────────┘
          │
          ▼
   ┌──────────────────────────────────────────────────────┐
   │               LAYER 4: AMPLIFICATION                 │
   │  Workshop Organization · Additional Venues · Blog    │
   └──────────────────────────────────────────────────────┘
```

---

## Layer 0: Ground Zero (Weeks 1-2)

Everything here has zero prerequisites and can start immediately. These three workstreams run in parallel.

---

### 0a. Hugging Face Dataset Release

**Purpose:** Create a citable, downloadable dataset that other researchers can use. Every paper that uses our data cites eclecti-build.

**What exists:**
- `.batch/analysis/` — 407 per-exhibit JSONs with programmatic metrics
- `.batch/analysis/_summary.json` — aggregate stats, title entropy by model
- `.batch/analysis/_statistics.json` — chi-squared, ANOVA, regression results
- `src/lib/exhibits.ts` — 1,157 exhibit metadata entries with creation metrics
- Batch manifests in `.batch/` with preamble hashes, execution times, audit results
- Batch 002 findings in `docs/findings-batch-002.md`

**Deliverables:**

- [ ] **Dataset packaging script** (`scripts/package-dataset.mjs`)
  - Extracts exhibit metadata from `exhibits.ts` into clean JSON/Parquet
  - Merges per-exhibit analysis JSONs into a single flat file
  - Strips internal paths, normalizes field names for external consumption
  - Outputs to `dataset/` directory with train/test split if applicable
  - Time: ~3 hrs

- [ ] **Dataset card** (`dataset/README.md`)
  - Standard Hugging Face dataset card format (YAML frontmatter + markdown)
  - Sections: Dataset Description, Dataset Structure, Data Fields, Data Splits, Dataset Creation (methodology), Considerations (confounds, limitations), Citation
  - Must read as human-written. See "Writing Guide" section below.
  - Time: ~2 hrs

- [ ] **Upload to Hugging Face**
  - Create account and organization (`eclecti-build` or `model-theory`)
  - Use `huggingface-cli upload` or web UI
  - Set license (CC BY 4.0 recommended for maximum reuse)
  - Time: ~1 hr

**Total time:** 4-6 hours
**Cost:** $0
**Dependencies:** None

**Delegation notes:** The packaging script is mechanical and delegable to Claude Code. The dataset card should be human-reviewed before publishing. See the writing guide below for tone.

---

### 0b. arXiv Paper Planning and Drafting

**Purpose:** Establish academic priority. In CS/AI, arXiv papers are cited on merit regardless of peer review. This is the single document that turns Model Theory from "a project" into "a research contribution."

**What exists:**
- `docs/findings-batch-001.md` — full Batch 001 analysis
- `docs/findings-batch-002.md` — full Batch 002 ablation results
- Blog posts narrating key findings
- Statistical analysis scripts and results
- Raw data for all claims

**Deliverables:**

- [ ] **Paper outline** (`docs/arxiv/outline.md`)
  - Academic paper structure: Abstract, Introduction, Related Work, Methodology, Results, Discussion, Limitations, Conclusion
  - Map existing content to sections (most content exists, this is reorganization)
  - Identify gaps (Related Work is the main new writing needed)
  - Time: ~2 hrs

- [ ] **Related Work section** (`docs/arxiv/related-work.md`)
  - Key papers to cite and position against:
    - Pei et al. (2025) "Behavioral Fingerprinting of LLMs" (arXiv:2509.04504) — closest methodological precedent, uses diagnostic prompts not creative output
    - Anthropic (2025) "Stress-testing Model Specs" — 300K queries, value tradeoffs
    - Anthropic (2025) "Subliminal Learning" — behavioral trait transmission
    - arXiv:2602.09434 "A Behavioral Fingerprint for LLMs: Provenance" — model identification
    - EMNLP 2025 "Fingerprinting LLMs through Survey Item Factor Correlation"
    - arXiv:2603.19030 "LLMs Aren't Human" — personality framework critique
    - arXiv:2602.01063 "Personality Expression Across Contexts"
    - Chollet (2019) "On the Measure of Intelligence" — if connecting to ARC Prize
  - Our differentiation: autonomous artifact generation under creative isolation, not survey responses or diagnostic prompts
  - Time: ~4 hrs

- [ ] **Draft full paper** (`docs/arxiv/paper.md` or Overleaf)
  - Working title: "Default Aesthetic Attractors: What 1,157 Autonomous Web Exhibits Reveal About AI Creative Disposition"
  - Target length: 8-10 pages (expandable for journal submission)
  - Can draft in markdown first, convert to LaTeX later
  - Time: ~12-15 hrs (spread across the two weeks)

- [ ] **Get arXiv endorsement**
  - Need one person with 5+ cs.AI submissions to click "endorse"
  - Draft cold email template (see below)
  - Send to 3-5 researchers whose papers we cite
  - Expect 1-2 responses within a week
  - Time: ~1 hr to draft and send, then wait

- [ ] **Overleaf setup**
  - Create free Overleaf account
  - Use NeurIPS or ICML LaTeX template (standard, clean)
  - Time: ~1 hr

**Total time:** 20-25 hours
**Cost:** $0
**Dependencies:** None (but endorsement involves waiting on others)

**Delegation notes:** The paper outline, methodology section, and results section can be substantially drafted by Claude from existing findings docs. Related Work requires reading real papers (WebFetch the arXiv links above). The Abstract and Introduction should be human-polished. See writing guide below.

---

### 0c. eclecti-build /research Page

**Purpose:** Make the research work visible from the consulting company's website. Currently, Model Theory is listed as a portfolio piece with zero mention of the research dimension.

**What exists:**
- eclecti-build.com (Next.js site on Vercel)
- Model Theory listed on homepage as a product
- No blog, no research section, no `/research` route

**Deliverables:**

- [ ] **Research page content** (markdown draft first)
  - Sections: Research Focus, Current Project (Model Theory), Publications (links when ready), Open Datasets (link to Hugging Face), Methodology, Team
  - Keep it short. 1-2 paragraphs per section. Link out to details rather than hosting them.
  - Time: ~2 hrs

- [ ] **Build and deploy the page**
  - New route: `/research`
  - Match existing site design
  - Add "Research" to nav
  - Time: ~2-3 hrs

- [ ] **Update Model Theory listing**
  - Change the homepage description to reference the research dimension, not just "curated gallery"
  - Link to the /research page from the Model Theory card
  - Time: ~30 min

**Total time:** 3-5 hours
**Cost:** $0
**Dependencies:** None (but update links once arXiv and Hugging Face are live)

**Delegation notes:** This is a straightforward Next.js page. Fully delegable to Claude Code if I have access to the eclecti-build repo. Content should be human-reviewed.

---

## Layer 1: First Publications (Weeks 2-4)

These depend on Layer 0b (paper drafting) being substantially complete.

---

### 1a. arXiv Preprint Submission

**Purpose:** Publicly available, citable research paper. Establishes academic priority.

**Prerequisites:**
- Paper draft complete (Layer 0b)
- arXiv endorsement secured
- LaTeX formatted on Overleaf

**Deliverables:**

- [ ] **Final paper review**
  - Read aloud for flow
  - Check all statistics match raw data
  - Verify all citations are formatted correctly
  - Time: ~3 hrs

- [ ] **Submit to arXiv**
  - Primary category: cs.AI
  - Cross-list: cs.CL, cs.HC
  - Post Monday-Thursday for maximum visibility in daily digests
  - Time: ~1 hr

- [ ] **Announce**
  - Update eclecti-build /research page with arXiv link
  - Update Hugging Face dataset card with paper citation
  - Social media (see `docs/distribution-content.md` for drafts)
  - Time: ~2 hrs

**Total time:** 5-6 hours (beyond Layer 0b writing)
**Cost:** $0
**Target date:** Mid-April 2026

---

### 1b. ICCC Early Career Symposium

**Purpose:** First peer-reviewed venue. ICCC (International Conference on Computational Creativity) is the ideal community for this work. The Early Career Symposium has a friendlier review process.

**Prerequisites:**
- Paper draft (Layer 0b) — can be condensed from the arXiv version

**Deliverables:**

- [ ] **Short paper** (4-6 pages)
  - Condensed version of arXiv paper, focused on computational creativity angle
  - Emphasize: the gallery as creative autonomy experiment, model-specific aesthetic signatures, convergence vs. diversity findings
  - Time: ~5-8 hrs (mostly cutting/reshaping existing content)

- [ ] **Submit via EasyChair**
  - Deadline: May 15, 2026
  - Time: ~1 hr

- [ ] **If accepted: presentation**
  - 10-15 min talk + slides
  - Conference: June 29 - July 3, 2026, Coimbra, Portugal
  - Check if remote presentation is an option
  - Time: ~3-4 hrs (slides)

**Total time:** 8-12 hours
**Cost:** $0 to submit. ~$200-400 registration + travel if accepted.
**Deadline:** May 15, 2026

---

### 1c. NeurIPS 2026 Workshop Submission

**Purpose:** Get a foot in the door at the biggest ML conference. Workshops have 40-60% acceptance rates and only require 2-4 page extended abstracts.

**Prerequisites:**
- Paper draft (Layer 0b)
- Workshop CFPs posted (typically June-August for December workshops)

**Deliverables:**

- [ ] **Monitor NeurIPS 2026 workshop announcements**
  - Target workshops: Creative AI, AI Evaluation, Model Behavior, AI Safety
  - NeurIPS 2026: December 6-12, Sydney. Workshops Dec 11-12.
  - Time: ~30 min/week watching for CFPs

- [ ] **Extended abstract** (2-4 pages)
  - Ultra-condensed version of the arXiv paper
  - One key finding with supporting data
  - Time: ~3-4 hrs

- [ ] **Submit**
  - Deadlines vary by workshop (~Aug-Sep 2026)
  - Time: ~1 hr

**Total time:** 5-7 hours
**Cost:** $0 to submit. ~$800-1200 registration + travel to Sydney if accepted.
**Deadline:** ~August-September 2026

---

### 1-alt. NeurIPS 2026 Main Track (Stretch Goal)

**Only if the paper is strong enough.** 24% acceptance rate. First-time submitters without institutional affiliation face headwinds.

- Abstract deadline: May 4, 2026
- Full paper deadline: May 6, 2026
- Format: 9 pages + unlimited references
- Reviews returned: September 2026

If the arXiv paper is ready by May 4, submit to the main track as well. Nothing to lose. But do not sacrifice the arXiv/ICCC timelines for this.

---

## Layer 2: Credibility Network (Weeks 4-8)

---

### 2. Academic Advisor Recruitment

**Purpose:** Co-authors add institutional credibility. Advisors provide pre-submission feedback and connect to conference networks.

**Prerequisites:**
- At least one publication in progress (Layer 1)
- Something to show (arXiv preprint or submitted ICCC paper)

**Targets:**
- Authors of the papers cited in Related Work (Layer 0b)
- Computational creativity researchers (ICCC community)
- AI behavioral analysis researchers
- Ideal composition: 1 ML/NLP researcher, 1 HCI/creativity researcher, 1 computational social scientist

**Deliverables:**

- [ ] **Identify 5-8 candidates**
  - Prioritize researchers who would find the dataset useful for their own work
  - Check if they have co-authored with non-institutional researchers before
  - Time: ~2 hrs

- [ ] **Draft outreach email** (template below)
  - Time: ~1 hr

- [ ] **Send and follow up**
  - Expect 20-30% response rate
  - Time: ~1 hr initial, then ongoing

- [ ] **Formalize relationship**
  - Co-authorship on future papers, or
  - Advisory role (quarterly calls, acknowledgment in papers)
  - Time: ~1 hr per advisor

**Total time:** 3-5 hours initial, then ongoing
**Cost:** Co-authorship credit (free) or advisory equity (0.1-0.25%)
**Dependencies:** Having something published or submitted to show

---

## Layer 3: Infrastructure (Months 2-3)

These are independent of publication but build long-term credibility.

---

### 3a. OSF Pre-registration (Batch 003+)

**Purpose:** Pre-registering hypotheses before running experiments is rare in ML and signals methodological rigor.

**Deliverables:**

- [ ] **Create OSF account** (free)
- [ ] **Write pre-registration for Batch 003**
  - Hypotheses (e.g., "temperature variation above 1.0 will reduce Canvas 2D convergence by >20%")
  - Planned methodology, sample size, analysis plan
  - What counts as confirming vs. disconfirming
- [ ] **Submit before running the batch**

**Total time:** 1-2 hours
**Cost:** $0
**Dependencies:** Having Batch 003 designed but not yet executed

---

### 3b. ARC Prize 2026

**Purpose:** Participation establishes eclecti-build in the reasoning/AGI research space. Paper prizes reward novel approaches regardless of leaderboard score.

**Deliverables:**

- [ ] **Register on Kaggle**
- [ ] **Study ARC-AGI task format** (grid puzzles, input-output pairs)
  - Read Chollet (2019) "On the Measure of Intelligence"
  - Review top approaches from ARC Prize 2025 (test-time training, program synthesis)
  - Time: ~10 hrs
- [ ] **Build or adapt a solution**
  - Time: 50-200+ hrs (variable, depends on ambition)
- [ ] **Submit paper** (independent of Kaggle score)
  - Time: ~20-30 hrs

**Total time:** 80-240 hours (this is a major investment)
**Cost:** $0
**Deadline:** November 2, 2026

**Connection to Model Theory:** The narrative is: "We study what models build when given creative freedom (Model Theory) AND what they can't reason about (ARC-AGI). Both reveal the gap between pattern reproduction and genuine generalization."

---

### 3c. NSF STTR Application

**Purpose:** Non-dilutive funding ($275K Phase I) for AI behavioral research. STTR requires a university partner, which formalizes academic collaboration.

**Prerequisites:**
- At least one publication
- A university partner willing to do 30%+ of the research
- Advisors who can connect to university labs

**Deliverables:**

- [ ] **Identify university partner**
  - Through advisor relationships (Layer 2)
  - Time: ~5-10 hrs
- [ ] **Write proposal** (15-20 pages)
  - Time: ~20-30 hrs
- [ ] **Budget, forms, administrative requirements**
  - Time: ~10 hrs

**Total time:** 40-60 hours
**Cost:** $0 to apply
**Dependencies:** Publication record, advisor relationships, university partner
**Timeline:** Next NSF solicitation cycle (check nsf.gov)

---

## Layer 4: Amplification (Months 4+)

---

### 4a. Workshop Organization

**Purpose:** Organizing a workshop at NeurIPS or ICML is a major credibility signal. Requires 1-2 publications and co-organizers with conference experience.

**Target:** NeurIPS 2027 or ICML 2027
**Prerequisites:** Publications from Layer 1, advisor relationships from Layer 2
**Timeline:** Proposals due ~mid 2027

---

### 4b. Additional Venue Submissions

**Once the core paper exists, submit reframed versions to:**

| Venue | Framing | Deadline |
|-------|---------|----------|
| AAAI 2027 | Behavioral analysis | ~Aug 2026 |
| CHI 2027 | Gallery as research instrument | ~Sep 2026 |
| ICLR 2027 | Methodology paper | ~Sep 2026 |
| AIES 2026 | Ethics of creative autonomy | ~May 2026 |
| FAccT 2027 | Alignment revealed through creative output | ~Jan 2027 |
| EMNLP 2026 | Linguistic convergence (titles, descriptions) | May 25 via ARR |

---

### 4c. Distribution and Community

**Existing drafts:** `docs/distribution-content.md` (HN, Reddit, Twitter, outreach)

After arXiv posting:
- [ ] Submit to Hacker News ("Every AI Draws the Same Thing" angle)
- [ ] Post to r/MachineLearning (research framing with methodology and p-values)
- [ ] Twitter/X thread (7-tweet format with screenshot hooks)
- [ ] Direct outreach to 5 researchers/bloggers (Simon Willison, Ethan Mollick, etc.)

---

## Writing Guide: Human Voice, Not AI Voice

All public-facing research writing (dataset cards, paper abstracts, the /research page, outreach emails) must read as human-written. This matters for credibility, especially when the research subject is AI behavior.

### Rules

1. **No em dashes.** (Already in CLAUDE.md. The biggest AI tell.)
2. **No hedge stacking.** Don't write "It is worth noting that this potentially suggests..." Write "This suggests..." or don't say it.
3. **No list-of-three adjectives.** "Comprehensive, rigorous, and scalable" is AI voice. Pick one.
4. **Short sentences.** If a sentence has three commas, split it.
5. **Active voice.** "We ran 407 exhibits" not "407 exhibits were generated."
6. **Specific over general.** "78.6% used Canvas 2D" not "the vast majority used similar technologies."
7. **Admit limitations directly.** "91.2% of Batch 001 agents read CLAUDE.md, which likely inflated background color convergence" not "While acknowledging potential methodological considerations..."
8. **No motivational closings.** Don't end sections with "This opens exciting possibilities for future work." Just stop.

### When Delegating to Claude

If using Claude Code to draft sections, use prompts like:

```
Draft the Abstract for this paper. Rules:
- 150 words max
- Active voice throughout
- No em dashes
- Lead with the finding, not the motivation
- Include one specific number (sample size, p-value, or percentage)
- End with the implication, not a "future work" teaser
- Read it back and remove any sentence that sounds like a press release
```

```
Draft the dataset card for Hugging Face. Rules:
- Write like a person explaining the data to a colleague
- No marketing language ("groundbreaking", "comprehensive", "novel")
- Field descriptions should be one sentence each
- Include an example row
- Limitations section: be blunt about what the data can't tell you
```

For Related Work sections:
```
Summarize this paper in 2-3 sentences for a Related Work section.
State what they did, what they found, and how our work differs.
No "importantly" or "notably." Just the facts and the gap.
```

### Cold Email Template (Advisor/Endorsement Outreach)

```
Subject: Your [paper title] and our dataset of 1,157 AI exhibits

Hi [Name],

I'm Sean, an independent researcher running Model Theory
(modeltheory.co), a project studying AI creative disposition at scale.

We gave 1,157 AI agents (Claude, GPT, Gemini, Kimi, Grok) complete
creative freedom in a sandboxed web environment and measured what they
built. The findings: 78.6% default to Canvas 2D particle systems,
models have stable thematic signatures (Claude fixates on erosion,
GPT builds logic tools, Grok writes about truth), and prompt ablation
shows meta-awareness of convergence doesn't reduce it.

Your work on [brief reference to their paper] is directly relevant.
Our methodology differs in that we study autonomous artifact generation
rather than [what their paper does].

[Choose one:]
- I'm preparing an arXiv preprint and would value your feedback on the
  methodology section. Would you have 15 minutes?
- I need a cs.AI arXiv endorsement to post our paper. Would you be
  willing to endorse? It's a one-click form.
- We're building an advisory network. Would you be interested in a
  quarterly call to discuss directions?

The dataset will be open on Hugging Face. Happy to share a draft.

Sean
eclecti-build.com
```

---

## Key References

### Papers to Cite

| Short Name | Full Citation | arXiv/DOI |
|-----------|---------------|-----------|
| Pei 2025 | "Behavioral Fingerprinting of Large Language Models" | arXiv:2509.04504 |
| Anthropic Stress-test | "Stress-testing Model Specs Reveals Character Differences" | alignment.anthropic.com |
| Anthropic Subliminal | "Subliminal Learning: Language Models Transmit Behavioral Traits" | alignment.anthropic.com |
| Provenance 2026 | "A Behavioral Fingerprint for LLMs: Provenance" | arXiv:2602.09434 |
| EMNLP Fingerprint | "Fingerprinting LLMs through Survey Item Factor Correlation" | ACL Anthology 2025 |
| LLMs Not Human | "LLMs Aren't Human: A Critical Perspective on LLM Personality" | arXiv:2603.19030 |
| Personality Context | "Personality Expression Across Contexts" | arXiv:2602.01063 |
| Chollet 2019 | "On the Measure of Intelligence" | arXiv:1911.01547 |
| EleutherAI Meta | "EleutherAI: Going Beyond Open Science to Science in the Open" | arXiv:2210.06413 |

### Venues Quick Reference

| Venue | Type | Next Deadline | Difficulty |
|-------|------|---------------|------------|
| arXiv | Preprint | Anytime | Easy (need endorser) |
| ICCC ECS | Conference (short) | May 15, 2026 | Moderate |
| NeurIPS Workshop | Workshop | ~Aug-Sep 2026 | Moderate |
| NeurIPS Main | Conference | May 4-6, 2026 | Hard (24%) |
| AAAI 2027 | Conference | ~Aug 2026 | Hard (17.6%) |
| CHI 2027 | Conference | ~Sep 2026 | Hard (25%) |
| EMNLP 2026 | Conference | May 25 via ARR | Hard |
| AIES 2026 | Conference | ~May 2026 | Moderate |
| JMLR | Journal | Rolling | Hard (rigorous) |
| TMLR | Journal | Rolling | Moderate |

### Precedent Organizations

| Organization | Model | Relevance |
|-------------|-------|-----------|
| EleutherAI | Nonprofit, Discord-origin, 130+ papers, open everything | Blueprint for independent research credibility |
| Hugging Face | Startup, built infra researchers depend on | Platform strategy for dataset release |
| Redwood Research | Nonprofit, small team, high-impact publications | Shows small labs can publish at ICML |
| Apart Research | Safety research, workshops + arXiv | Similar scale, similar approach |

---

## Success Metrics

| Milestone | Target Date | Status |
|-----------|------------|--------|
| Hugging Face dataset live | April 2026 | Not started |
| arXiv preprint posted | April 2026 | Not started |
| /research page on eclecti-build | April 2026 | Not started |
| ICCC ECS submitted | May 15, 2026 | Not started |
| First external citation | 2026 Q3 | Waiting |
| Academic advisor secured | June 2026 | Not started |
| NeurIPS workshop submitted | Sep 2026 | Not started |
| ARC Prize 2026 registered | 2026 | Not started |
| NSF STTR submitted | 2027 | Not started |
