export interface Finding {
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
  /** Number of exhibits analyzed */
  exhibitCount: number;
  /** Whether to display in the listing */
  published: boolean;
}

export const findings: Finding[] = [
  {
    slug: 'batch-002',
    title: 'Can You Prompt Your Way Out of Creative Convergence?',
    subtitle: '750 exhibits, 5 prompt conditions, 3 models. A controlled ablation study.',
    date: '2026-03-07',
    summary:
      'Three models, five prompt conditions, 750 exhibits. We tested whether AI creative convergence is prompt-driven or model-intrinsic. Prohibition works. Suggestion does not. Self-reflection helps. Model identity persists through everything.',
    exhibitCount: 750,
    published: true,
  },
  {
    slug: 'batch-001',
    title: 'Creative Disposition Across AI Models',
    subtitle: 'What 407 exhibits reveal about how models interpret creative freedom',
    date: '2026-02-25',
    summary:
      'Five model families, identical prompts, complete creative freedom. The first large-scale batch run surfaced default aesthetics, convergent archetypes, and sharp differences in what "build something" means to each model.',
    exhibitCount: 407,
    published: true,
  },
];
