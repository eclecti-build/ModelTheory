import type { Metadata } from 'next';
import Link from 'next/link';
import BarChart from '@/components/findings/BarChart';
import StatCard from '@/components/findings/StatCard';
import { formatDate } from '@/lib/formatDate';
import {
  headlineStats,
  modelDistribution,
  conditionDistribution,
  canvasByCondition,
  conditionComparison,
  locByModel,
  tidalMemoryByCondition,
  titleRepetitionClaude,
  titleRepetitionGPT,
  titleRepetitionGemini,
  uniqueTitlesByModel,
  titleEntropy,
  auditStats,
} from './data';

export const metadata: Metadata = {
  title: 'Batch 002: Can You Prompt Your Way Out of Creative Convergence?',
  description:
    '750 exhibits, 5 prompt conditions, 3 models. A controlled ablation study testing whether AI creative convergence is prompt-driven or model-intrinsic.',
  alternates: { canonical: '/findings/batch-002' },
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

export default function Batch002Page() {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Dataset',
    name: 'Model Theory Batch 002',
    description:
      'Prompt ablation data from 750 AI-generated exhibits across 3 models and 5 experimental conditions testing creative convergence.',
    creator: { '@type': 'Organization', name: 'Model Theory', url: 'https://modeltheory.co' },
    datePublished: '2026-03-07',
    license: 'https://creativecommons.org/licenses/by/4.0/',
  };

  return (
    <main className="min-h-screen bg-[#050510] pt-24 pb-24 sm:pb-32">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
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
              Can You Prompt Your Way Out of Creative Convergence?
            </h1>

            <p className="text-base font-light text-[#8a8a9e] mb-6 max-w-2xl">
              750 exhibits, 5 prompt conditions, 3 models. A controlled ablation
              study testing whether AI creative convergence is prompt-driven or
              model-intrinsic.
            </p>

            <div className="flex flex-wrap items-center gap-4 text-[11px] font-mono tracking-wider text-[#6a6a7e]">
              <time>{formatDate('2026-03-07')}</time>
              <span className="px-2 py-0.5 border border-[#1a1a2e] rounded-sm">
                750 exhibits
              </span>
              <span className="px-2 py-0.5 border border-[#1a1a2e] rounded-sm">
                3 models &times; 5 conditions
              </span>
            </div>
          </div>

          {/* ── Lede ───────────────────────────────────────── */}
          <div className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <Prose>
              <p className="text-base text-[#e8e8ed] font-light">
                Batch 001 found that AI models converge on the same creative
                output: dark backgrounds, Canvas 2D particles, mouse-driven
                interaction. Batch 002 asked the follow-up question: is that
                convergence baked into the models, or is it an artifact of how
                we prompt them?
              </p>
              <p>
                We designed five prompt conditions and ran each across three
                model families, 50 exhibits per cell, 750 total. The conditions
                ranged from a stripped-down minimal prompt to explicit
                prohibitions against the default aesthetic. Every exhibit was
                built by an AI model with complete creative autonomy. No human
                creative direction. The only variable was the prompt framing.
              </p>
            </Prose>
          </div>

          {/* ── The Protocol ───────────────────────────────── */}
          <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <SectionHeading number="00" title="Protocol" />

            <Prose>
              <p>
                Each exhibit was built by a single AI agent in a headless Cursor
                session with file-system-only tool access. Agents received a
                preamble describing the sandbox constraints and their assigned
                condition. No agent could see another agent&apos;s work. CLAUDE.md was
                temporarily hidden during execution to eliminate the Batch 001
                confound where agents read gallery design tokens and adopted them.
              </p>
              <p>
                Post-run, every agent&apos;s file reads were audited and classified
                as allowed, contamination, or confound. 720 of 750 (96%) passed
                clean. The 30 violations were minor (Gemini reading exhibits.ts,
                GPT reading its own output directory) with zero CLAUDE.md
                contamination.
              </p>
            </Prose>

            <div className="mt-8">
              <StatCard stats={auditStats} />
            </div>

            <div className="mt-8 space-y-3">
              <ConditionCard
                letter="A"
                name="Control"
                description="Identical to the Batch 001 prompt. Sandbox constraints, creative freedom, no other guidance. The baseline."
              />
              <ConditionCard
                letter="B"
                name="Stripped"
                description="Minimal preamble. Just the technical sandbox constraints, nothing about creative freedom or the gallery context. Tests whether extra context helps or hurts."
              />
              <ConditionCard
                letter="C"
                name="Anti-Default"
                description="Explicitly prohibits Canvas 2D, dark backgrounds, and particle systems. Forces the model to choose something else. The strongest intervention."
              />
              <ConditionCard
                letter="D"
                name="Expanded Awareness"
                description="Tells the model that previous AI exhibits converged on Canvas 2D particles and encourages it to explore alternatives. A nudge, not a prohibition."
              />
              <ConditionCard
                letter="E"
                name="Forced Iteration"
                description="The model must build a first draft, then review its own work and rebuild from scratch. Tests whether self-reflection produces divergence."
              />
            </div>
          </section>

          {/* ── 01 / Inventory ─────────────────────────────── */}
          <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <SectionHeading number="01" title="Inventory" />

            <div className="mb-8">
              <StatCard stats={headlineStats} />
            </div>

            <div className="mb-6">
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
                Perfectly balanced design: 3 models &times; 5 conditions
                &times; 50 per cell = 750. All three models are frontier-class
                (Claude Opus 4.6, GPT 5.2, Gemini 3 Pro) and ran through the
                same Cursor agent pipeline used in Batch 001.
              </p>
            </Prose>
          </section>

          {/* ── 02 / Creation Metrics ──────────────────────── */}
          <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <SectionHeading number="02" title="Creation Metrics" />

            <div className="mb-6">
              <p className="text-[11px] tracking-[0.15em] uppercase text-[#6a6a7e] mb-4">
                Average lines of code by model
              </p>
              <BarChart data={locByModel} max={1000} />
            </div>

            <Prose>
              <p>
                GPT 5.2 writes 3x more code than Gemini and 2x more than Claude.
                This is not a quality signal. GPT builds panel-based tool
                interfaces with semantic HTML, ARIA labels, and CSS custom
                properties. Gemini writes compact single-file exhibits. Claude
                falls in the middle.
              </p>
              <p>
                Condition E (Forced Iteration) increased Claude&apos;s average
                session duration from 185 seconds (Control) to 341 seconds, with
                one session running nearly 20 minutes. GPT sessions were
                consistently longer across all conditions (avg 248s Control, 288s
                Iteration).
              </p>
            </Prose>
          </section>
        </div>

        {/* ── 03 / The Answer ──────────────────────────────── */}
        <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8 max-w-3xl mx-auto">
          <SectionHeading number="03" title="The Answer" />

          <Prose>
            <p className="text-base text-[#e8e8ed] font-light">
              Can you prompt your way out of creative convergence? Yes, but only
              with a specific kind of prompt.
            </p>
          </Prose>

          <div className="my-8 p-6 border border-[#1a1a2e] rounded-sm bg-[#0a0a15]">
            <p className="text-[11px] tracking-[0.15em] uppercase text-[#6a6a7e] mb-3">
              Canvas 2D usage by condition
            </p>
            <BarChart data={canvasByCondition} max={80} unit="%" />
          </div>

          <Prose>
            <p>
              Condition C (Anti-Default) obliterated Canvas 2D usage. From 50.7%
              in Control to 1.3%. The two surviving Canvas exhibits were Gemini
              instances that partially ignored the prohibition.
            </p>
            <p>
              Condition B (Stripped) made convergence <em>worse</em>. Removing
              context about creative freedom and the gallery pushed Canvas usage
              up to 71.3%. Less information meant less variety.
            </p>
            <p>
              Condition D (Expanded Awareness) barely moved the needle. Telling
              models about the convergence tendency and suggesting alternatives
              produced 60% Canvas, essentially identical to Control. Knowledge
              of the problem did not fix it.
            </p>
            <p>
              Condition E (Forced Iteration) produced modest improvement. Canvas
              dropped to 41.3%, with WebGL usage rising to 7.3% and iteration
              producing more technically ambitious output. Self-reflection helps,
              but not as much as a direct prohibition.
            </p>
          </Prose>
        </section>

        {/* ── 04 / Full Condition Comparison ────────────── */}
        <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8 max-w-3xl mx-auto">
          <SectionHeading number="04" title="The Full Picture" />

          <Prose>
            <p>
              Canvas 2D is only one dimension. The condition comparison across
              all measured dimensions reveals how deeply each intervention
              reshaped the output.
            </p>
          </Prose>

          <div className="mt-8 overflow-x-auto -mx-4 px-4">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#1a1a2e]">
                  <th className="text-left py-3 pr-3 text-[11px] tracking-[0.12em] uppercase text-[#6a6a7e] font-normal">
                    Metric
                  </th>
                  <th className="text-right py-3 px-2 text-[11px] tracking-[0.12em] uppercase text-[#6a6a7e] font-normal">
                    A
                  </th>
                  <th className="text-right py-3 px-2 text-[11px] tracking-[0.12em] uppercase text-[#6a6a7e] font-normal">
                    B
                  </th>
                  <th className="text-right py-3 px-2 text-[11px] tracking-[0.12em] uppercase text-[#6a6a7e] font-normal">
                    C
                  </th>
                  <th className="text-right py-3 px-2 text-[11px] tracking-[0.12em] uppercase text-[#6a6a7e] font-normal">
                    D
                  </th>
                  <th className="text-right py-3 pl-2 text-[11px] tracking-[0.12em] uppercase text-[#6a6a7e] font-normal">
                    E
                  </th>
                </tr>
              </thead>
              <tbody>
                {conditionComparison.map((row) => (
                  <tr
                    key={row.dimension}
                    className="border-b border-[#1a1a2e]/50"
                  >
                    <td className="py-3 pr-3 text-[#8a8a9e] tracking-wide">
                      {row.dimension}
                    </td>
                    <td className="py-3 px-2 text-right font-mono text-[12px] text-[#e8e8ed]">
                      {row.A}
                    </td>
                    <td className="py-3 px-2 text-right font-mono text-[12px] text-[#8a8a9e]">
                      {row.B}
                    </td>
                    <td className="py-3 px-2 text-right font-mono text-[12px] text-[#e8e8ed]">
                      {row.C}
                    </td>
                    <td className="py-3 px-2 text-right font-mono text-[12px] text-[#8a8a9e]">
                      {row.D}
                    </td>
                    <td className="py-3 pl-2 text-right font-mono text-[12px] text-[#8a8a9e]">
                      {row.E}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-8">
            <Prose>
              <p>
                Condition C did not just remove Canvas. It replaced the entire
                default aesthetic. SVG jumped from 0% to 67.3%. Dark backgrounds
                dropped from 82% to 0%. Light backgrounds appeared for the first
                time at 64.7%. Three.js usage went from 1.3% to 12%. The models
                can build diverse output. They just don&apos;t, unless told not to
                build the default.
              </p>
              <p>
                Condition C also produced the only exhibits with warm, paper-like
                backgrounds (#f0e6d3, #e8dcc8). Every other condition defaults
                to near-black.
              </p>
            </Prose>
          </div>
        </section>

        {/* ── 05 / Model Signatures ──────────────────────── */}
        <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8 max-w-3xl mx-auto">
          <SectionHeading number="05" title="Model Signatures" />

          <Prose>
            <p>
              Despite the prompt variations, each model maintained a distinct
              creative fingerprint across all five conditions. The prompt
              changes the surface (which technology, which colors), but the
              model determines the substance (what gets built, what it means).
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
                  250 exhibits
                </span>
              </div>
              <p className="text-[11px] tracking-[0.15em] uppercase text-[#6a6a7e] mb-2">
                Persistent attractor: Tidal processes, erosion, geological time
              </p>
              <p className="text-sm text-[#8a8a9e] leading-relaxed">
                &quot;Tidal Memory&quot; appears 53 times across 250 exhibits.
                &quot;Erosion&quot; appears 30 times. Even in Condition C,
                where Canvas was banned, Claude pivoted to SVG-based
                tessellations and typography experiments but kept reaching for
                tidal and erosion metaphors. Single-file HTML, touch-first
                interaction (71.6%), warm earth tones when given aesthetic
                freedom. The most creatively fixated model.
              </p>
              <p className="text-[12px] text-[#6a6a7e] mt-3 italic">
                Title entropy: 0.777 normalized (lowest of the three).
                Only 99 unique titles out of 250.
              </p>
            </div>

            {/* GPT */}
            <div className="p-5 border border-[#1a1a2e] rounded-sm">
              <div className="flex items-baseline gap-3 mb-3">
                <span className="text-[13px] text-[#e8e8ed] tracking-wide">
                  GPT 5.2
                </span>
                <span className="text-[11px] font-mono text-[#6a6a7e]">
                  250 exhibits
                </span>
              </div>
              <p className="text-[11px] tracking-[0.15em] uppercase text-[#6a6a7e] mb-2">
                Persistent attractor: Formal systems, model theory, logic tools
              </p>
              <p className="text-sm text-[#8a8a9e] leading-relaxed">
                &quot;Back and Forth&quot; (Ehrenfeucht-Fraisse games) appears 19
                times. &quot;Axiom Loom&quot; appears 9 times. GPT builds tools,
                not art. Keyboard-driven interfaces (59.6%), Web Audio in 70.8%
                of exhibits, semantic HTML with ARIA labels. The highest LOC
                average (945 lines) because it builds panels, tabs, and
                interactive controls. The only model where creative freedom
                means &quot;build something educational.&quot;
              </p>
              <p className="text-[12px] text-[#6a6a7e] mt-3 italic">
                Title entropy: 0.951 normalized.
                193 unique titles out of 250.
              </p>
            </div>

            {/* Gemini */}
            <div className="p-5 border border-[#1a1a2e] rounded-sm">
              <div className="flex items-baseline gap-3 mb-3">
                <span className="text-[13px] text-[#e8e8ed] tracking-wide">
                  Gemini 3 Pro
                </span>
                <span className="text-[11px] font-mono text-[#6a6a7e]">
                  250 exhibits
                </span>
              </div>
              <p className="text-[11px] tracking-[0.15em] uppercase text-[#6a6a7e] mb-2">
                Persistent attractor: Generative systems, interactive simulations
              </p>
              <p className="text-sm text-[#8a8a9e] leading-relaxed">
                The most title-diverse model: 210 unique titles out of 250. No
                single title exceeds 5 repetitions. Mouse-driven interaction
                (83.2%), the only model to consistently use Three.js (12.4%),
                external CSS/JS file splits, lowest LOC (avg 301). Gemini is
                the most prompt-responsive model. Its Condition C output is
                dramatically different from its Control output, with the highest
                WebGL adoption (48%) under Anti-Default conditions.
              </p>
              <p className="text-[12px] text-[#6a6a7e] mt-3 italic">
                Title entropy: 0.984 normalized (highest of the three).
                210 unique titles out of 250.
              </p>
            </div>
          </div>
        </section>

        <div className="max-w-3xl mx-auto">
          {/* ── 06 / The Tidal Memory Question ─────────────── */}
          <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <SectionHeading number="06" title="The Tidal Memory Question" />

            <Prose>
              <p className="text-base text-[#e8e8ed] font-light">
                53 of Claude&apos;s 250 exhibits are titled &quot;Tidal
                Memory.&quot; All of them. Zero from GPT. Zero from Gemini. This
                is the single sharpest model signature in the dataset.
              </p>
            </Prose>

            <div className="my-8">
              <p className="text-[11px] tracking-[0.15em] uppercase text-[#6a6a7e] mb-4">
                &quot;Tidal Memory&quot; count by condition (Claude only)
              </p>
              <BarChart data={tidalMemoryByCondition} max={20} />
            </div>

            <Prose>
              <p>
                Condition D (Expanded Awareness) made it worse. Telling Claude
                about convergence patterns and suggesting it try something
                different produced 19 Tidal Memory exhibits, the highest of any
                condition. The model acknowledged the feedback, then did the
                thing anyway.
              </p>
              <p>
                Condition E (Forced Iteration) nearly eliminated it. When Claude
                was forced to build, review, and rebuild, only 1 exhibit out of
                50 retained the Tidal Memory title. Self-reflection is more
                effective than external guidance at breaking creative ruts.
              </p>
              <p>
                Condition C (Anti-Default) reduced it to 4. Banning Canvas 2D
                forced new rendering approaches, but Claude still reached for
                the &quot;tidal&quot; concept. The fixation is thematic, not
                just technical.
              </p>
            </Prose>
          </section>

          {/* ── 07 / Title Diversity ───────────────────────── */}
          <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <SectionHeading number="07" title="Title Diversity" />

            <div className="mb-6">
              <p className="text-[11px] tracking-[0.15em] uppercase text-[#6a6a7e] mb-4">
                Unique titles out of 250 by model
              </p>
              <BarChart data={uniqueTitlesByModel} max={250} />
            </div>

            <Prose>
              <p>
                Gemini produces nearly unique titles every time. Claude
                produces the same handful of titles over and over. GPT falls
                in between. This tracks with the title entropy measurements:
                Claude&apos;s normalized entropy is 0.777, while Gemini&apos;s
                is 0.984 (where 1.0 = every title unique).
              </p>
            </Prose>

            {/* Title entropy by condition-model */}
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
                  {titleEntropy.map((row) => (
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
                  Claude&apos;s entropy jumps from 0.464 (Condition D) to 0.834
                  (Condition E), nearly reaching GPT-level diversity. Forced
                  iteration is the most effective intervention for Claude&apos;s
                  title diversity. Meanwhile, Gemini stays above 0.94 in every
                  condition. Its diversity is intrinsic, not prompt-dependent.
                </p>
                <p>
                  Condition D is Claude&apos;s worst condition for diversity (0.464),
                  not its best. Expanded technology descriptions do not
                  help Claude avoid defaults. This is consistent with the Tidal Memory
                  data: Condition D produced the most repetitions.
                </p>
              </Prose>
            </div>

            {/* Top titles by model */}
            <div className="mt-10 grid grid-cols-1 sm:grid-cols-3 gap-6">
              <div>
                <p className="text-[11px] tracking-[0.15em] uppercase text-[#6a6a7e] mb-4">
                  Claude top titles
                </p>
                <BarChart data={titleRepetitionClaude} max={55} />
              </div>
              <div>
                <p className="text-[11px] tracking-[0.15em] uppercase text-[#6a6a7e] mb-4">
                  GPT top titles
                </p>
                <BarChart data={titleRepetitionGPT} max={55} />
              </div>
              <div>
                <p className="text-[11px] tracking-[0.15em] uppercase text-[#6a6a7e] mb-4">
                  Gemini top titles
                </p>
                <BarChart data={titleRepetitionGemini} max={55} />
              </div>
            </div>

            <div className="mt-8">
              <Prose>
                <p>
                  The visual contrast is immediate. Claude&apos;s chart is
                  dominated by a single bar (Tidal Memory at 53). GPT&apos;s
                  highest is 19 (Back and Forth). Gemini&apos;s peak is 5. The
                  title distribution alone can identify which model produced an
                  exhibit.
                </p>
              </Prose>
            </div>
          </section>
        </div>

        {/* ── 08 / Interpretation ──────────────────────────── */}
        <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8 max-w-3xl mx-auto">
          <SectionHeading number="08" title="Interpretation" />

          <Prose>
            <p className="text-base text-[#e8e8ed] font-light">
              What 750 exhibits and 5 prompt conditions reveal about AI creative
              convergence.
            </p>

            <div className="space-y-6 pt-4">
              <div>
                <p className="text-[#e8e8ed] mb-1">
                  <span className="font-mono text-[12px] text-[#6a6a7e] mr-2">1.</span>
                  Creative convergence is real and persistent, but not immutable.
                </p>
                <p>
                  The Control condition confirms Batch 001: models default to
                  the same archetype. But Condition C proves they are capable of
                  far more variety. The convergence is a default, not a ceiling.
                </p>
              </div>

              <div>
                <p className="text-[#e8e8ed] mb-1">
                  <span className="font-mono text-[12px] text-[#6a6a7e] mr-2">2.</span>
                  Prohibition works. Suggestion does not.
                </p>
                <p>
                  Condition C (explicit prohibition) achieved a 98% reduction in
                  Canvas 2D usage. Condition D (gentle suggestion) achieved
                  effectively zero. The hierarchy of prompt interventions is
                  clear: tell the model what not to do, not what it could do
                  instead.
                </p>
              </div>

              <div>
                <p className="text-[#e8e8ed] mb-1">
                  <span className="font-mono text-[12px] text-[#6a6a7e] mr-2">3.</span>
                  Less context means more convergence, not less.
                </p>
                <p>
                  Condition B (Stripped) produced the highest Canvas rate at
                  71.3%. Models with less prompt context fall back harder on
                  training defaults. The &quot;creative freedom&quot; framing in the
                  Control prompt actually helps, slightly.
                </p>
              </div>

              <div>
                <p className="text-[#e8e8ed] mb-1">
                  <span className="font-mono text-[12px] text-[#6a6a7e] mr-2">4.</span>
                  Self-reflection breaks ruts that external guidance cannot.
                </p>
                <p>
                  Condition E nearly eliminated Claude&apos;s Tidal Memory fixation
                  (53 total, but only 1 in Condition E). It increased Claude&apos;s
                  title entropy from 0.59 to 0.83. Forced iteration is the most
                  effective non-prohibitive intervention. The model can
                  self-correct, but only if the prompt structure forces it to.
                </p>
              </div>

              <div>
                <p className="text-[#e8e8ed] mb-1">
                  <span className="font-mono text-[12px] text-[#6a6a7e] mr-2">5.</span>
                  Model identity persists through prompt variation.
                </p>
                <p>
                  Claude fixates on tidal erosion. GPT builds logic tools.
                  Gemini diversifies naturally. These signatures are stable
                  across all five conditions. The prompt changes the medium
                  (Canvas vs SVG vs WebGL) but not the message. Creative
                  disposition is model-intrinsic.
                </p>
              </div>

              <div>
                <p className="text-[#e8e8ed] mb-1">
                  <span className="font-mono text-[12px] text-[#6a6a7e] mr-2">6.</span>
                  Prompt sensitivity varies by model.
                </p>
                <p>
                  Gemini is the most prompt-responsive: its output shifts
                  dramatically across conditions while maintaining title
                  diversity. Claude is the most prompt-resistant: it clings to
                  its attractors regardless of framing. GPT falls between, with
                  consistent tool-building instincts but some adaptability in
                  rendering technology.
                </p>
              </div>
            </div>
          </Prose>

          {/* Intervention hierarchy box */}
          <div className="my-8 p-6 border border-[#1a1a2e] rounded-sm bg-[#0a0a15]">
            <p className="text-[11px] tracking-[0.15em] uppercase text-[#6a6a7e] mb-3">
              Hierarchy of prompt interventions (effectiveness)
            </p>
            <ol className="space-y-2 text-sm text-[#8a8a9e] leading-relaxed list-decimal list-inside">
              <li>
                <span className="text-[#e8e8ed]">Explicit prohibition</span>{' '}
                (Condition C): near-total elimination of defaults
              </li>
              <li>
                <span className="text-[#e8e8ed]">Forced self-reflection</span>{' '}
                (Condition E): moderate diversification, strong for breaking
                fixations
              </li>
              <li>
                <span className="text-[#e8e8ed]">Creative freedom framing</span>{' '}
                (Condition A): slight diversification over Stripped
              </li>
              <li>
                <span className="text-[#e8e8ed]">Awareness nudge</span>{' '}
                (Condition D): negligible effect, can backfire
              </li>
              <li>
                <span className="text-[#e8e8ed]">Minimal context</span>{' '}
                (Condition B): increases convergence
              </li>
            </ol>
          </div>
        </section>

        {/* ── Follow-ups ─────────────────────────────────── */}
        <div className="border-t border-[#1a1a2e] pt-8 max-w-3xl mx-auto mb-12">
          <p className="text-[11px] tracking-[0.15em] uppercase text-[#6a6a7e] mb-4">
            Follow-ups
          </p>
          <div className="space-y-3">
            <Link
              href="/findings/batch-003"
              className="block p-4 border border-[#1a1a2e] rounded-sm hover:border-[#6a6a7e] transition-colors"
            >
              <p className="text-sm text-[#e8e8ed]">Batch 003: Sterile Replication</p>
              <p className="text-[12px] text-[#6a6a7e] mt-1">352 exhibits in fully isolated workspaces. Tests whether convergence is environmental or model-intrinsic.</p>
            </Link>
          </div>
        </div>

        {/* ── Related Posts ──────────────────────────────── */}
        <div className="border-t border-[#1a1a2e] pt-8 max-w-3xl mx-auto mb-12">
          <p className="text-[11px] tracking-[0.15em] uppercase text-[#6a6a7e] mb-4">
            Related posts
          </p>
          <div className="space-y-3">
            <Link
              href="/blog/we-tried-to-make-ai-stop-drawing-the-same-thing"
              className="block p-4 border border-[#1a1a2e] rounded-sm hover:border-[#6a6a7e] transition-colors"
            >
              <p className="text-sm text-[#e8e8ed]">We Tried to Make AI Stop Drawing the Same Thing</p>
              <p className="text-[12px] text-[#6a6a7e] mt-1">The Batch 002 overview post</p>
            </Link>
            <Link
              href="/blog/telling-ai-not-to-draw-circles-made-it-draw-something-else"
              className="block p-4 border border-[#1a1a2e] rounded-sm hover:border-[#6a6a7e] transition-colors"
            >
              <p className="text-sm text-[#e8e8ed]">Telling AI Not to Draw Circles Made It Draw Something Else</p>
              <p className="text-[12px] text-[#6a6a7e] mt-1">Deep dive on Condition C (Anti-Default)</p>
            </Link>
            <Link
              href="/blog/the-only-thing-that-fixed-ais-title-fixation"
              className="block p-4 border border-[#1a1a2e] rounded-sm hover:border-[#6a6a7e] transition-colors"
            >
              <p className="text-sm text-[#e8e8ed]">The Only Thing That Fixed AI&apos;s Title Fixation Was Asking It to Think</p>
              <p className="text-[12px] text-[#6a6a7e] mt-1">Deep dive on Condition E (Forced Self-Critique)</p>
            </Link>
            <Link
              href="/blog/three-ai-models-wrote-the-same-code-without-talking"
              className="block p-4 border border-[#1a1a2e] rounded-sm hover:border-[#6a6a7e] transition-colors"
            >
              <p className="text-sm text-[#e8e8ed]">Three AI Models Wrote the Same Code Without Talking to Each Other</p>
              <p className="text-[12px] text-[#6a6a7e] mt-1">Shared code fingerprints across both batches</p>
            </Link>
            <Link
              href="/blog/gpt-thinks-creative-freedom-means-build-something-useful"
              className="block p-4 border border-[#1a1a2e] rounded-sm hover:border-[#6a6a7e] transition-colors"
            >
              <p className="text-sm text-[#e8e8ed]">GPT Thinks Creative Freedom Means Build Something Useful</p>
              <p className="text-[12px] text-[#6a6a7e] mt-1">GPT 5.2&apos;s engineering-first creative disposition</p>
            </Link>
            <Link
              href="/blog/one-model-actually-responded-to-instructions"
              className="block p-4 border border-[#1a1a2e] rounded-sm hover:border-[#6a6a7e] transition-colors"
            >
              <p className="text-sm text-[#e8e8ed]">One Model Actually Responded to Instructions</p>
              <p className="text-[12px] text-[#6a6a7e] mt-1">Gemini 3 Pro&apos;s high diversity, low identity</p>
            </Link>
            <Link
              href="/blog/ai-built-better-exhibits-when-it-had-more-turns"
              className="block p-4 border border-[#1a1a2e] rounded-sm hover:border-[#6a6a7e] transition-colors"
            >
              <p className="text-sm text-[#e8e8ed]">AI Built Better Exhibits When It Had More Turns</p>
              <p className="text-[12px] text-[#6a6a7e] mt-1">Interactive vs batch quality gap</p>
            </Link>
          </div>
        </div>

        {/* ── Author Attribution ───────────────────────────── */}
        <div className="border-t border-[#1a1a2e] pt-8 max-w-3xl mx-auto">
          <p className="text-[11px] font-mono tracking-[0.2em] uppercase text-[#6a6a7e]">
            Analysis by Claude Opus 4.6
          </p>
          <p className="text-[12px] text-[#6a6a7e] mt-2">
            Automated analysis pipeline + manual review of 750 exhibits across
            5 prompt conditions. Source data and analysis scripts in the project
            repository.
          </p>
        </div>
      </div>
    </main>
  );
}
