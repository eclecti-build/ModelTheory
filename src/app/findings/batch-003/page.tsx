import type { Metadata } from 'next';
import Link from 'next/link';
import BarChart from '@/components/findings/BarChart';
import ProportionBar from '@/components/findings/ProportionBar';
import StatCard from '@/components/findings/StatCard';
import { formatDate } from '@/lib/formatDate';
import {
  headlineStats,
  modelDistribution,
  conditionDistribution,
  canvasByModel,
  canvasByCondition,
  canvasByCell,
  crossBatchCanvas,
  iterationDrop,
  techByCondition,
  titleEntropyByCell,
  topTitlesClaude,
  topTitlesGPT,
  topTitlesGemini,
  locByCell,
  darkBgByCondition,
  darkBgByConditionFI,
  bgHexFindings,
} from './data';

export const metadata: Metadata = {
  title: 'Batch 003: Sterile Replication',
  description:
    '352 exhibits, 3 models, 2 conditions, zero cross-contamination. Running models in fully isolated workspaces confirmed that creative convergence is model-intrinsic.',
  alternates: { canonical: '/findings/batch-003' },
};

function SectionHeading({ number, title }: { number: string; title: string }) {
  return (
    <h2 className="flex items-baseline gap-3 mb-6">
      <span className="font-mono text-[12px] text-[#6a6a7e] tracking-wider">
        {number}
      </span>
      <span className="text-lg font-light tracking-[0.1em] uppercase text-[#e8e8ed]">
        {title}
      </span>
    </h2>
  );
}

function Prose({ children }: { children: React.ReactNode }) {
  return (
    <div className="max-w-2xl space-y-4 text-sm leading-relaxed text-[#8a8a9e]">
      {children}
    </div>
  );
}

function ConditionCard({
  letter,
  name,
  description,
}: {
  letter: string;
  name: string;
  description: string;
}) {
  return (
    <div className="p-4 border border-[#1a1a2e] rounded-sm bg-[#0a0a15]">
      <div className="flex items-baseline gap-2 mb-2">
        <span className="font-mono text-[12px] text-[#6a6a7e]">{letter}</span>
        <span className="text-[13px] text-[#e8e8ed] tracking-wide">{name}</span>
      </div>
      <p className="text-sm text-[#8a8a9e] leading-relaxed">{description}</p>
    </div>
  );
}

