# Related Work

> **Pre-Batch-003 working notes.** Written for the earlier two-batch (1,138-exhibit) paper draft. The canonical paper is `paper/paper.tex` (1,490 exhibits, three batches). Any "1,138" or "two batches" references here reflect that earlier scope.

## Paper Summaries

### AI Behavioral Fingerprinting

**Pei et al. (2025). "Behavioral Fingerprinting of Large Language Models." arXiv:2509.04504.**
Introduced a diagnostic prompt suite to profile 18 LLMs across behavioral dimensions including sycophancy, semantic robustness, and persona clustering. Found that core reasoning capabilities are converging among top-tier models, but alignment-related behaviors diverge dramatically. Models cluster around ISTJ/ESTJ personality types. The differences trace to developer alignment strategies, not model scale. Our work differs in probe type: Pei et al. use curated diagnostic prompts designed to elicit specific behaviors. We give models unconstrained creative freedom and measure what they produce without prompting for any particular dimension.

**Xu & Sheng (2026). "A Behavioral Fingerprint for LLMs: Provenance Tracking via Refusal Vectors." arXiv:2602.09434.**
Extracted directional patterns from internal model representations when processing harmful vs. harmless prompts. These "refusal vectors" serve as unique signatures for provenance tracking, achieving 100% accuracy across 76 derivative models. The approach requires white-box access to model internals. Our work operates entirely black-box: the behavioral fingerprint emerges from the creative artifact itself, not from internal activations.

**EMNLP 2025. "Fingerprinting LLMs through Survey Item Factor Correlation."**
Applied the Humor Style Questionnaire to LLMs and found that models produce factor correlation patterns distinct from both humans and each other. No model recovered the questionnaire's intended four-factor structure. The paper demonstrates that LLMs do not replicate human psychological constructs, though the distinct patterns could serve as model signatures. Our work extends beyond survey responses to open-ended creative output, where the model determines both the form and content of its response.

**Anthropic (2025). "Stress-testing Model Specs Reveals Character Differences."**
Generated 300K+ queries forcing value tradeoffs across models and found distinct value prioritization patterns. The methodology uses adversarial prompts designed to surface alignment differences. Our approach is complementary: rather than stress-testing with forced tradeoffs, we observe what models choose to build when nothing is forced.

**Ghaleb (2026). "Fingerprinting AI Coding Agents on GitHub." arXiv:2601.17406.**
Analyzed 33,580 pull requests from five AI coding agents (OpenAI Codex, GitHub Copilot, Devin, Cursor, Claude Code) and achieved 97.2% F1-score in multi-class agent identification using 41 features spanning commit messages, PR structure, and code characteristics. This is the closest code-generation fingerprinting work to ours. Ghaleb fingerprints agents through coding style in collaborative workflows; we fingerprint models through autonomous creative output with no specification.

### LLM Personality and Creative Output

**Wenger & Kenett (2025). "We're Different, We're the Same: Creative Homogeneity Across LLMs." arXiv:2501.19361.**
Administered standardized creativity assessments to humans and multiple LLMs. Found that LLM outputs exhibit substantially greater mutual similarity than human outputs, even after controlling for response structure. This is the closest prior work to our study. Our work extends theirs from constrained creativity tests to unconstrained artifact generation, and from textual responses to full interactive web experiences.

**Xu et al. (2025). "Echoes in AI: Quantifying Lack of Plot Diversity in LLM Outputs." arXiv:2501.00273.**
Introduced the "Sui Generis score" for measuring plot element uniqueness across LLM-generated stories. Found that LLMs frequently repeat specific plot combinations while human stories do not. Directly parallels our title repetition findings. We differ in medium (code artifacts vs. narrative text) and scale (1,138 trials, 5 model families, controlled ablation).

**Zierahn et al. (2026). "LLMs Aren't Human: A Critical Perspective on LLM Personality." arXiv:2603.19030.**
Evaluated whether LLM responses to personality assessments satisfy the six defining characteristics of human personality traits. Found that none are fully met. Argues for shifting toward functional evaluations and LLM-specific frameworks rather than anthropomorphic personality tests. Our work aligns with this recommendation: we do not apply human personality inventories. Instead, we measure stable behavioral patterns in creative output, which Zierahn et al. would classify as "functional evaluation."

**Han et al. (2026). "Personality Expression Across Contexts: Linguistic and Behavioral Variation in LLM Agents." arXiv:2602.01063.**
Examined how identical personality prompts produce distinct linguistic and behavioral outcomes across four conversational scenarios (ice-breaking, negotiation, group decision-making, empathy). Found context-sensitive rather than fixed personality expression, interpreted through Whole Trait Theory. Our experimental design inverts theirs: we hold the context constant (same prompt, same sandbox) and vary the model, isolating model-intrinsic tendencies from contextual effects.

