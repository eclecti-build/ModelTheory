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
];
