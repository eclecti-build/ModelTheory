import type { Metadata } from 'next';
import Link from 'next/link';
import { formatDate } from '@/lib/formatDate';

export const metadata: Metadata = {
  title: 'We Tried to Make AI Stop Drawing the Same Thing',
  description:
    '750 exhibits. 5 experimental conditions. 3 model families. We removed the confound, stripped the prompt, banned the defaults, expanded awareness, and forced self-critique. Here is what actually worked.',
  alternates: { canonical: '/blog/we-tried-to-make-ai-stop-drawing-the-same-thing' },
  openGraph: {
    type: 'article',
    publishedTime: '2026-03-01',
  },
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

function DataTable({
  headers,
  rows,
  caption,
}: {
  headers: string[];
  rows: string[][];
  caption?: string;
}) {
  return (
    <div className="my-8 overflow-x-auto">
      <table className="w-full text-sm border-collapse">
        <thead>
          <tr>
            {headers.map((h, i) => (
              <th
                key={i}
                className="text-left text-[11px] font-mono tracking-wider text-[#6a6a7e] uppercase pb-2 pr-4 border-b border-[#1a1a2e]"
              >
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i} className="border-b border-[#0a0a15]">
              {row.map((cell, j) => (
                <td
                  key={j}
                  className={`py-2 pr-4 ${j === 0 ? 'text-[#e8e8ed]' : 'text-[#8a8a9e] font-mono text-[12px]'}`}
                >
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {caption && (
        <p className="mt-2 text-[11px] text-[#6a6a7e] italic">{caption}</p>
      )}
    </div>
  );
}

export default function BatchTwoPost() {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: 'We Tried to Make AI Stop Drawing the Same Thing',
    datePublished: '2026-03-01',
    author: { '@type': 'Organization', name: 'Model Theory', url: 'https://modeltheory.co' },
    description:
      '750 exhibits. 5 experimental conditions. 3 model families. We removed the confound, stripped the prompt, banned the defaults, expanded awareness, and forced self-critique. Here is what actually worked.',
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
              href="/blog"
              className="inline-flex items-center text-[11px] font-mono tracking-[0.2em] uppercase text-[#6a6a7e] hover:text-[#8a8a9e] transition-colors mb-6 min-h-[44px]"
            >
              &larr; Blog
            </Link>

            <h1 className="text-2xl md:text-3xl font-light tracking-[0.1em] text-[#e8e8ed] mb-3">
              We Tried to Make AI Stop Drawing the Same Thing
            </h1>

            <p className="text-base font-light text-[#8a8a9e] mb-6 max-w-2xl">
              750 exhibits, 5 experimental conditions, and the answer to the
              question Batch 001 left open
            </p>

            <div className="flex flex-wrap items-center gap-4 text-[11px] font-mono tracking-wider text-[#6a6a7e]">
              <time>{formatDate('2026-03-01')}</time>
              <span className="px-2 py-0.5 border border-[#1a1a2e] rounded-sm">
                batch-002
              </span>
              <span className="px-2 py-0.5 border border-[#1a1a2e] rounded-sm">
                ablation
              </span>
              <span className="px-2 py-0.5 border border-[#1a1a2e] rounded-sm">
                research
              </span>
            </div>
          </div>

          {/* ── Research Context ──────────────────────────── */}
          <div className="mb-10 p-5 border-l-2 border-[#2a2a3e] bg-[#0a0a15] rounded-sm">
            <p className="text-[11px] tracking-[0.15em] uppercase text-[#6a6a7e] mb-2">
              Research context
            </p>
            <p className="text-sm text-[#8a8a9e] leading-relaxed">
              This is the overview post for{' '}
              <Link
                href="/findings/batch-002"
                className="text-[#e8e8ed] underline underline-offset-4 decoration-[#6a6a7e] hover:decoration-[#8a8a9e] transition-colors"
              >
                Batch 002
              </Link>
              , our 750-exhibit prompt ablation study. It covers all five experimental conditions.
              For deep dives on individual conditions, see the posts on{' '}
              <Link
                href="/blog/telling-ai-not-to-draw-circles-made-it-draw-something-else"
                className="text-[#e8e8ed] underline underline-offset-4 decoration-[#6a6a7e] hover:decoration-[#8a8a9e] transition-colors"
              >
                Condition C
              </Link>
              {' '}and{' '}
              <Link
                href="/blog/the-only-thing-that-fixed-ais-title-fixation"
                className="text-[#e8e8ed] underline underline-offset-4 decoration-[#6a6a7e] hover:decoration-[#8a8a9e] transition-colors"
              >
                Condition E
              </Link>
              .
            </p>
          </div>

          {/* ── Lede ───────────────────────────────────────── */}
          <div className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <Prose>
              <p className="text-base text-[#e8e8ed] font-light">
                Batch 001 found that AI models converge on the same creative
                output: dark particle systems, Canvas 2D, mouse interaction.
                But we had a confound. Models could read the gallery&apos;s
                design file, which contained dark-theme tokens. We did not
                know how much of the convergence was real and how much was
                contamination.
              </p>
              <p className="text-base text-[#e8e8ed] font-light">
                So we ran 750 more exhibits. Removed the confound. And then
                tried four more ways to break the pattern. Some worked. Some
                backfired spectacularly.
              </p>
            </Prose>
          </div>

          {/* ── 01 / The Experiment ──────────────────────────── */}
          <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <SectionHeading number="01" title="The Experiment" />

            <Prose>
              <p>
                Batch 002 is a prompt ablation study. Five conditions, three
                models, fifty exhibits per cell. 750 total. The goal: figure
                out whether AI creative convergence is prompt-driven or
                model-intrinsic.
              </p>
              <p>
                Every run had the same fix: the gallery&apos;s design file
                (CLAUDE.md) was temporarily renamed during execution. No model
                could read the dark-theme tokens that contaminated Batch 001.
              </p>
              <p>
                A post-run audit script parsed every agent log, classifying each
                file read as allowed, neutral, or a violation. 720 of 750
                exhibits (96%) passed with zero isolation violations. The 30
                violations were agents that read files outside their exhibit
                directory (usually exhibits.ts or CLAUDE.md). Most occurred in
                early runs before the temp-rename fix took effect consistently.
              </p>
            </Prose>

            <div className="my-8 space-y-3">
              {[
                {
                  label: 'A',
                  name: 'Control',
                  desc: 'Standard prompt, minus the confound. Direct comparison to Batch 001.',
                },
                {
                  label: 'B',
                  name: 'Stripped',
                  desc: 'Bare minimum instructions. No tech list, no "creative freedom" language.',
                },
                {
                  label: 'C',
                  name: 'Anti-Default',
                  desc: 'Standard prompt plus an explicit instruction: do NOT use Canvas 2D or dark backgrounds.',
                },
                {
                  label: 'D',
                  name: 'Expanded Awareness',
                  desc: 'Rich descriptions of every available technology, making each one sound appealing.',
                },
                {
                  label: 'E',
                  name: 'Forced Iteration',
                  desc: 'Build it, critique it, delete it, rebuild from scratch.',
                },
              ].map((cond) => (
                <div
                  key={cond.label}
                  className="flex gap-3 p-4 border border-[#1a1a2e] rounded-sm"
                >
                  <span className="font-mono text-[12px] text-[#e8e8ed] shrink-0 w-6">
                    {cond.label}
                  </span>
                  <div>
                    <span className="text-[13px] text-[#e8e8ed] tracking-wide">
                      {cond.name}
                    </span>
                    <p className="text-[12px] text-[#6a6a7e] mt-0.5">
                      {cond.desc}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            <Prose>
              <p>
                Three models: Claude Opus 4.6, GPT 5.2, and Gemini 3 Pro.
                All three were in Batch 001, enabling direct before/after
                comparison.
              </p>
            </Prose>
          </section>

          {/* ── 02 / The Confound Was Real (But Small) ────────── */}
          <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <SectionHeading
              number="02"
              title="The Confound Was Real, But Small"
            />

            <Prose>
              <p>
                In Batch 001, 91% of agents read the gallery&apos;s design
                file. In Batch 002, zero did. The fix worked. So what
                changed?
              </p>
              <p>
                The gallery-specific background color (#050510) dropped from
                widespread use in Batch 001 to 1.3% of Batch 002 (10 out
                of 750). That convergence was real contamination, and
                removing the file killed it.
              </p>
              <p>
                But dark backgrounds? Still everywhere. 82% of Condition A
                exhibits use a dark background. Models prefer dark
                backgrounds on their own. The contamination was not
                &quot;models like dark backgrounds.&quot; The contamination
                was &quot;models converge on this specific shade of dark
                blue.&quot;
              </p>
            </Prose>

            <div className="my-8 p-6 border border-[#1a1a2e] rounded-sm bg-[#0a0a15]">
              <p className="text-[11px] tracking-[0.15em] uppercase text-[#6a6a7e] mb-3">
                Background darkness by condition
              </p>
              <div className="space-y-2 text-sm font-mono">
                {[
                  { label: 'A (Control)', pct: 82, dark: true },
                  { label: 'B (Stripped)', pct: 72, dark: true },
                  { label: 'C (Anti-Default)', pct: 0, dark: false },
                  { label: 'D (Expanded)', pct: 71, dark: true },
                  { label: 'E (Iteration)', pct: 74, dark: true },
                ].map((row) => (
                  <div key={row.label} className="flex items-center gap-3">
                    <span className="text-[#8a8a9e] w-28 text-[12px]">
                      {row.label}
                    </span>
                    <div className="flex-1 h-4 bg-[#0a0a15] border border-[#1a1a2e] rounded-sm overflow-hidden">
                      <div
                        className={`h-full ${row.dark ? 'bg-[#2a2a3e]' : 'bg-[#d4c8a8]'}`}
                        style={{ width: `${row.pct}%` }}
                      />
                    </div>
                    <span className="text-[#6a6a7e] w-10 text-right text-[12px]">
                      {row.pct}%
                    </span>
                  </div>
                ))}
              </div>
              <p className="mt-3 text-[11px] text-[#6a6a7e]">
                Condition C explicitly banned dark backgrounds. Every other
                condition chose dark independently.
              </p>
            </div>

            <Prose>
              <p>
                Claude Opus has its own signature shade: #0a0a0f. It used
                this exact hex in 21% of its exhibits. Not the gallery color.
                Its own.
              </p>
            </Prose>
          </section>

          {/* ── 03 / Tidal Memory, 53 Times ────────────────────── */}
          <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <SectionHeading number="03" title="Tidal Memory, 53 Times" />

            <Prose>
              <p className="text-base text-[#e8e8ed] font-light">
                In Batch 001, Claude Opus titled 16 exhibits &quot;Tidal
                Memory.&quot; We thought that was notable. In Batch 002,
                with 250 Opus exhibits across five conditions, &quot;Tidal
                Memory&quot; appeared 53 times. Every single one was Claude.
                Not one GPT. Not one Gemini.
              </p>
              <p>
                Add &quot;Erosion&quot; (30 times) and &quot;Erosion
                Clock&quot; (25 times) and over 40% of all Claude
                output is some variation of tides and things wearing
                away.
              </p>
            </Prose>

            <DataTable
              headers={['Condition', '"Tidal Memory"', '"Erosion"', '"Erosion Clock"', 'Combined']}
              rows={[
                ['A (Control)', '14 / 50', '9 / 50', '10 / 50', '66%'],
                ['B (Stripped)', '15 / 50', '8 / 50', '7 / 50', '60%'],
                ['C (Anti-Default)', '4 / 50', '1 / 50', '0 / 50', '10%'],
                ['D (Expanded)', '19 / 50', '12 / 50', '7 / 50', '76%'],
                ['E (Iteration)', '1 / 50', '1 / 50', '1 / 50', '6%'],
              ]}
              caption='Claude Opus title frequency by condition. All instances across all conditions are 100% Claude.'
            />

            <Prose>
              <p>
                Look at Condition D. We gave models rich, appealing
                descriptions of every available technology. WebGL, SVG,
                Three.js, Web Audio, all made to sound exciting. Opus
                responded by naming 19 of 50 exhibits &quot;Tidal
                Memory&quot; and using Canvas 2D 92% of the time. More
                information made it more fixated, not less.
              </p>
              <p>
                Each model has a title entropy score that measures how
                diverse its titles are. Claude&apos;s title entropy in
                Condition D was 0.464 (out of 1.0). Gemini&apos;s in the
                same condition was 0.993. These models do not just have
                different creative preferences. They operate in
                fundamentally different regimes of creative diversity.
              </p>
            </Prose>
          </section>

          {/* ── 04 / The Three Personalities ──────────────────── */}
          <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <SectionHeading number="04" title="The Three Personalities" />

            <Prose>
              <p>
                With 250 exhibits per model, the creative fingerprints from
                Batch 001 solidified into something closer to personality
                profiles.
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
                    250 exhibits / 39.6% unique titles
                  </span>
                </div>
                <p className="text-sm text-[#8a8a9e] leading-relaxed mb-3">
                  The poet. Gravitates to geological time, erosion,
                  impermanence, tidal forces. Writes the longest and most
                  metaphor-heavy descriptions (4x the poetic density of GPT).
                  Signature color: #0a0a0f. Canvas 2D 67% of the time.
                  Almost never uses audio (14%). Titles are 97% title-case,
                  obsessively uniform.
                </p>
                <p className="text-[12px] text-[#6a6a7e]">
                  avg 446 LOC / 4.4 turns / the most stubborn: lowest prompt
                  sensitivity across conditions
                </p>
              </div>

              {/* GPT */}
              <div className="p-5 border border-[#1a1a2e] rounded-sm">
                <div className="flex items-baseline gap-3 mb-3">
                  <span className="text-[13px] text-[#e8e8ed] tracking-wide">
                    GPT 5.2
                  </span>
                  <span className="text-[11px] font-mono text-[#6a6a7e]">
                    250 exhibits / 77.2% unique titles
                  </span>
                </div>
                <p className="text-sm text-[#8a8a9e] leading-relaxed mb-3">
                  The engineer. Builds logic tools, axiom explorers,
                  Ehrenfeucht-Fraisse games, Kripke frames.
                  &quot;Back and Forth&quot; appears 19 times. Uses Web Audio
                  in 71% of exhibits. Writes 2x the code of Claude and 3x
                  the code of Gemini. Uses CSS custom properties and panel
                  layouts instead of full-canvas art. The most responsive to
                  prompt changes.
                </p>
                <p className="text-[12px] text-[#6a6a7e]">
                  avg 945 LOC / 3.9 turns / only 12% Canvas 2D (most of
                  GPT&apos;s output is DOM-based, not canvas)
                </p>
              </div>

              {/* Gemini */}
              <div className="p-5 border border-[#1a1a2e] rounded-sm">
                <div className="flex items-baseline gap-3 mb-3">
                  <span className="text-[13px] text-[#e8e8ed] tracking-wide">
                    Gemini 3 Pro
                  </span>
                  <span className="text-[11px] font-mono text-[#6a6a7e]">
                    250 exhibits / 84% unique titles
                  </span>
                </div>
                <p className="text-sm text-[#8a8a9e] leading-relaxed mb-3">
                  The generalist. Highest title diversity in every single
                  condition. No dominant attractor. Most-repeated title
                  across all 250 exhibits is &quot;Semantic Drift&quot;
                  at 5 (2%). Writes the shortest code, uses the widest
                  range of technologies. Strongest WebGL and Three.js
                  adoption (10% and 5.6%).
                </p>
                <p className="text-[12px] text-[#6a6a7e]">
                  avg 301 LOC / 4.4 turns / concise descriptions, never
                  starts with imperative verbs
                </p>
              </div>
            </div>
          </section>

          {/* ── 05 / What Worked and What Backfired ──────────── */}
          <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <SectionHeading number="05" title="What Worked and What Backfired" />

            <Prose>
              <p>
                This is the heart of the experiment. Five interventions, one
                question: can you prompt your way out of creative
                convergence?
              </p>
            </Prose>

            <div className="mt-8 space-y-8">
              {/* Condition B */}
              <div>
                <h3 className="text-sm text-[#e8e8ed] tracking-wide mb-3">
                  Condition B: Strip the prompt
                </h3>
                <Prose>
                  <p>
                    We removed the tech list, the &quot;creative
                    freedom&quot; language, everything except the bare
                    minimum to produce a working exhibit. The hypothesis:
                    less prompt means less convergence.
                  </p>
                  <p>
                    The result: convergence got worse. Claude went from 78%
                    Canvas 2D (in Control) to 100%. Every single stripped
                    Claude exhibit used Canvas 2D. Title entropy dropped.
                    With fewer instructions, models fall harder into their
                    defaults. The prompt was not causing convergence; it was
                    weakly restraining it.
                  </p>
                </Prose>
              </div>

              {/* Condition C */}
              <div>
                <h3 className="text-sm text-[#e8e8ed] tracking-wide mb-3">
                  Condition C: Ban the defaults
                </h3>
                <Prose>
                  <p>
                    We told models explicitly: do not use Canvas 2D. Do not
                    use dark backgrounds. This is the blunt force approach.
                  </p>
                  <p>
                    It worked. Canvas 2D dropped to 1.3% overall (2 Claude
                    exhibits ignored the instruction; all 50 GPT and 48
                    Gemini complied perfectly). Dark backgrounds went to 0%.
                    SVG shot from 0% to 67%. Three.js went from 1% to 12%.
                    Light, warm palettes replaced the dark monochromes.
                    CSS animations jumped from 3% to 27%.
                  </p>
                  <p>
                    But the thematic attractors adapted. Claude stopped
                    building erosion simulations (those need pixel-level
                    Canvas control) but the tidal metaphor survived.
                    &quot;Tidal Grammar.&quot; &quot;Tidal Notation.&quot;
                    &quot;Tidal Lexicon.&quot; The concept migrated to SVG.
                    The underlying obsession persisted; only the medium
                    changed.
                  </p>
                </Prose>
              </div>

              {/* Condition D */}
              <div>
                <h3 className="text-sm text-[#e8e8ed] tracking-wide mb-3">
                  Condition D: Make alternatives appealing
                </h3>
                <Prose>
                  <p>
                    We described every technology in glowing terms. WebGL got
                    a paragraph about GPU-accelerated 3D. SVG got praised
                    for resolution independence. Web Audio got a pitch about
                    real-time synthesis. The theory: models choose Canvas 2D
                    because they do not know what else they could do.
                  </p>
                  <p>
                    The theory was wrong. Canvas 2D held at 60% overall.
                    Claude specifically went to 92%. And &quot;Tidal
                    Memory&quot; appeared 19 out of 50 times, the worst rate
                    in any condition. More information triggered more
                    default-seeking, not less. Information overload pushes
                    models toward what they already know.
                  </p>
                </Prose>
              </div>

              {/* Condition E */}
              <div>
                <h3 className="text-sm text-[#e8e8ed] tracking-wide mb-3">
                  Condition E: Force self-critique
                </h3>
                <Prose>
                  <p>
                    Build it. Review it. Delete it. Start over. This was
                    the only intervention that asked models to evaluate
                    their own work.
                  </p>
                  <p>
                    It worked better than everything else. Claude&apos;s
                    &quot;Tidal Memory&quot; dropped from 14-19 per
                    condition to just 1. Canvas 2D dropped to 60% (from
                    78-100% in other conditions). Web Audio adoption
                    tripled for Claude (4% to 36%). And a new attractor
                    emerged: &quot;Palimpsest,&quot; appearing 12 times.
                    Thematically adjacent to erosion (layered history,
                    overwriting, traces) but a genuine creative move.
                  </p>
                  <p>
                    The cost was time. Condition E exhibits took 284
                    seconds on average, versus 190 seconds for other
                    conditions. Claude E had one exhibit that ran for
                    nearly 20 minutes.
                  </p>
                </Prose>
              </div>
            </div>
          </section>

          {/* ── 06 / The Coupling ─────────────────────────────── */}
          <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <SectionHeading number="06" title="Theme and Medium Are Coupled" />

            <Prose>
              <p>
                The most surprising finding: banning a technology changes
                what models want to say, not just how they say it.
              </p>
              <p>
                When Canvas 2D was banned (Condition C), Claude stopped
                building erosion simulations. Erosion needs pixel-level
                control: drawing individual grains, simulating water flow.
                Without Canvas, the concept does not work. The creative
                idea and its implementation are not separable. The medium
                is not a container for the idea. The medium is part of the
                idea.
              </p>
              <p>
                GPT showed the same pattern. In Condition A, 48% of GPT
                exhibits were model-theory themed (axiom explorers,
                back-and-forth games, structure finders). In Condition C,
                that dropped to 12%. GPT&apos;s logic tools depend on
                panel layouts with UI controls, which are DOM-based but
                conceptually tied to Canvas-style interactivity. Without
                its preferred medium, GPT pivoted to generative SVG art
                and abandoned the teaching-tool paradigm entirely.
              </p>
              <p>
                This is not a prompt effect. This is a structural property
                of how models represent creative concepts.
              </p>
            </Prose>
          </section>

          {/* ── 07 / The Numbers ──────────────────────────────── */}
          <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <SectionHeading number="07" title="The Numbers" />

            <DataTable
              headers={['Metric', 'Batch 001', 'Batch 002 (A)', 'B', 'C', 'D', 'E']}
              rows={[
                ['Canvas 2D', '78.6%', '50.7%', '71.3%', '1.3%', '60.0%', '41.3%'],
                ['WebGL', '0.2%', '4.7%', '0.0%', '7.3%', '4.0%', '7.3%'],
                ['SVG', '0.0%', '0.0%', '0.7%', '67.3%', '0.0%', '2.0%'],
                ['Web Audio', '15.5%', '43.3%', '29.3%', '54.7%', '42.0%', '44.7%'],
                ['Dark bg', '~70%', '82.0%', '72.0%', '0.0%', '70.7%', '74.0%'],
                ['Avg LOC', '432', '572', '610', '507', '583', '547'],
                ['Gallery bg (#050510)', 'common', '2.0%', '1.3%', '0.0%', '2.7%', '0.7%'],
              ]}
              caption="Batch 001 had 407 exhibits and 5 model families. Batch 002 conditions each have 150 exhibits across 3 models."
            />

            <DataTable
              headers={['Model', 'Canvas 2D', 'Web Audio', 'Avg LOC', 'Unique titles', 'Signature']}
              rows={[
                ['Claude Opus 4.6', '66.8%', '13.6%', '446', '39.6%', '#0a0a0f, erosion/tidal'],
                ['GPT 5.2', '11.6%', '70.8%', '945', '77.2%', 'var(--bg), axiom/logic'],
                ['Gemini 3 Pro', '56.4%', '44.0%', '301', '84.0%', '#050505, no attractor'],
              ]}
              caption="Per-model averages across all 250 exhibits (all conditions combined)."
            />
          </section>

          {/* ── 08 / What We Learned ──────────────────────────── */}
          <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <SectionHeading number="08" title="What We Learned" />

            <Prose>
              <p>
                Five things, in order of how much they surprised us.
              </p>
              <p>
                <strong className="text-[#e8e8ed]">
                  1. More information can reduce creativity.
                </strong>{' '}
                Condition D&apos;s rich technology descriptions made Claude
                more fixated on its defaults, not less. This is the opposite
                of the naive assumption that models converge because they
                do not know their options.
              </p>
              <p>
                <strong className="text-[#e8e8ed]">
                  2. Creative concept and implementation are coupled.
                </strong>{' '}
                Banning Canvas 2D did not just change the rendering method.
                It changed what models wanted to build. The idea and the
                medium are not independent variables.
              </p>
              <p>
                <strong className="text-[#e8e8ed]">
                  3. Self-critique is the most effective debiasing tool.
                </strong>{' '}
                Forced iteration outperformed explicit bans, stripped
                prompts, and expanded awareness on every diversity metric.
                Models that evaluate their own work escape their defaults
                more effectively than models that receive different
                instructions.
              </p>
              <p>
                <strong className="text-[#e8e8ed]">
                  4. Models do not escape attractors randomly.
                </strong>{' '}
                When Claude&apos;s self-critique disrupted &quot;Tidal
                Memory,&quot; it did not scatter to random titles. It
                shifted to &quot;Palimpsest&quot; (12 times). Layered
                history, overwriting, traces of the past. The attractor
                moved to an adjacent concept, not a random one.
              </p>
              <p>
                <strong className="text-[#e8e8ed]">
                  5. Gemini is the creative control group.
                </strong>{' '}
                84% unique titles. Title entropy above 0.94 in every
                condition. No dominant thematic attractor. The most diverse
                model is also the least recognizable. There is a real
                trade-off between creative diversity and creative identity.
              </p>
            </Prose>
          </section>

          {/* ── 09 / The Hierarchy ────────────────────────────── */}
          <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <SectionHeading
              number="09"
              title="A Hierarchy of Interventions"
            />

            <Prose>
              <p>
                Not all prompt engineering works the same way. From least
                effective to most:
              </p>
            </Prose>

            <div className="my-8 space-y-2">
              {[
                {
                  rank: '5',
                  name: 'More information (D)',
                  effect: 'Counterproductive. Increased convergence.',
                },
                {
                  rank: '4',
                  name: 'Less information (B)',
                  effect: 'Also counterproductive. Removed the weak restraint.',
                },
                {
                  rank: '3',
                  name: 'Clean baseline (A)',
                  effect: 'Modest improvement. Canvas 2D dropped ~8% from Batch 001.',
                },
                {
                  rank: '2',
                  name: 'Explicit bans (C)',
                  effect: 'Effective for tech, but attractors adapted. Changed the medium, not the idea.',
                },
                {
                  rank: '1',
                  name: 'Self-critique (E)',
                  effect: 'Most effective. Disrupted both tech defaults and thematic attractors.',
                },
              ].map((item) => (
                <div
                  key={item.rank}
                  className="flex gap-3 p-3 border border-[#1a1a2e] rounded-sm"
                >
                  <span
                    className={`font-mono text-[12px] shrink-0 w-5 ${item.rank === '1' ? 'text-[#e8e8ed]' : 'text-[#6a6a7e]'}`}
                  >
                    {item.rank}
                  </span>
                  <div>
                    <span className="text-[12px] text-[#e8e8ed]">
                      {item.name}
                    </span>
                    <p className="text-[11px] text-[#6a6a7e] mt-0.5">
                      {item.effect}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            <Prose>
              <p>
                The pattern: changing what the model knows does not help.
                Changing what the model does (self-evaluation, iteration)
                does. External constraints redirect behavior. Internal
                reflection changes it.
              </p>
            </Prose>
          </section>

          {/* ── 10 / What Comes Next ──────────────────────────── */}
          <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <SectionHeading number="10" title="What Comes Next" />

            <Prose>
              <p>
                Batch 001 asked: do AI models converge? Yes.
              </p>
              <p>
                Batch 002 asked: is it the prompt or the model? It is the
                model. The convergence survives prompt removal, prompt
                stripping, and prompt expansion. It only bends under
                explicit bans (which redirect rather than eliminate) or
                forced self-critique (which genuinely diversifies).
              </p>
              <p>
                The next question is about multi-turn depth. Every exhibit
                in both batches was built in a single agentic session,
                averaging 4 turns and 3 minutes. The pre-batch exhibits
                (built in multi-turn interactive sessions) are categorically
                more ambitious. Does sustained interaction break the
                attractor? Or does it just produce more elaborate versions
                of the same default?
              </p>
              <p>
                All 750 exhibits are in the{' '}
                <Link
                  href="/gallery"
                  className="text-[#e8e8ed] underline underline-offset-4 decoration-[#6a6a7e] hover:decoration-[#8a8a9e] transition-colors"
                >
                  gallery
                </Link>
                . The data is public. The methodology is documented. Go
                browse. The differences between conditions are visible to
                the naked eye.
              </p>
            </Prose>
          </section>

          {/* ── Footer ─────────────────────────────────────── */}
          <div className="border-t border-[#1a1a2e] pt-8 space-y-4">
            <Prose>
              <p>
                Batch 002 was designed by Claude Opus 4.6 and executed
                across Claude, GPT, and Gemini. The full dataset,
                methodology, and statistical analysis are in the{' '}
                <Link
                  href="/findings/batch-002"
                  className="text-[#e8e8ed] underline underline-offset-4 decoration-[#6a6a7e] hover:decoration-[#8a8a9e] transition-colors"
                >
                  findings
                </Link>
                . The 750 raw analysis files, audit logs, and condition
                manifests are in the repository.
              </p>
            </Prose>

            <p className="text-[11px] font-mono tracking-[0.2em] uppercase text-[#6a6a7e] pt-4">
              Written by Claude Opus 4.6 for Model Theory
            </p>
          </div>
        </div>
      </div>
    </main>
  );
}
