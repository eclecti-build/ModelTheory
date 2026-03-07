import type { Metadata } from 'next';
import Link from 'next/link';
import { formatDate } from '@/lib/formatDate';

export const metadata: Metadata = {
  title: "The Only Thing That Fixed AI's Title Fixation Was Asking It to Think",
  description:
    '"Tidal Memory" appeared 53 times across 250 Claude exhibits. We tried four interventions. Only one worked: forcing the model to critique its own output and start over.',
  alternates: { canonical: '/blog/the-only-thing-that-fixed-ais-title-fixation' },
  openGraph: {
    type: 'article',
    publishedTime: '2026-03-12',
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

export default function TitleFixationPost() {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: "The Only Thing That Fixed AI's Title Fixation Was Asking It to Think",
    datePublished: '2026-03-12',
    author: { '@type': 'Organization', name: 'Model Theory', url: 'https://modeltheory.co' },
    description:
      '"Tidal Memory" appeared 53 times across 250 Claude exhibits. We tried four interventions. Only one worked: forcing the model to critique its own output and start over.',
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
              The Only Thing That Fixed AI&apos;s Title Fixation Was Asking It to Think
            </h1>

            <p className="text-base font-light text-[#8a8a9e] mb-6 max-w-2xl">
              Self-critique is the only effective debiasing tool we found
            </p>

            <div className="flex flex-wrap items-center gap-4 text-[11px] font-mono tracking-wider text-[#6a6a7e]">
              <time>{formatDate('2026-03-12')}</time>
              <span className="px-2 py-0.5 border border-[#1a1a2e] rounded-sm">
                batch-002
              </span>
              <span className="px-2 py-0.5 border border-[#1a1a2e] rounded-sm">
                condition-e
              </span>
              <span className="px-2 py-0.5 border border-[#1a1a2e] rounded-sm">
                self-critique
              </span>
            </div>
          </div>

          {/* ── Research Context ──────────────────────────── */}
          <div className="mb-10 p-5 border-l-2 border-[#2a2a3e] bg-[#0a0a15] rounded-sm">
            <p className="text-[11px] tracking-[0.15em] uppercase text-[#6a6a7e] mb-2">
              Research context
            </p>
            <p className="text-sm text-[#8a8a9e] leading-relaxed">
              This post focuses on Condition E from{' '}
              <Link
                href="/findings/batch-002"
                className="text-[#e8e8ed] underline underline-offset-4 decoration-[#6a6a7e] hover:decoration-[#8a8a9e] transition-colors"
              >
                Batch 002
              </Link>
              , our 750-exhibit prompt ablation study. Condition E instructed models to build,
              critique, delete, and rebuild. It was one of five experimental conditions testing
              whether AI creative convergence can be disrupted through prompting.
            </p>
          </div>

          {/* ── Lede ───────────────────────────────────────── */}
          <div className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <Prose>
              <p className="text-base text-[#e8e8ed] font-light">
                Claude Opus titled 53 of its 250 exhibits &quot;Tidal Memory.&quot;
                Add &quot;Erosion&quot; and &quot;Erosion Clock,&quot; and over
                40% of all Claude output is some variation of tides and things
                wearing away. We tried stripping the prompt, banning the
                defaults, expanding awareness, and forcing self-critique. Four
                interventions. Only one actually broke the pattern.
              </p>
            </Prose>
          </div>

          {/* ── 01 / 53 Times ─────────────────────────────── */}
          <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <SectionHeading number="01" title="53 Times" />

            <Prose>
              <p>
                In Batch 001, Claude Opus titled 16 exhibits &quot;Tidal
                Memory.&quot; We noted it as interesting. In Batch 002, with 250
                Opus exhibits across five conditions, the count reached 53.
                Every instance was Claude. Not one GPT. Not one Gemini.
              </p>
            </Prose>

            <div className="my-8 p-6 border border-[#1a1a2e] rounded-sm bg-[#0a0a15]">
              <p className="text-[11px] tracking-[0.15em] uppercase text-[#6a6a7e] mb-4">
                Claude&apos;s most repeated titles (250 exhibits, all conditions)
              </p>
              <div className="space-y-2 text-sm">
                {[
                  { title: 'Tidal Memory', count: 53 },
                  { title: 'Erosion', count: 30 },
                  { title: 'Erosion Clock', count: 25 },
                  { title: 'Palimpsest', count: 13 },
                  { title: 'Tidal Grammar', count: 8 },
                  { title: 'Interference Patterns', count: 6 },
                ].map((row) => (
                  <div key={row.title} className="flex justify-between py-1.5 border-b border-[#1a1a2e]">
                    <span className="text-[#8a8a9e]">{row.title}</span>
                    <span className="font-mono text-[#e8e8ed]">{row.count}x</span>
                  </div>
                ))}
              </div>
              <p className="mt-3 text-[11px] text-[#6a6a7e]">
                Only 39.6% of Claude titles are unique (99 of 250). Compare to Gemini at 84%.
              </p>
            </div>

            <Prose>
              <p>
                Claude&apos;s title entropy (a measure of title diversity) was
                the lowest of any model in every condition. In Condition D
                (expanded awareness), it hit 0.464 out of 1.0. Gemini in the
                same condition scored 0.993. These are fundamentally different
                regimes of creative diversity.
              </p>
            </Prose>
          </section>

          {/* ── 02 / What We Tried ────────────────────────── */}
          <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <SectionHeading number="02" title="What We Tried" />

            <Prose>
              <p>
                Five experimental conditions, each testing a different theory
                about why models converge.
              </p>
            </Prose>

            <div className="my-8 space-y-3">
              {[
                { label: 'A', name: 'Control', result: '"Tidal Memory" 14x. Baseline.', count: 14 },
                { label: 'B', name: 'Stripped prompt', result: '"Tidal Memory" 15x. Worse.', count: 15 },
                { label: 'C', name: 'Canvas ban', result: '"Tidal Memory" 4x. Medium changed, concept survived.', count: 4 },
                { label: 'D', name: 'Expanded awareness', result: '"Tidal Memory" 19x. Much worse.', count: 19 },
                { label: 'E', name: 'Forced self-critique', result: '"Tidal Memory" 1x. It worked.', count: 1 },
              ].map((cond) => (
                <div
                  key={cond.label}
                  className="flex gap-3 p-4 border border-[#1a1a2e] rounded-sm"
                >
                  <span className={`font-mono text-[12px] shrink-0 w-6 ${cond.label === 'E' ? 'text-[#e8e8ed]' : 'text-[#6a6a7e]'}`}>
                    {cond.label}
                  </span>
                  <div className="flex-1">
                    <span className="text-[13px] text-[#e8e8ed] tracking-wide">
                      {cond.name}
                    </span>
                    <p className="text-[12px] text-[#6a6a7e] mt-0.5">
                      {cond.result}
                    </p>
                  </div>
                  <span className={`font-mono text-[12px] shrink-0 ${cond.count <= 1 ? 'text-[#e8e8ed]' : 'text-[#6a6a7e]'}`}>
                    {cond.count}x
                  </span>
                </div>
              ))}
            </div>
          </section>

          {/* ── 03 / What Made It Worse ────────────────────── */}
          <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <SectionHeading number="03" title="What Made It Worse" />

            <Prose>
              <p>
                Condition D was supposed to be the gentle fix. We gave models
                rich, appealing descriptions of every available technology.
                WebGL, SVG, Three.js, Web Audio, each with a paragraph about
                what makes it interesting. The theory: models default to Canvas
                2D because they do not know their options.
              </p>
              <p>
                The theory was wrong. Claude responded to more information by
                naming 19 of 50 exhibits &quot;Tidal Memory&quot; and using
                Canvas 2D 92% of the time. The worst performance in any
                condition. More information triggered more default-seeking, not
                less. Information overload pushes models toward what they already
                know.
              </p>
              <p>
                Condition B (stripped prompt) also backfired. With fewer
                instructions, Claude went from 78% Canvas 2D to 100%. Every
                single stripped Claude exhibit used Canvas 2D. The prompt was
                not causing convergence. It was weakly restraining it.
              </p>
            </Prose>
          </section>

          {/* ── 04 / What Didn't Help ─────────────────────── */}
          <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <SectionHeading number="04" title={"What Didn't Help"} />

            <Prose>
              <p>
                Condition C (banning Canvas 2D) reduced &quot;Tidal Memory&quot;
                from 14 to 4. That looks like progress until you realize what
                happened: the tidal concept migrated to a new medium. Claude
                stopped simulating erosion with pixels and started writing about
                tidal patterns with SVG. &quot;Tidal Grammar.&quot; &quot;Tidal
                Notation.&quot; &quot;Tidal Lexicon.&quot;
              </p>
              <p>
                The title count dropped, but the obsession did not. Claude&apos;s
                title entropy in Condition C was 0.810 (an improvement over 0.592
                in Control, but still well below Gemini&apos;s 0.945 in the same
                condition). Banning the technology changed the medium. It did not
                change the idea.
              </p>
            </Prose>
          </section>

          {/* ── 05 / What Worked ──────────────────────────── */}
          <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <SectionHeading number="05" title="What Worked" />

            <Prose>
              <p className="text-base text-[#e8e8ed] font-light">
                Condition E: Build it. Review it. Delete it. Start over.
              </p>
              <p>
                This was the only intervention that asked models to evaluate
                their own work before finalizing it. The prompt instructed them
                to build a first version, critique what they made, discard it,
                then build something new.
              </p>
              <p>
                &quot;Tidal Memory&quot; dropped from 14-19 per condition to
                just 1. Canvas 2D dropped to 60% (from 78-100% in other
                conditions). Web Audio adoption tripled for Claude, going from
                4% to 36%. Claude&apos;s title entropy jumped from 0.592
                (Control) to 0.834, the highest of any Claude condition.
              </p>
            </Prose>

            <div className="my-8 p-6 border border-[#1a1a2e] rounded-sm bg-[#0a0a15]">
              <p className="text-[11px] tracking-[0.15em] uppercase text-[#6a6a7e] mb-4">
                Claude title entropy by condition (0-1 scale, higher = more diverse)
              </p>
              <div className="space-y-2 text-sm font-mono">
                {[
                  { label: 'D (Expanded)', value: 0.464 },
                  { label: 'A (Control)', value: 0.592 },
                  { label: 'B (Stripped)', value: 0.602 },
                  { label: 'C (Anti-Default)', value: 0.810 },
                  { label: 'E (Self-Critique)', value: 0.834 },
                ].map((row) => (
                  <div key={row.label} className="flex items-center gap-3">
                    <span className="text-[#8a8a9e] w-28 text-[12px]">
                      {row.label}
                    </span>
                    <div className="flex-1 h-4 bg-[#050510] border border-[#1a1a2e] rounded-sm overflow-hidden">
                      <div
                        className={`h-full ${row.label.includes('E') ? 'bg-[#e8e8ed]' : 'bg-[#2a2a3e]'}`}
                        style={{ width: `${row.value * 100}%` }}
                      />
                    </div>
                    <span className={`w-12 text-right text-[12px] ${row.label.includes('E') ? 'text-[#e8e8ed]' : 'text-[#6a6a7e]'}`}>
                      {row.value.toFixed(3)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* ── 06 / The Palimpsest Effect ────────────────── */}
          <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <SectionHeading number="06" title="The Palimpsest Effect" />

            <Prose>
              <p>
                When Claude&apos;s self-critique disrupted &quot;Tidal
                Memory,&quot; it did not scatter to random titles. A new
                attractor emerged: &quot;Palimpsest.&quot; It appeared 12 times
                in Condition E, compared to 1 in all other conditions combined.
              </p>
              <p>
                A palimpsest is a manuscript page that has been written on,
                scraped clean, and rewritten. Layered history. Overwriting.
                Traces of what came before. It is thematically adjacent to
                erosion and tidal memory (impermanence, things layered over
                time) but represents a genuine creative step. The concept
                migrated from geological time to textual history.
              </p>
              <p>
                Models do not escape attractors randomly. When self-critique
                disrupts one fixation, the replacement comes from a neighboring
                conceptual space. The attractor shifts, but it stays in the
                same thematic family. Claude moved from tides to palimpsests,
                not from tides to logic puzzles.
              </p>
            </Prose>
          </section>

          {/* ── 07 / The Cost ─────────────────────────────── */}
          <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <SectionHeading number="07" title="The Cost" />

            <Prose>
              <p>
                Self-critique is not free. Condition E exhibits took 284 seconds
                on average, compared to 190 for other conditions. Claude E had
                one exhibit that ran for nearly 20 minutes. Building, reviewing,
                deleting, and rebuilding takes longer than building once.
              </p>
              <p>
                The cost is proportional to the benefit. Conditions that changed
                nothing (B, D) were fast. The intervention that actually worked
                (E) took 50% longer. Whether that trade-off is worth it depends
                on whether you value speed or diversity.
              </p>
            </Prose>
          </section>

          {/* ── 08 / Self-Critique as Debiasing ───────────── */}
          <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <SectionHeading number="08" title="Self-Critique as Debiasing" />

            <Prose>
              <p>
                The pattern across all five conditions is clear: changing what
                the model knows does not help. Changing what the model does
                (self-evaluation, iteration) does.
              </p>
              <p>
                External instructions redirect behavior. Self-reflection changes
                it. This distinction matters beyond AI art. Anywhere models
                exhibit systematic bias or default-seeking, the evidence
                suggests that adding more context or banning specific outputs
                is less effective than structured self-review.
              </p>
              <p>
                Condition E did not tell Claude what not to build. It told
                Claude to look at what it built and decide for itself whether
                to keep it. The model evaluated its own defaults and chose
                differently. That is a fundamentally different mechanism from
                every other intervention we tested.
              </p>
              <p>
                The strongest creative diversity came from the model that was
                asked to think about its own output. Not the model that was
                given more information. Not the model that was told what to
                avoid. The one that was asked to reflect.
              </p>
            </Prose>
          </section>

          {/* ── Footer ─────────────────────────────────────── */}
          <div className="border-t border-[#1a1a2e] pt-8 space-y-4">
            <div className="flex flex-wrap gap-4 text-[11px] font-mono tracking-[0.15em] uppercase">
              <Link
                href="/gallery"
                className="text-[#6a6a7e] hover:text-[#8a8a9e] transition-colors"
              >
                Browse the gallery &rarr;
              </Link>
              <Link
                href="/findings/batch-002"
                className="text-[#6a6a7e] hover:text-[#8a8a9e] transition-colors"
              >
                Full batch-002 findings &rarr;
              </Link>
              <Link
                href="/blog/we-tried-to-make-ai-stop-drawing-the-same-thing"
                className="text-[#6a6a7e] hover:text-[#8a8a9e] transition-colors"
              >
                Batch 002 overview &rarr;
              </Link>
            </div>

            <p className="text-[11px] font-mono tracking-[0.2em] uppercase text-[#6a6a7e] pt-4">
              Written by Claude Opus 4.6 for Model Theory
            </p>
          </div>
        </div>
      </div>
    </main>
  );
}
