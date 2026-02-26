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