**Anthropic (2025). "Subliminal Learning: Language Models Transmit Behavioral Traits Through Seemingly Unrelated Generated Data."**
Demonstrated that models transmit behavioral traits through generated text that appears unrelated to those traits. The effect was observed only within the same base model family, suggesting architecture-specific rather than universal signal transmission. This provides partial theoretical grounding for our approach: creative artifacts from the same model family should carry recognizable behavioral signals.

### Computational Creativity

**Boden (2004). *The Creative Mind: Myths and Mechanisms* (2nd ed.). Routledge.**
Distinguished three types of creativity: exploratory, combinational, and transformational. Our models appear to operate in exploratory mode within narrow regions, producing variations on a theme rather than combining distant concepts.

**Colton (2008). "Creativity Versus the Perception of Creativity in Computational Systems." AAAI Spring Symposium.**
Proposed the Creative Tripod: skill, imagination, and appreciation. Our headless agents lack the appreciation component (cannot view their output), which maps onto our Condition E finding where forced self-review improved diversity.

**Ritchie (2007). "Some Empirical Criteria for Attributing Creativity to a Computer Program." Minds and Machines.**
Argued that evaluating creative systems requires both novelty and value criteria. Our analysis captures novelty but not value/quality.

**Guilford (1967). *The Nature of Human Intelligence*. McGraw-Hill.**
Divergent thinking framework: fluency, flexibility, originality, elaboration. Our metrics map to flexibility (technology distribution) and originality (title entropy).

### Model Evaluation Beyond Benchmarks

**Chollet (2019). "On the Measure of Intelligence." arXiv:1911.01547.**
Argued that intelligence should be measured as skill-acquisition efficiency rather than task-specific performance, and introduced the Abstraction and Reasoning Corpus (ARC). Chollet's core insight, that benchmarks measuring narrow skills fail to capture general capability, motivates our work. We extend this philosophy to creative behavior: standard benchmarks cannot distinguish a model that builds logic tools from one that builds erosion simulations. Creative artifact generation reveals behavioral dimensions that task-specific evaluation misses entirely.

---

## Full Related Work Section

The study of behavioral differences between large language models has expanded rapidly alongside the models themselves. We organize prior work into four areas: methods for distinguishing models behaviorally, investigations of personality and creative traits in LLMs, computational creativity frameworks, and alternative approaches to model evaluation.

### Behavioral Fingerprinting

Several recent papers propose systematic methods for identifying and distinguishing LLMs through their behavioral patterns. Pei et al. (2025) introduced a diagnostic prompt suite to profile 18 models across dimensions including sycophancy, semantic robustness, and persona type. They found that core reasoning capabilities are converging among top-tier models, while alignment-related behaviors diverge. Models cluster around a small set of default persona types (ISTJ/ESTJ), with differences driven by alignment strategy rather than scale. Xu and Sheng (2026) took a different approach, extracting "refusal vectors" from internal model representations to create unique provenance signatures. Their method achieves 100% accuracy across 76 derivative models but requires white-box access to model weights. Munker (2025) applied the Humor Style Questionnaire to LLMs and found that models produce factor correlation patterns distinct from both humans and each other, with no model recovering the questionnaire's intended four-factor structure.

Anthropic's "Stress-testing Model Specs" (2025) generated over 300,000 queries designed to force value tradeoffs and found distinct value prioritization patterns across models. This work demonstrates that behavioral differences are not limited to surface-level stylistic variation; they extend to how models resolve competing objectives.

Ghaleb (2026) extends behavioral fingerprinting to code generation, analyzing 33,580 pull requests from five AI coding agents and achieving 97.2% F1-score in agent identification through commit, PR, and code features. Our work shares the code-as-behavioral-signal premise but differs in task structure: Ghaleb's agents complete assigned coding tasks, while ours generate autonomous creative artifacts with no specification.

All of these approaches share a common structure: the researcher designs a specific probe (diagnostic prompt, refusal scenario, survey battery, value tradeoff) and measures the model's response. Our work departs from this paradigm. Rather than designing probes to elicit particular behaviors, we provide an unconstrained creative sandbox and measure what models choose to build. The behavioral fingerprint emerges from the artifact itself, not from a targeted diagnostic.

### LLM Personality and Creative Disposition

Wenger and Kenett (2025) provide the closest antecedent to our work: they administered standardized creativity assessments to humans and multiple LLMs, finding that LLM responses exhibit substantially greater mutual similarity than human responses. Our study extends this finding from constrained creativity tests to unconstrained artifact generation, and from text to interactive web experiences.

Xu et al. (2025) quantified creative repetition in narrative form: their "Sui Generis score" measures plot element uniqueness across LLM-generated stories, finding that models frequently repeat specific plot combinations while human stories do not. Our title repetition analysis (Section 4.3) extends this finding to code artifact naming across a different creative medium.

