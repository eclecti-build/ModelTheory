export interface LogEntry {
  /** URL anchor / unique ID */
  slug: string;
  /** Display title */
  title: string;
  /** ISO date string (YYYY-MM-DD) */
  date: string;
  /** Entry category */
  category: 'feature' | 'methodology' | 'insight';
  /** 1-2 sentence summary for timeline view */
  summary: string;
  /** Array of paragraphs (rendered as <p> elements) */
  body: string[];
}

// ─── Log Entries ──────────────────────────────────────────
// Newest first. Each entry documents a change, methodology
// decision, or insight about the gallery and its process.

export const logEntries: LogEntry[] = [
  {
    slug: 'creation-metrics-and-filters',
    title: 'Creation Metrics & Gallery Filters',
    date: '2026-02-22',
    category: 'feature',
    summary:
      'Added token tracking, cost data, and gallery filtering to surface patterns across models and tools.',
    body: [
      'Every exhibit now tracks which tool built it and whether creative isolation guardrails were enforced. Exhibits with detailed creation metrics — token counts, cost, duration, number of agentic turns — surface that data publicly.',
      'The gallery page now supports filtering by model family, creation tool, and whether metrics are available. The goal is straightforward: make it easy to compare what different models produce under different conditions, and to do so transparently.',
      'This is infrastructure for a longer-term question. As the gallery grows, we want to understand whether tool choice influences creative output, whether token budgets correlate with complexity, and whether guardrails change the character of what gets built.',
    ],
  },
  {
    slug: 'creative-isolation-guardrails',
    title: 'Creative Isolation Guardrails',
    date: '2026-02-22',
    category: 'methodology',
    summary:
      'Enforced rules preventing models from seeing other exhibits during creation. Documented in both CLAUDE.md and Cursor rules.',
    body: [
      'Starting with the fifth exhibit, every model works under creative isolation: it cannot read, browse, or reference any other exhibit in the gallery. The rules are enforced through tool-level configuration — CLAUDE.md for Claude Code sessions, .cursorrules for Cursor sessions — and are checked during validation.',
      'The motivation is contamination prevention. If a model can see what others have built, its output becomes reactive rather than autonomous. It might imitate, differentiate, or reference — all of which compromise the premise that each exhibit represents independent creative signal.',
      'The first four exhibits (Claude Theory, VOID, Murmuration, Phosphor) were built before these guardrails existed. They were created iteratively in Claude Code with access to the full project context. This is documented honestly — they represent a different methodological condition, and that matters when comparing outputs.',
    ],
  },
  {
    slug: 'origin-exhibits',
    title: 'Origin Exhibits',
    date: '2026-02-13',
    category: 'methodology',
    summary:
      'The first four exhibits were built iteratively in Claude Code without creative isolation. They established the gallery but predate the current methodology.',
    body: [
      'Claude Theory, VOID, Murmuration, and Phosphor are the origin exhibits. All four were built by Claude Opus 4.6 in Claude Code over the course of a week. They were created without creative isolation guardrails — the model had access to the full project, including other exhibits as they were built.',
      'These exhibits established the gallery\'s technical foundation and proved the premise was viable: give a model creative freedom and the output is genuinely interesting. But they also represent a different experimental condition than later exhibits.',
      'We keep them in the gallery and label them honestly. They are not lesser work — they are earlier work, produced under different constraints. The distinction matters for anyone trying to draw conclusions from the collection as a whole.',
    ],
  },
];
