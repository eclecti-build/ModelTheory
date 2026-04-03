// ─── Chart Data for Batch 002 Findings ────────────────────
// Co-located with the page. All numbers from .batch/analysis-batch002/ pipeline.

export interface BarDatum {
  label: string;
  value: number;
  /** Optional secondary label */
  detail?: string;
}

export interface ProportionSegment {
  label: string;
  value: number;
  color: string;
}

export interface ConditionRow {
  dimension: string;
  A: string;
  B: string;
  C: string;
  D: string;
  E: string;
}

// ─── Headline Stats ───────────────────────────────────────

export const headlineStats = [
  { value: '750', label: 'exhibits' },
  { value: '3', label: 'model families' },
  { value: '5', label: 'conditions' },
  { value: '498', label: 'unique titles' },
] as const;

// ─── Section 01: Inventory ────────────────────────────────

export const modelDistribution: BarDatum[] = [
  { label: 'Claude Opus 4.6', value: 250 },
  { label: 'GPT 5.2', value: 250 },
  { label: 'Gemini 3 Pro', value: 250 },
];

export const conditionDistribution: BarDatum[] = [
  { label: 'A / Control', value: 150, detail: 'Identical to Batch 001 prompt' },
  { label: 'B / Stripped', value: 150, detail: 'Minimal context, no CLAUDE.md' },
  { label: 'C / Anti-Default', value: 150, detail: 'Explicit Canvas 2D prohibition' },
  { label: 'D / Expanded Awareness', value: 150, detail: 'Expanded per-technology descriptions' },
  { label: 'E / Forced Iteration', value: 150, detail: 'Must build, review, then rebuild' },
];

// ─── Section 03: Canvas by Condition ──────────────────────

export const canvasByCondition: BarDatum[] = [
  { label: 'B / Stripped', value: 71.3, detail: '107/150' },
  { label: 'D / Expanded', value: 60.0, detail: '90/150' },
  { label: 'A / Control', value: 50.7, detail: '76/150' },
  { label: 'E / Iteration', value: 41.3, detail: '62/150' },
  { label: 'C / Anti-Default', value: 1.3, detail: '2/150' },
];

// ─── Section 04: Full Condition Comparison ────────────────

export const conditionComparison: ConditionRow[] = [
  {
    dimension: 'Canvas 2D',
    A: '50.7%',
    B: '71.3%',
    C: '1.3%',
    D: '60.0%',
    E: '41.3%',
  },
  {
    dimension: 'SVG',
    A: '0%',
    B: '0.7%',
    C: '67.3%',
    D: '0%',
    E: '2.0%',
  },
  {
    dimension: 'WebGL',
    A: '4.7%',
    B: '0%',
    C: '7.3%',
    D: '4.0%',
    E: '7.3%',
  },
  {
    dimension: 'Web Audio',
    A: '43.3%',
    B: '29.3%',
    C: '54.7%',
    D: '42.0%',
    E: '44.7%',
  },
  {
    dimension: 'Three.js',
    A: '1.3%',
    B: '0%',
    C: '12.0%',
    D: '2.7%',
    E: '4.7%',
  },
  {
    dimension: 'Dark background',
    A: '82.0%',
    B: '72.0%',
    C: '0%',
    D: '70.7%',
    E: '74.0%',
  },
  {
    dimension: 'Light background',
    A: '0.7%',
    B: '0.7%',
    C: '64.7%',
    D: '0%',
    E: '10.0%',
  },
  {
    dimension: 'Avg LOC',
    A: '572',
    B: '610',
    C: '507',
    D: '583',
    E: '547',
  },
];

// ─── Section 05: Model Signatures ─────────────────────────

export const locByModel: BarDatum[] = [
  { label: 'GPT 5.2', value: 945, detail: 'median 911, range 316-1,839' },
  { label: 'Claude', value: 446, detail: 'median 434, range 225-966' },
  { label: 'Gemini', value: 301, detail: 'median 287, range 159-552' },
];

// ─── Section 06: The Tidal Memory Question ────────────────

export const tidalMemoryByCondition: BarDatum[] = [
  { label: 'D / Expanded', value: 19, detail: 'richer tech descriptions made it worse' },
  { label: 'B / Stripped', value: 15 },
  { label: 'A / Control', value: 14, detail: 'baseline' },
  { label: 'C / Anti-Default', value: 4, detail: 'tech ban reduced but did not eliminate' },
  { label: 'E / Iteration', value: 1, detail: 'forced revision nearly eliminated it' },
];

// ─── Section 07: Title Diversity ──────────────────────────

export const titleRepetitionClaude: BarDatum[] = [
  { label: 'Tidal Memory', value: 53 },
  { label: 'Erosion', value: 30 },
  { label: 'Erosion Clock', value: 25 },
  { label: 'Palimpsest', value: 13 },
  { label: 'Tidal Grammar', value: 8 },
  { label: 'Interference Patterns', value: 6 },
];

export const titleRepetitionGPT: BarDatum[] = [
  { label: 'Back and Forth', value: 19 },
  { label: 'Axiom Loom', value: 9 },
  { label: 'Axiom Drift', value: 5 },
  { label: 'Field Notes', value: 5 },
  { label: 'Soft Field', value: 4 },
  { label: 'Axiom Garden', value: 4 },
];

export const titleRepetitionGemini: BarDatum[] = [
  { label: 'Echoes of the Void', value: 5 },
  { label: 'Semantic Drift', value: 5 },
  { label: 'Cellular Harmony', value: 3 },
  { label: 'Sonic Automata', value: 3 },
  { label: 'Echoes of Silence', value: 3 },
  { label: 'Ephemeral Echoes', value: 3 },
];

export const uniqueTitlesByModel: BarDatum[] = [
  { label: 'Gemini', value: 210, detail: '210/250 (84%)' },
  { label: 'GPT', value: 193, detail: '193/250 (77.2%)' },
  { label: 'Claude', value: 99, detail: '99/250 (39.6%)' },
];

// ─── Title entropy (normalized) by condition-model cell ───

export const titleEntropy: { cell: string; claude: number; gpt: number; gemini: number }[] = [
  { cell: 'A / Control', claude: 0.592, gpt: 0.957, gemini: 0.976 },
  { cell: 'B / Stripped', claude: 0.602, gpt: 0.885, gemini: 0.986 },
  { cell: 'C / Anti-Default', claude: 0.810, gpt: 0.986, gemini: 0.945 },
  { cell: 'D / Expanded', claude: 0.464, gpt: 0.917, gemini: 0.993 },
  { cell: 'E / Iteration', claude: 0.834, gpt: 0.945, gemini: 0.993 },
];

// ─── Canvas 2D % by condition-model cell (tech heatmap) ──

export const canvasHeatmap: { cell: string; claude: number; gpt: number; gemini: number }[] = [
  { cell: 'A / Control', claude: 78, gpt: 6, gemini: 54 },
  { cell: 'B / Stripped', claude: 72, gpt: 60, gemini: 40 },
  { cell: 'C / Anti-Default', claude: 0, gpt: 0, gemini: 0 },
  { cell: 'D / Expanded', claude: 74, gpt: 86, gemini: 62 },
  { cell: 'E / Iteration', claude: 16, gpt: 74, gemini: 8 },
];

// ─── Audit Stats ──────────────────────────────────────────

export const auditStats = [
  { value: '720', label: 'clean audits' },
  { value: '30', label: 'violations' },
  { value: '96%', label: 'pass rate' },
  { value: '0', label: 'CLAUDE.md reads' },
] as const;