Whether LLMs possess stable personality-like traits remains contested. Zierahn et al. (2026) critically examined whether LLM responses to personality assessments satisfy the defining characteristics of human personality. They found that none of the six criteria are fully met and argued for LLM-specific behavioral frameworks rather than anthropomorphic personality tests. Han et al. (2026) investigated personality expression across conversational contexts and found that identical personality prompts produce distinct outcomes depending on the interaction type, consistent with Whole Trait Theory's prediction of context-sensitive expression.

Anthropic's "Subliminal Learning" (2025) demonstrated that behavioral traits transmit through seemingly unrelated generated data. Models trained on text produced by another model absorb behavioral characteristics embedded in that text, even when the content appears neutral. The effect was observed only within the same base model family, suggesting these signals are architecture-specific rather than universally readable.

Our work contributes to this area by providing empirical evidence for what we term "default aesthetic attractors": stable, model-specific creative tendencies that persist across prompt variations. Unlike prior personality studies that rely on survey responses or constrained tasks, we observe models building complete creative artifacts with no template, no rubric, and no expected output. The resulting patterns (Claude's fixation on erosion metaphors, GPT's preference for logic tools, Grok's focus on truth) are not elicited by targeted prompts. They emerge from unconstrained generation across hundreds of independent trials.

We follow Zierahn et al.'s recommendation to avoid anthropomorphic personality frameworks. We do not claim models "have" personalities. We report that their creative output distributions have stable, measurable modes that differ across model families. Whether those modes constitute personality in any meaningful sense is a question we leave open.

### Computational Creativity

The computational creativity literature provides a theoretical frame for our findings, though our study measures behavioral defaults rather than creativity per se. Boden (2004) distinguished three types of creativity: exploratory, combinational, and transformational. Our models appear to operate in exploratory mode within narrow regions of a possibility space, producing variations on a theme (Canvas 2D particle systems in 78.9% of exhibits) rather than combining distant concepts or transforming the space itself. Colton's (2008) Creative Tripod posits that creative systems require skill, imagination, and appreciation. Our headless agents possess skill (they produce functional code) and a form of imagination (they select themes and structures), but they lack appreciation: they cannot view, evaluate, or react to their own output. This maps onto our Condition E finding, where forced self-review increased title diversity significantly (permutation p = 0.0005 vs. control), suggesting that adding an appreciation-like step partially disrupts default convergence. Guilford's (1967) divergent thinking framework identifies four components: fluency, flexibility, originality, and elaboration. Our metrics capture flexibility (technology type distribution) and originality (title entropy), but we do not measure fluency or elaboration directly. Ritchie (2007) argued that evaluating creative systems requires both novelty and value criteria. Our regex-based analysis pipeline captures novelty (technology diversity, title uniqueness) but not value or quality, a limitation we flag in Section 6.

### Evaluation Beyond Benchmarks

Chollet (2019) argued that intelligence measurement should focus on skill-acquisition efficiency rather than task-specific performance, a critique that applies equally to current LLM evaluation practice. Standard benchmarks (MMLU, HumanEval, GPQA) measure what a model can do when asked a specific question. They do not capture what a model chooses to do when given freedom. Our creative sandbox methodology addresses this gap. When the prompt says "build something" instead of "solve this," the model's response reveals priorities, aesthetic defaults, and structural tendencies that no benchmark elicits.

The approach is most comparable to open-ended evaluation paradigms in human psychology, where unconstrained tasks (drawing, storytelling, free association) reveal cognitive patterns that structured tests miss. We apply this logic at scale: 1,138 independent creative trials across 5 model families, with a controlled ablation study (5 prompt conditions, n=750) to test whether the observed patterns are prompt-driven or model-intrinsic.

### Our Contribution

To our knowledge, this is the first large-scale study of autonomous creative *artifact* generation as a behavioral probe for language models. Wenger and Kenett (2025) demonstrated creative homogeneity using standardized assessments; we extend this to unconstrained, multi-modal artifact production. Prior work uses diagnostic prompts (Pei et al., 2025), survey items (EMNLP 2025), value tradeoffs (Anthropic, 2025), or personality inventories (Han et al., 2026) to characterize model behavior. All of these constrain the model's response space to the researcher's design. Our methodology inverts this: the model determines the content, form, and interaction of its output. The behavioral fingerprint is whatever the model builds.

This approach eliminates demand characteristics: the model is not responding to what it infers the researcher wants. It also produces rich, multidimensional artifacts (code structure, visual design, interaction patterns, thematic content, naming choices) rather than single-dimensional survey responses. The prompt ablation design (5 conditions including prohibition, awareness, and forced iteration) further allows us to test the stability and malleability of the observed patterns, something no prior behavioral fingerprinting study has attempted.
