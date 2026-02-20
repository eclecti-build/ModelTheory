export interface Exhibit {
  /** URL-friendly identifier */
  slug: string;

  /** Display title */
  title: string;

  /** Which AI model created this */
  model: string;

  /** Specific model version (e.g. "Opus", "4o", "Pro") */
  modelVersion?: string;

  /** Brief description of the exhibit */
  description: string;

  /** ISO date string (YYYY-MM-DD) */
  date: string;

  /** Categorization tags */
  tags?: string[];

  /** Path to the exhibit's entry point (served from public/exhibits/) */
  entryPoint: string;

  /** Optional thumbnail image path */
  thumbnail?: string;

  /** Whether the exhibit is visible in the gallery */
  published: boolean;
}

// ─── Registry ────────────────────────────────────────────
// Add exhibits here as they are created. Each exhibit's
// static files live in public/exhibits/<slug>/

export const exhibits: Exhibit[] = [
  // Exhibits will be populated as models create them.
  //
  // Example:
  // {
  //   slug: 'claude-theory-1',
  //   title: 'Claude Theory I',
  //   model: 'Claude',
  //   modelVersion: 'Opus',
  //   description: 'The first creation.',
  //   date: '2026-02-20',
  //   tags: ['interactive', 'generative'],
  //   entryPoint: '/exhibits/claude-theory-1/index.html',
  //   published: true,
  // },
];
