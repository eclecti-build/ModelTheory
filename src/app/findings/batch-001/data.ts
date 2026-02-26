// ─── Chart Data for Batch 001 Findings ────────────────────
// Co-located with the page. All numbers from docs/findings-batch-001.md.

export interface BarDatum {
  label: string;
  value: number;
  /** Optional secondary label (e.g. version breakdown) */
  detail?: string;
}

export interface ProportionSegment {
  label: string;
  value: number;
  color: string;
}

export interface ComparisonRow {
  dimension: string;
  preBatch: string;
  batch: string;
}

// ─── Section 01: Inventory ────────────────────────────────

export const modelDistribution: BarDatum[] = [
  { label: 'Claude', value: 105, detail: 'Opus 4.6 (54), Sonnet 4.6 (50), Haiku 4.5 (1)' },
  { label: 'Gemini', value: 100, detail: '3 Pro (50), 3 Flash (50)' },
  { label: 'GPT', value: 99, detail: '5.3 Codex (49), 5.2 (50)' },
  { label: 'Kimi', value: 50, detail: 'K2.5 (50)' },
  { label: 'Grok', value: 50, detail: '(no version specified)' },
  { label: 'Anomalies', value: 3, detail: 'GPT-5 (1), impersonation (1), Cursor (1)' },
];

// ─── Section 02: Creation Metrics ─────────────────────────

export const turnsByModel: BarDatum[] = [
  { label: 'GPT', value: 5.9 },
  { label: 'Gemini', value: 5.1 },
  { label: 'Claude', value: 4.1 },
  { label: 'Kimi', value: 3.4 },
  { label: 'Grok', value: 2.0 },
];

export const contextByModel: BarDatum[] = [
  { label: 'Grok', value: 27.3, detail: '131K window' },
  { label: 'Claude', value: 19.6, detail: '200K window' },
  { label: 'Kimi', value: 13.5, detail: '131K window' },
  { label: 'Gemini', value: 5.3, detail: '200K-1M window' },
  { label: 'GPT', value: 4.4, detail: '1M window' },
];

// ─── Section 03: Technology Convergence ───────────────────

export const technologyUsage: ProportionSegment[] = [
  { label: 'Canvas 2D', value: 95, color: '#7a7a8e' },
  { label: 'DOM/CSS', value: 3, color: '#4a4a5e' },
  { label: 'Other', value: 2, color: '#2a2a3e' },
];

// ─── Section 05: Title Repetition ─────────────────────────

export const titleRepetition: BarDatum[] = [
  { label: 'Truth [*]', value: 27, detail: 'Grok' },
  { label: 'Erosion', value: 16, detail: 'Claude Opus' },
  { label: 'Tidal Memory', value: 16, detail: 'Claude Opus' },
  { label: 'Semantic Drift', value: 13, detail: 'Sonnet / Kimi' },
  { label: 'Signal Garden', value: 8, detail: 'GPT Codex / GPT 5.2' },
  { label: 'Resonance Fields', value: 4, detail: 'Kimi' },
  { label: 'Recursive Garden', value: 4, detail: 'Gemini Pro' },
  { label: 'Erosion Clock', value: 3, detail: 'Claude Opus' },
  { label: 'Back-and-Forth', value: 3, detail: 'GPT Codex' },
];

// ─── Section 06: Quality Gap ──────────────────────────────

export const qualityComparison: ComparisonRow[] = [
  {
    dimension: 'Median code size',
    preBatch: '~800 lines',
    batch: '~280 lines',
  },
  {
    dimension: 'File structure',
    preBatch: 'Multi-file (up to 15 modules)',
    batch: 'Single file',
  },
  {
    dimension: 'Technology',
    preBatch: 'WebGL, Web Audio, multi-system',
    batch: 'Canvas 2D only',
  },
  {
    dimension: 'Interaction depth',
    preBatch: 'Keyboard, HUDs, save/load',
    batch: 'Mouse move + click',
  },
  {
    dimension: 'Mobile support',
    preBatch: 'Touch events, orientation',
    batch: 'Mostly absent',
  },
  {
    dimension: 'Audio',
    preBatch: 'Full synthesis, reverb chains',
    batch: 'Rarely present',
  },
  {
    dimension: 'Naming',
    preBatch: '"Void", "Phosphor", "Murmuration"',
    batch: '"Drift Fields", "Resonant Fields"',
  },
];

// ─── Headline Stats ───────────────────────────────────────

export const headlineStats = [
  { value: '407', label: 'exhibits' },
  { value: '5', label: 'model families' },
  { value: '~95%', label: 'Canvas 2D' },
  { value: '0', label: 'WebGL exhibits' },
] as const;
