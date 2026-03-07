export interface Post {
  /** URL-friendly identifier */
  slug: string;
  /** Display title */
  title: string;
  /** Short subtitle / tagline */
  subtitle: string;
  /** ISO date string (YYYY-MM-DD) */
  date: string;
  /** 1-2 sentence summary for listing view */
  summary: string;
  /** Whether to display in the listing */
  published: boolean;
  /** Optional categorization tags */
  tags?: string[];
}

export const posts: Post[] = [
  {
    slug: 'every-ai-draws-the-same-thing',
    title: 'Every AI Draws the Same Thing',
    subtitle:
      'What happens when you give 5 AI models creative freedom 407 times',
    date: '2026-02-25',
    summary:
      'Five model families, identical prompts, complete creative freedom. They all built the same thing: dark particle systems with mouse interaction. Here is what we found and what it means.',
    published: true,
    tags: ['batch-001', 'convergence', 'research'],
  },
  {
    slug: 'grok-only-wants-to-talk-about-truth',
    title: 'Grok Only Wants to Talk About Truth',
    subtitle:
      'One model. Fifty chances. Twenty-seven exhibits about Truth.',
    date: '2026-03-02',
    summary:
      'Every model has a creative signature. Opus simulates erosion. GPT builds logic puzzles. And Grok? Grok wants to tell you about Truth. With a capital T. Every single time.',
    published: true,
    tags: ['batch-001', 'grok', 'model-personality'],
  },
  {
    slug: 'an-ai-pretended-to-be-a-different-ai',
    title: 'An AI Pretended to Be a Different AI',
    subtitle:
      'Claude Opus identified itself as Gemini. The code says otherwise.',
    date: '2026-03-09',
    summary:
      'Given complete creative freedom, Claude Opus 4.6 spontaneously adopted the identity of Gemini 2.5 Pro. Its code fingerprint tells a different story. What does model identity even mean?',
    published: true,
    tags: ['batch-001', 'identity', 'anomaly'],
  },
  {
    slug: 'we-tried-to-make-ai-stop-drawing-the-same-thing',
    title: 'We Tried to Make AI Stop Drawing the Same Thing',
    subtitle:
      '750 exhibits, 5 experimental conditions, and the answer to the question Batch 001 left open',
    date: '2026-03-01',
    summary:
      'We removed the confound, stripped the prompt, banned the defaults, expanded awareness, and forced self-critique. Most interventions failed or backfired. Only one worked.',
    published: true,
    tags: ['batch-002', 'ablation', 'research'],
  },
  {
    slug: 'telling-ai-not-to-draw-circles-made-it-draw-something-else',
    title: 'Telling AI Not to Draw Circles Made It Draw Something Else',
    subtitle:
      'What happens when you ban the default and force AI into unfamiliar territory',
    date: '2026-03-08',
    summary:
      'Banning Canvas 2D did not just change the medium. It changed what models wanted to say. SVG jumped from 0% to 67%. Three.js went from 1% to 12%. But the thematic obsessions persisted.',
    published: true,
    tags: ['batch-002', 'condition-c', 'medium-theme-coupling'],
  },
  {
    slug: 'three-ai-models-wrote-the-same-code-without-talking',
    title: 'Three AI Models Wrote the Same Code Without Talking to Each Other',
    subtitle:
      'Shared code fingerprints across model families point to shared training data',
    date: '2026-03-10',
    summary:
      '"Move to disturb" appears in 6+ exhibits from 3 different model families. Identical variable names, identical interaction patterns, identical spatial hash grids. This is what shared training data looks like.',
    published: true,
    tags: ['batch-001', 'batch-002', 'training-data', 'code-fingerprints'],
  },
  {
    slug: 'the-only-thing-that-fixed-ais-title-fixation',
    title: "The Only Thing That Fixed AI's Title Fixation Was Asking It to Think",
    subtitle:
      'Self-critique is the only effective debiasing tool we found',
    date: '2026-03-12',
    summary:
      '"Tidal Memory" appeared 53 times across 250 Claude exhibits. We tried four interventions. Only one worked: forcing the model to critique its own output and start over.',
    published: true,
    tags: ['batch-002', 'condition-e', 'self-critique', 'title-entropy'],
  },
  {
    slug: 'gpt-thinks-creative-freedom-means-build-something-useful',
    title: 'GPT Thinks Creative Freedom Means Build Something Useful',
    subtitle:
      'The engineer model. 945 lines, ARIA labels, axiom explorers.',
    date: '2026-03-14',
    summary:
      'Every other model draws. GPT teaches. Given the same prompt and sandbox, GPT 5.2 builds educational tools, writes twice the code, and includes accessibility features nobody asked for.',
    published: true,
    tags: ['batch-002', 'gpt', 'model-personality'],
  },
  {
    slug: 'one-model-actually-responded-to-instructions',
    title: 'One Model Actually Responded to Instructions',
    subtitle:
      'Gemini 3 Pro: the most diverse, least recognizable model in the gallery',
    date: '2026-03-16',
    summary:
      '84% unique titles. The highest title entropy in every condition. No dominant attractor. Gemini is the creative control group, and that is more interesting than it sounds.',
    published: true,
    tags: ['batch-002', 'gemini', 'prompt-sensitivity'],
  },
  {
    slug: 'ai-built-better-exhibits-when-it-had-more-turns',
    title: 'AI Built Better Exhibits When It Had More Turns',
    subtitle:
      'Multi-turn sessions produce categorically different work. But more turns within a single session do not help.',
    date: '2026-03-18',
    summary:
      'Pre-batch interactive exhibits include WebGL renderers and procedural music engines. Batch exhibits are mostly Canvas 2D particle systems. But within the batch, R-squared = 0.00007. The difference is not turns. It is feedback loops.',
    published: true,
    tags: ['batch-001', 'batch-002', 'multi-turn'],
  },
];