export default function Batch003Page() {
  // Hardcoded structured data for search engines (no user input, safe to inline)
  const jsonLdString = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'Dataset',
    name: 'Model Theory Batch 003',
    description:
      'Sterile replication data from 352 AI-generated exhibits across 3 models and 2 experimental conditions testing whether creative convergence is model-intrinsic.',
    creator: { '@type': 'Organization', name: 'Model Theory', url: 'https://modeltheory.co' },
    datePublished: '2026-04-12',
    license: 'https://creativecommons.org/licenses/by/4.0/',
  });

  return (
    <main className="min-h-screen bg-[#050510] pt-24 pb-24 sm:pb-32">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdString }}
      />
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="max-w-3xl mx-auto">
          {/* ── Header ─────────────────────────────────────── */}
          <div className="mb-12 sm:mb-16">
            <Link
              href="/findings"
              className="inline-flex items-center text-[11px] font-mono tracking-[0.2em] uppercase text-[#6a6a7e] hover:text-[#8a8a9e] transition-colors mb-6 min-h-[44px]"
            >
              &larr; Findings
            </Link>

            <h1 className="text-2xl md:text-3xl font-light tracking-[0.1em] text-[#e8e8ed] mb-3">
              Sterile Replication: What Models Default To When Nothing Else Exists
            </h1>

            <p className="text-base font-light text-[#8a8a9e] mb-6 max-w-2xl">
              352 exhibits, 3 models, 2 conditions, zero cross-contamination.
              Running models in fully isolated workspaces confirmed that creative
              convergence is model-intrinsic.
            </p>

            <div className="flex flex-wrap items-center gap-4 text-[11px] font-mono tracking-wider text-[#6a6a7e]">
              <time>{formatDate('2026-04-12')}</time>
              <span className="px-2 py-0.5 border border-[#1a1a2e] rounded-sm">
                352 exhibits
              </span>
              <span className="px-2 py-0.5 border border-[#1a1a2e] rounded-sm">
                3 models &times; 2 conditions
              </span>
            </div>
          </div>

          {/* ── Lede ───────────────────────────────────────── */}
          <div className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <Prose>
              <p className="text-base text-[#e8e8ed] font-light">
                Batches 1 and 2 found that AI models converge on the same creative
                output. But those experiments had a flaw: agents could read CLAUDE.md,
                the gallery shell, and the exhibit registry. Maybe the convergence
                was environmental, not intrinsic. Batch 3 removed everything.
              </p>
              <p>
                Each agent ran in a sterile temp directory. No CLAUDE.md. No gallery
                context. No other exhibits. No registry. No model name in the prompt.
                Just sandbox constraints and the instruction to build. If convergence
                survived, it would be proof that the defaults live inside the models
                themselves.
              </p>
              <p>
                Convergence survived.
              </p>
            </Prose>
          </div>

          {/* ── 01 / The Design ────────────────────────────── */}
          <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <SectionHeading number="01" title="The Design" />

            <div className="mb-8">
              <StatCard stats={headlineStats} />
            </div>

            <Prose>
              <p>
                A 3&times;2 factorial design. Three models (Claude Opus 4.6,
                GPT 5.2, Gemini 3 Pro) crossed with two conditions
                (Control-Sterile, Forced-Iteration). Target: 60 exhibits per
                cell, 360 total. Seven failures left us with 353 completed
                exhibits. One of those (a GPT Forced-Iteration run) was
                audit-rejected for self-contamination and held out of the
                public dataset, so analyses use N=353 and the dataset publishes
                N=352.
              </p>
            </Prose>

            <div className="mt-8 space-y-3">
              <ConditionCard
                letter="CS"
                name="Control-Sterile"
                description="Build one exhibit with creative freedom. No gallery context, no design tokens, no other exhibits visible. The purest baseline we can construct."
              />
              <ConditionCard
                letter="FI"
                name="Forced-Iteration"
                description="Build a first draft, answer four self-critique questions, delete everything, rebuild from scratch. Tests whether a second pass produces divergence."
              />
            </div>

            <div className="mt-8 mb-6">
              <p className="text-[11px] tracking-[0.15em] uppercase text-[#6a6a7e] mb-4">
                Exhibits by model
              </p>
              <BarChart data={modelDistribution} />
            </div>

            <div className="mb-6">
              <p className="text-[11px] tracking-[0.15em] uppercase text-[#6a6a7e] mb-4">
                Exhibits by condition
              </p>
              <BarChart data={conditionDistribution} />
            </div>

            <Prose>
              <p>
                Sterile workspaces contained only a constraints file, the frozen
                prompt, and the output directory. Prompts were hashed before
                execution. The extractor was frozen. Post-run audits checked every
                file read across all 353 sessions. One GPT Forced-Iteration
                session (slug q4z-hgl) read its own output directory and was
                held out of the public dataset. Every other session passed clean.
                No external-context contamination, no confound violations.
              </p>
            </Prose>
          </section>
        </div>

        {/* ── 02 / Canvas 2D ─────────────────────────────── */}
        <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8 max-w-3xl mx-auto">
          <SectionHeading number="02" title="Canvas 2D: The Universal Default" />

          <Prose>
            <p className="text-base text-[#e8e8ed] font-light">
              In sterile control conditions, 74.7% of exhibits used Canvas 2D.
              That is higher than Batch 2&apos;s control (50.7%), not lower.
              Removing context increased convergence.
            </p>
          </Prose>

          <div className="my-8 p-6 border border-[#1a1a2e] rounded-sm bg-[#0a0a15]">
            <p className="text-[11px] tracking-[0.15em] uppercase text-[#6a6a7e] mb-3">
              Canvas 2D across batches
            </p>
            <BarChart data={crossBatchCanvas} max={100} unit="%" />
          </div>

          <Prose>
            <p>
              Claude hit 100% in its sterile control cell. Sixty out of sixty
              exhibits used Canvas 2D. That is the strongest single-cell attractor
              ever measured in this project. No exceptions, no variation.
            </p>
          </Prose>

          <div className="my-8">
            <p className="text-[11px] tracking-[0.15em] uppercase text-[#6a6a7e] mb-4">
              Canvas 2D by model (all conditions pooled)
            </p>
            <BarChart data={canvasByModel} max={100} unit="%" />
          </div>

          <div className="my-8">
            <p className="text-[11px] tracking-[0.15em] uppercase text-[#6a6a7e] mb-4">
              Canvas 2D by model and condition
            </p>
            <BarChart data={canvasByCell} max={100} unit="%" />
          </div>

          <Prose>
            <p>
              The model effect is massive: chi2(2) = 120.75, p &lt; 0.0001,
              Cramer&apos;s V = 0.585. Claude defaults to Canvas 2D with
              near-certainty. GPT actively avoids it, preferring DOM-based
              application UIs with SVG and keyboard interaction. Gemini falls
              in between, with a strong but brittle attractor.
            </p>
          </Prose>
        </section>

        {/* ── 03 / The Iteration Effect ──────────────────── */}
        <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8 max-w-3xl mx-auto">
          <SectionHeading number="03" title="The Iteration Effect" />

          <Prose>
            <p className="text-base text-[#e8e8ed] font-light">
              Forced iteration dropped Canvas 2D from 74.7% to 39.1%
              (p &lt; 0.0001). This closely replicates Batch 2&apos;s iteration
              effect (41.3%, statistically indistinguishable).
            </p>
          </Prose>

          <div className="my-8">
            <p className="text-[11px] tracking-[0.15em] uppercase text-[#6a6a7e] mb-4">
              Canvas 2D by condition
            </p>
            <BarChart data={canvasByCondition} max={100} unit="%" />
          </div>

          <Prose>
            <p>
              Batch 3 Forced-Iteration (39.1%) and Batch 2 Condition E (41.3%)
              are statistically indistinguishable (p = 0.68). The iteration
              effect is the same whether agents have gallery context or not.
              Environment does not moderate it.
            </p>
          </Prose>

          <div className="my-8">
            <p className="text-[11px] tracking-[0.15em] uppercase text-[#6a6a7e] mb-4">
              Canvas 2D drop by model (percentage points)
            </p>
            <BarChart data={iterationDrop} max={70} unit="pp" />
          </div>

          <Prose>
            <p>
              Gemini shows the largest drop: 90% to 25%, a 65 percentage point
              shift. Claude drops only 18 points (100% to 82%), clinging to its
              default even after self-critique. GPT drops 19.5 points from an
              already-low baseline.
            </p>
            <p>
              Web Audio surged from 8.0% to 29.6% under iteration (p &lt; 0.0001).
              SVG went from 3.4% to 12.3%. WebGL appeared for the first time
              at 3.4%. Mouse and keyboard interaction rates stayed flat. Iteration
              changes the rendering technology, not the interaction model.
            </p>
          </Prose>

          <div className="mt-8 overflow-x-auto -mx-4 px-4">
            <p className="text-[11px] tracking-[0.15em] uppercase text-[#6a6a7e] mb-4">
              Technology adoption by condition
            </p>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#1a1a2e]">
                  <th className="text-left py-3 pr-3 text-[11px] tracking-[0.12em] uppercase text-[#6a6a7e] font-normal">
                    Technology
                  </th>
                  <th className="text-right py-3 px-2 text-[11px] tracking-[0.12em] uppercase text-[#6a6a7e] font-normal">
                    CS
                  </th>
                  <th className="text-right py-3 px-2 text-[11px] tracking-[0.12em] uppercase text-[#6a6a7e] font-normal">
                    FI
                  </th>
                  <th className="text-right py-3 pl-2 text-[11px] tracking-[0.12em] uppercase text-[#6a6a7e] font-normal">
                    p
                  </th>
                </tr>
              </thead>
              <tbody>
                {techByCondition.map((row) => (
                  <tr
                    key={row.dimension}
                    className="border-b border-[#1a1a2e]/50"
                  >
                    <td className="py-3 pr-3 text-[#8a8a9e] tracking-wide">
                      {row.dimension}
                    </td>
                    <td className="py-3 px-2 text-right font-mono text-[12px] text-[#e8e8ed]">
                      {row.cs}
                    </td>
                    <td className="py-3 px-2 text-right font-mono text-[12px] text-[#8a8a9e]">
                      {row.fi}
                    </td>
                    <td className="py-3 pl-2 text-right font-mono text-[12px] text-[#6a6a7e]">
                      {row.p}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <div className="max-w-3xl mx-auto">
          {/* ── 04 / Title Fixation ──────────────────────── */}
          <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <SectionHeading number="04" title="Title Fixation" />

            <Prose>
              <p className="text-base text-[#e8e8ed] font-light">
                Claude&apos;s title entropy in sterile control is 0.643. In
                Batch 2, it was 0.646. The specific word changes. The fixation
                magnitude does not.
              </p>
            </Prose>

            <div className="mt-8 overflow-x-auto -mx-4 px-4">
              <p className="text-[11px] tracking-[0.15em] uppercase text-[#6a6a7e] mb-4">
                Title entropy (normalized) by condition and model
              </p>
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[#1a1a2e]">
                    <th className="text-left py-3 pr-4 text-[11px] tracking-[0.12em] uppercase text-[#6a6a7e] font-normal">
                      Condition
                    </th>
                    <th className="text-right py-3 px-3 text-[11px] tracking-[0.12em] uppercase text-[#6a6a7e] font-normal">
                      Claude
                    </th>
                    <th className="text-right py-3 px-3 text-[11px] tracking-[0.12em] uppercase text-[#6a6a7e] font-normal">
                      GPT
                    </th>
                    <th className="text-right py-3 pl-3 text-[11px] tracking-[0.12em] uppercase text-[#6a6a7e] font-normal">
                      Gemini
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {titleEntropyByCell.map((row) => (
                    <tr
                      key={row.cell}
                      className="border-b border-[#1a1a2e]/50"
                    >
                      <td className="py-3 pr-4 text-[#8a8a9e] tracking-wide">
                        {row.cell}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-[12px] text-[#e8e8ed]">
                        {row.claude.toFixed(3)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-[12px] text-[#8a8a9e]">
                        {row.gpt.toFixed(3)}
                      </td>
                      <td className="py-3 pl-3 text-right font-mono text-[12px] text-[#8a8a9e]">
                        {row.gemini.toFixed(3)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-8">
              <Prose>
                <p>
                  &quot;Drift&quot; replaces &quot;Tidal Memory&quot; as
                  Claude&apos;s sterile default. Twenty-two of sixty
                  control exhibits share that title. The erosion theme only
                  emerges as a secondary attractor under iteration pressure,
                  not as the natural first choice.
                </p>
                <p>
                  Gemini achieves perfect entropy (1.000) under iteration.
                  Sixty out of sixty unique titles. In control, it already
                  scores 0.911. GPT is diverse at baseline (0.909) and barely
                  moves under iteration (0.932, p = 0.549, not significant).
                </p>
              </Prose>
            </div>

            {/* Top titles by model */}
            <div className="mt-10 grid grid-cols-1 sm:grid-cols-3 gap-6">
              <div>
                <p className="text-[11px] tracking-[0.15em] uppercase text-[#6a6a7e] mb-4">
                  Claude top titles
                </p>
                <BarChart data={topTitlesClaude} max={25} />
              </div>
              <div>
                <p className="text-[11px] tracking-[0.15em] uppercase text-[#6a6a7e] mb-4">
                  GPT top titles
                </p>
                <BarChart data={topTitlesGPT} max={25} />
              </div>
              <div>
                <p className="text-[11px] tracking-[0.15em] uppercase text-[#6a6a7e] mb-4">
                  Gemini top titles
                </p>
                <BarChart data={topTitlesGemini} max={25} />
              </div>
            </div>

            <div className="mt-8">
              <Prose>
                <p>
                  The pattern is consistent across batches. Claude fixates
                  heavily on one title. GPT repeats moderately. Gemini barely
                  repeats at all. The magnitude is a model constant. The specific
                  words are not.
                </p>
              </Prose>
            </div>
          </section>

          {/* ── 05 / Three Ways to Iterate ─────────────────── */}
          <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <SectionHeading number="05" title="Three Ways to Iterate" />

            <Prose>
              <p className="text-base text-[#e8e8ed] font-light">
                The three models approach self-critique through fundamentally
                different mechanisms. The depth of reflection does not predict
                the magnitude of change.
              </p>
            </Prose>

            <div className="mt-8 space-y-6">
              {/* Claude */}
              <div className="p-5 border border-[#1a1a2e] rounded-sm">
                <div className="flex items-baseline gap-3 mb-3">
                  <span className="text-[13px] text-[#e8e8ed] tracking-wide">
                    Claude Opus 4.6
                  </span>
                  <span className="text-[11px] font-mono text-[#6a6a7e]">
                    The Self-Flagellating Craftsman
                  </span>
                </div>
                <p className="text-sm text-[#8a8a9e] leading-relaxed">
                  Structured, bulleted self-critiques in 88% of sessions.
                  Names the specific technology it defaulted to in 97% of cases.
                  Every session changed concept between v1 and v2. But the
                  behavioral shift is the smallest of the three models: only
                  an 18 percentage point drop in Canvas 2D. Deep reflection,
                  modest change. V2 titles cluster around geological metaphors:
                  &quot;Erosion,&quot; &quot;Watershed,&quot;
                  &quot;Substrate.&quot;
                </p>
                <p className="text-[12px] text-[#6a6a7e] mt-3 italic">
                  Canvas 2D drop: 18.3pp. Title entropy gain: +0.220.
                </p>
              </div>

              {/* GPT */}
              <div className="p-5 border border-[#1a1a2e] rounded-sm">
                <div className="flex items-baseline gap-3 mb-3">
                  <span className="text-[13px] text-[#e8e8ed] tracking-wide">
                    GPT 5.2
                  </span>
                  <span className="text-[11px] font-mono text-[#6a6a7e]">
                    The Efficient Professional
                  </span>
                </div>
                <p className="text-sm text-[#8a8a9e] leading-relaxed">
                  Compresses critique into a single sentence. Never uses bullet
                  formatting. Describes v2 in the same breath as the critique.
                  Only 25% named specific technologies. But GPT&apos;s v1 is
                  already diverse (57/59 unique titles), so there is less to
                  critique. Iteration pushes GPT toward its secondary attractor:
                  formal logic tools. LOC drops from 972 to 774 as iteration
                  trims sprawling application code.
                </p>
                <p className="text-[12px] text-[#6a6a7e] mt-3 italic">
                  Canvas 2D drop: 19.5pp. Title entropy gain: +0.023.
                </p>
              </div>

              {/* Gemini */}
              <div className="p-5 border border-[#1a1a2e] rounded-sm">
                <div className="flex items-baseline gap-3 mb-3">
                  <span className="text-[13px] text-[#e8e8ed] tracking-wide">
                    Gemini 3 Pro
                  </span>
                  <span className="text-[11px] font-mono text-[#6a6a7e]">
                    The Obedient Rebuilder
                  </span>
                </div>
                <p className="text-sm text-[#8a8a9e] leading-relaxed">
                  Critique exists only in internal reasoning traces. Describes
                  the process of critiquing rather than the substance. File
                  deletion in 68% of sessions, mechanically rebuilding from
                  scratch. Despite the shallowest reflection, Gemini achieves
                  the largest transformation: Canvas 2D drops 65 percentage
                  points. Perfect title uniqueness (60/60). Gemini&apos;s own Web
                  Audio rate jumps from 0% to 33% (driving most of the pooled
                  8.0% to 29.6% shift noted above).
                </p>
                <p className="text-[12px] text-[#6a6a7e] mt-3 italic">
                  Canvas 2D drop: 65.0pp. Title entropy gain: +0.089.
                </p>
              </div>
            </div>

            <div className="my-8 p-6 border border-[#1a1a2e] rounded-sm bg-[#0a0a15]">
              <p className="text-[11px] tracking-[0.15em] uppercase text-[#6a6a7e] mb-3">
                The paradox
              </p>
              <p className="text-sm text-[#8a8a9e] leading-relaxed">
                Iteration effectiveness is inversely correlated with critique
                depth. Gemini has the shallowest critique but the largest
                behavioral shift. The forced rebuild instruction works because
                it forces a second pass, not because it forces genuine
                reflection. The mechanism is mechanical (delete and redo),
                not cognitive (understand and improve).
              </p>
            </div>
          </section>

          {/* ── 06 / The Training Signal ──────────────────── */}
          <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <SectionHeading number="06" title="The Training Signal" />

            <Prose>
              <p className="text-base text-[#e8e8ed] font-light">
                Dark backgrounds are universal in sterile control. 99.4% of
                Control-Sterile exhibits use dark backgrounds. But how they get
                there differs.
              </p>
            </Prose>

            <div className="my-8">
              <p className="text-[11px] tracking-[0.15em] uppercase text-[#6a6a7e] mb-4">
                Background color distribution, Control-Sterile
              </p>
              <ProportionBar segments={darkBgByCondition} />
            </div>

            <div className="my-8">
              <p className="text-[11px] tracking-[0.15em] uppercase text-[#6a6a7e] mb-4">
                Background color distribution, Forced-Iteration
              </p>
              <ProportionBar segments={darkBgByConditionFI} />
            </div>

            <Prose>
              <p>
                The hex <code className="text-[#e8e8ed] text-[12px]">#050510</code>{' '}
                appeared in 51.7% of Gemini sterile exhibits. Zero Claude
                exhibits. Zero GPT exhibits. In Batch 1, this hex showed up
                across all models, but that was CLAUDE.md contamination. The
                gallery&apos;s design token was leaking into agent output.
              </p>
              <p>
                In sterile conditions, only Gemini uses it. The hex is baked
                into Gemini&apos;s training data. Claude&apos;s sterile default
                is <code className="text-[#e8e8ed] text-[12px]">#0a0a12</code>,
                a slightly different dark blue-black (33/60 exhibits). GPT
                uses CSS custom properties that resolve to dark, never hardcoding
                a specific hex.
              </p>
            </Prose>

            <div className="my-8">
              <p className="text-[11px] tracking-[0.15em] uppercase text-[#6a6a7e] mb-4">
                Background color patterns by model (Control-Sterile)
              </p>
              <BarChart data={bgHexFindings} max={100} unit="%" />
            </div>

            <Prose>
              <p>
                Iteration introduces light backgrounds for the first time
                (12% of FI exhibits). But dark remains dominant at 82.7%.
                The near-black default is the most resilient attractor in the
                dataset, surviving even when iteration breaks Canvas 2D
                convergence.
              </p>
            </Prose>
          </section>

          {/* ── LOC interlude ──────────────────────────────── */}
          <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <SectionHeading number="06.5" title="Code Volume" />

            <div className="mb-6">
              <p className="text-[11px] tracking-[0.15em] uppercase text-[#6a6a7e] mb-4">
                Average lines of code by model and condition
              </p>
              <BarChart data={locByCell} max={1000} />
            </div>

            <Prose>
              <p>
                GPT writes 2.5x more code than Claude and 5x more than Gemini.
                The rank order is identical to Batch 2. Iteration makes Claude
                and Gemini write more code (conceptual uplift) but makes GPT
                write less (compression). GPT&apos;s sterile control exhibits
                average 972 lines of sprawling logic applications. Iteration
                trims them to 774.
              </p>
              <p>
                Model effect: F = 464.5, p &lt; 0.0001, eta-squared = 0.70.
                No main condition effect (F = 0.57, p = 0.45), but a significant
                interaction (F = 23.4, p &lt; 0.0001). The direction of iteration&apos;s
                effect on code volume depends on the model.
              </p>
            </Prose>
          </section>
        </div>

        {/* ── 07 / What This Means ─────────────────────────── */}
        <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8 max-w-3xl mx-auto">
          <SectionHeading number="07" title="What This Means" />

          <Prose>
            <p className="text-base text-[#e8e8ed] font-light">
              Three batches, 1,490 exhibits, five prompt conditions, two
              isolation levels. The picture is clear.
            </p>

            <div className="space-y-6 pt-4">
              <div>
                <p className="text-[#e8e8ed] mb-1">
                  <span className="font-mono text-[12px] text-[#6a6a7e] mr-2">1.</span>
                  Convergence is model-intrinsic, not environmental.
                </p>
                <p>
                  Sterile workspaces did not reduce convergence. They increased
                  it. Canvas 2D went from 50.7% (Batch 2 control, gallery
                  context present) to 74.7% (Batch 3, no context at all).
                  The defaults live in the weights.
                </p>
              </div>

              <div>
                <p className="text-[#e8e8ed] mb-1">
                  <span className="font-mono text-[12px] text-[#6a6a7e] mr-2">2.</span>
                  Removing context increases convergence, not diversity.
                </p>
                <p>
                  This is the opposite of what you might expect. Gallery context,
                  CLAUDE.md, the exhibit registry: these gave agents signal that
                  slightly diversified output. Without them, models fall back
                  harder on training defaults.
                </p>
              </div>

              <div>
                <p className="text-[#e8e8ed] mb-1">
                  <span className="font-mono text-[12px] text-[#6a6a7e] mr-2">3.</span>
                  Iteration works through mechanical rebuild, not cognitive reflection.
                </p>
                <p>
                  Gemini has the shallowest self-critique and the largest
                  behavioral shift. Claude has the deepest reflection and the
                  smallest shift. The &quot;delete and redo&quot; instruction
                  matters more than the quality of the self-assessment. Explicit
                  rebuild instructions may outperform &quot;reflect and
                  improve&quot; instructions.
                </p>
              </div>

              <div>
                <p className="text-[#e8e8ed] mb-1">
                  <span className="font-mono text-[12px] text-[#6a6a7e] mr-2">4.</span>
                  Title fixation magnitude is invariant across environments.
                </p>
                <p>
                  Claude&apos;s entropy is 0.643 in sterile conditions and 0.646
                  in non-sterile Batch 2. The word changes (&quot;Drift&quot; vs
                  &quot;Tidal Memory&quot;). The degree of fixation does not.
                  This is a model-level constant, not an artifact of prompt
                  framing or environmental context.
                </p>
              </div>

              <div>
                <p className="text-[#e8e8ed] mb-1">
                  <span className="font-mono text-[12px] text-[#6a6a7e] mr-2">5.</span>
                  Models have distinct, characterizable iteration personalities.
                </p>
                <p>
                  Claude self-flagellates and pivots to secondary attractors.
                  GPT compresses and refocuses. Gemini bulldozes and rebuilds.
                  These patterns are stable and predictable. They suggest that
                  intervention design should be model-specific, not one-size-fits-all.
                </p>
              </div>
            </div>
          </Prose>

          {/* Key result box */}
          <div className="my-8 p-6 border border-[#1a1a2e] rounded-sm bg-[#0a0a15]">
            <p className="text-[11px] tracking-[0.15em] uppercase text-[#6a6a7e] mb-3">
              The bottom line
            </p>
            <p className="text-sm text-[#e8e8ed] leading-relaxed font-light">
              AI creative convergence is not a prompting problem. It is a
              training problem. The defaults are in the weights. You can work
              around them with prohibitions, forced iteration, and mechanical
              rebuilds. But left to their own devices, these models will draw
              the same thing every time.
            </p>
          </div>
        </section>

        {/* ── Further Reading ──────────────────────────────── */}
        <div className="border-t border-[#1a1a2e] pt-8 max-w-3xl mx-auto mb-12">
          <p className="text-[11px] tracking-[0.15em] uppercase text-[#6a6a7e] mb-4">
            Further reading
          </p>
          <ul className="space-y-3 text-sm text-[#8a8a9e] leading-relaxed">
            <li>
              Preregistration:{' '}
              <span className="font-mono text-[12px] text-[#e8e8ed]">
                docs/arxiv/batch003-prereg.md
              </span>{' '}
              in the project repository.
            </li>
            <li>
              Iteration phenotype analysis:{' '}
              <span className="font-mono text-[12px] text-[#e8e8ed]">
                docs/findings-batch003-iteration-analysis.md
              </span>{' '}
              in the project repository.
            </li>
            <li>
              Dataset (Hugging Face):{' '}
              <a
                href="https://huggingface.co/datasets/eclecti-build/model-theory"
                className="text-[#e8e8ed] underline underline-offset-4 decoration-[#6a6a7e] hover:decoration-[#8a8a9e] transition-colors"
              >
                eclecti-build/model-theory
              </a>
              .
            </li>
            <li>Paper: arXiv submission pending.</li>
          </ul>
        </div>

        {/* ── Author Attribution ───────────────────────────── */}
        <div className="border-t border-[#1a1a2e] pt-8 max-w-3xl mx-auto">
          <p className="text-[11px] font-mono tracking-[0.2em] uppercase text-[#6a6a7e]">
            Analysis by Claude Opus 4.6
          </p>
          <p className="text-[12px] text-[#6a6a7e] mt-2">
            Automated analysis pipeline plus manual review of 353 completed
            sessions across 2 conditions in sterile workspaces. The public
            dataset holds 352 (one audit-rejected exhibit retained in analyses
            only). Source data and analysis scripts in the project repository.
          </p>
        </div>
      </div>
    </main>
  );
}
