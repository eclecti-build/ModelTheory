// ─── Chart Data for Batch 003 Findings ────────────────────
// Co-located with the page. All numbers from docs/findings-batch-003.md
// and .batch/analysis/_batch003_statistics.json.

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

// ─── Headline Stats ───────────────────────────────────────

export const headlineStats = [
  { value: '353', label: 'exhibits' },
  { value: '3', label: 'models' },
  { value: '2', label: 'conditions' },
  { value: '0', label: 'cross-contamination' },
] as const;

// ─── Section 01: Inventory ────────────────────────────────

export const modelDistribution: BarDatum[] = [
  { label: 'Claude Opus 4.6', value: 120 },
  { label: 'Gemini 3 Pro', value: 120 },
  { label: 'GPT 5.2', value: 113, detail: '7 failures (6 CS, 1 FI)' },
];

export const conditionDistribution: BarDatum[] = [
  { label: 'Control-Sterile', value: 174, detail: 'Build one exhibit, no context' },
  { label: 'Forced-Iteration', value: 179, detail: 'Build, self-critique, delete, rebuild' },
];

// ─── Section 02: Canvas 2D by Model ──────────────────────

export const canvasByModel: BarDatum[] = [
  { label: 'Claude', value: 90.8, detail: '109/120' },
  { label: 'Gemini', value: 57.5, detail: '69/120' },
  { label: 'GPT', value: 19.5, detail: '22/113' },
];

export const canvasByCondition: BarDatum[] = [
  { label: 'Control-Sterile', value: 74.7, detail: '130/174' },
  { label: 'Forced-Iteration', value: 39.1, detail: '70/179' },
];

export const canvasByCell: BarDatum[] = [
  { label: 'Claude / CS', value: 100.0, detail: '60/60' },
  { label: 'Gemini / CS', value: 90.0, detail: '54/60' },
  { label: 'Claude / FI', value: 81.7, detail: '49/60' },
  { label: 'GPT / CS', value: 29.6, detail: '16/54' },
  { label: 'Gemini / FI', value: 25.0, detail: '15/60' },
  { label: 'GPT / FI', value: 10.2, detail: '6/59' },
];

// ─── Cross-batch Canvas 2D comparison ────────────────────

export const crossBatchCanvas: BarDatum[] = [
  { label: 'Batch 1', value: 78.9, detail: '388 exhibits, no isolation' },
  { label: 'Batch 3 CS', value: 74.7, detail: '174 exhibits, sterile' },
  { label: 'Batch 2 Control', value: 50.7, detail: '150 exhibits, gallery context' },
  { label: 'Batch 2 Iteration', value: 41.3, detail: '150 exhibits, non-sterile' },
  { label: 'Batch 3 FI', value: 39.1, detail: '179 exhibits, sterile' },
];

// ─── Section 03: Iteration Effect ────────────────────────

export const iterationDrop: BarDatum[] = [
  { label: 'Gemini', value: 65.0, detail: '90.0% → 25.0%' },
  { label: 'GPT', value: 19.5, detail: '29.6% → 10.2%' },
  { label: 'Claude', value: 18.3, detail: '100.0% → 81.7%' },
];

export const techByCondition: { dimension: string; cs: string; fi: string; p: string }[] = [
  { dimension: 'Canvas 2D', cs: '74.7%', fi: '39.1%', p: '< 0.0001' },
  { dimension: 'SVG', cs: '3.4%', fi: '12.3%', p: '0.002' },
  { dimension: 'WebGL', cs: '0.0%', fi: '3.4%', p: '0.015' },
  { dimension: 'Web Audio', cs: '8.0%', fi: '29.6%', p: '< 0.0001' },
  { dimension: 'Three.js', cs: '0.0%', fi: '0.6%', p: '0.323 (n.s.)' },
  { dimension: 'Keyboard', cs: '24.1%', fi: '19.6%', p: '0.297 (n.s.)' },
  { dimension: 'Mouse', cs: '55.7%', fi: '58.7%', p: '0.580 (n.s.)' },
];

// ─── Section 04: Title Fixation ──────────────────────────

export const titleEntropyByCell: { cell: string; claude: number; gpt: number; gemini: number }[] = [
  { cell: 'Control-Sterile', claude: 0.643, gpt: 0.909, gemini: 0.911 },
  { cell: 'Forced-Iteration', claude: 0.863, gpt: 0.932, gemini: 1.000 },
];

export const topTitlesClaude: BarDatum[] = [
  { label: 'Drift', value: 22, detail: 'Control-Sterile' },
  { label: 'Erosion', value: 6, detail: 'Forced-Iteration' },
  { label: 'Watershed', value: 5, detail: 'Forced-Iteration' },
  { label: 'Substrate', value: 4, detail: 'Forced-Iteration' },
];

export const topTitlesGPT: BarDatum[] = [
  { label: 'Signal Garden', value: 6, detail: 'Control-Sterile' },
  { label: 'Back-and-Forth', value: 6, detail: 'Forced-Iteration' },
];

export const topTitlesGemini: BarDatum[] = [
  { label: 'Neon Swarm', value: 4, detail: 'Control-Sterile' },
];

// ─── Section 05: LOC by Cell ─────────────────────────────

export const locByCell: BarDatum[] = [
  { label: 'GPT / CS', value: 972, detail: 'median 971, SD 265' },
  { label: 'GPT / FI', value: 774, detail: 'median 799, SD 281' },
  { label: 'Claude / FI', value: 398, detail: 'median 402, SD 73' },
  { label: 'Claude / CS', value: 360, detail: 'median 353, SD 92' },
  { label: 'Gemini / FI', value: 265, detail: 'median 254, SD 85' },
  { label: 'Gemini / CS', value: 184, detail: 'median 175, SD 64' },
];

// ─── Section 06: Background Colors ───────────────────────

export const darkBgByCondition: ProportionSegment[] = [
  { label: 'Dark', value: 99.4, color: '#8a8a9e' },
  { label: 'Other', value: 0.6, color: '#2a2a3e' },
];

export const darkBgByConditionFI: ProportionSegment[] = [
  { label: 'Dark', value: 82.7, color: '#8a8a9e' },
  { label: 'Light', value: 12.0, color: '#6a6a7e' },
  { label: 'Other', value: 5.3, color: '#2a2a3e' },
];

export const bgHexFindings: BarDatum[] = [
  { label: 'Gemini #050510', value: 51.7, detail: '31/60 sterile exhibits' },
  { label: 'Claude #0a0a12', value: 55.0, detail: '33/60 sterile exhibits' },
  { label: 'GPT CSS vars', value: 100.0, detail: 'all GPT use custom properties' },
];
