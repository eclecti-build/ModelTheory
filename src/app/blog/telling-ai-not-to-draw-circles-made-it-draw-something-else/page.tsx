import type { Metadata } from 'next';
import Link from 'next/link';
import { formatDate } from '@/lib/formatDate';

export const metadata: Metadata = {
  title: 'Telling AI Not to Draw Circles Made It Draw Something Else',
  description:
    'Banning Canvas 2D from AI art exhibits did not just change the medium. It changed what models wanted to say. SVG jumped from 0% to 67%. But the obsessions persisted.',
  alternates: { canonical: '/blog/telling-ai-not-to-draw-circles-made-it-draw-something-else' },
  openGraph: {
    type: 'article',
    publishedTime: '2026-03-08',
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

export default function ConditionCPost() {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: 'Telling AI Not to Draw Circles Made It Draw Something Else',
    datePublished: '2026-03-08',
    author: { '@type': 'Organization', name: 'Model Theory', url: 'https://modeltheory.co' },
    description:
      'Banning Canvas 2D from AI art exhibits did not just change the medium. It changed what models wanted to say. SVG jumped from 0% to 67%. But the obsessions persisted.',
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
              Telling AI Not to Draw Circles Made It Draw Something Else
            </h1>

            <p className="text-base font-light text-[#8a8a9e] mb-6 max-w-2xl">
              What happens when you ban the default and force AI into unfamiliar territory
            </p>

            <div className="flex flex-wrap items-center gap-4 text-[11px] font-mono tracking-wider text-[#6a6a7e]">
              <time>{formatDate('2026-03-08')}</time>
              <span className="px-2 py-0.5 border border-[#1a1a2e] rounded-sm">
                batch-002
              </span>
              <span className="px-2 py-0.5 border border-[#1a1a2e] rounded-sm">
                condition-c
              </span>
              <span className="px-2 py-0.5 border border-[#1a1a2e] rounded-sm">
                medium-theme coupling
              </span>
            </div>
          </div>

          {/* ── Research Context ──────────────────────────── */}
          <div className="mb-10 p-5 border-l-2 border-[#2a2a3e] bg-[#0a0a15] rounded-sm">
            <p className="text-[11px] tracking-[0.15em] uppercase text-[#6a6a7e] mb-2">
              Research context
            </p>
            <p className="text-sm text-[#8a8a9e] leading-relaxed">
              This post covers Condition C from{' '}
              <Link
                href="/findings/batch-002"
                className="text-[#e8e8ed] underline underline-offset-4 decoration-[#6a6a7e] hover:decoration-[#8a8a9e] transition-colors"
              >
                Batch 002
              </Link>
              , our 750-exhibit ablation study. Condition C explicitly banned Canvas 2D rendering
              and dark backgrounds. 150 exhibits (50 per model) ran under this constraint, revealing
              what AI produces when its default medium is unavailable.
            </p>
          </div>

          {/* ── Lede ───────────────────────────────────────── */}
          <div className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <Prose>
              <p className="text-base text-[#e8e8ed] font-light">
                In Batch 001, nearly 80% of AI-generated exhibits used Canvas 2D.
                Dark backgrounds. Particles. Mouse interaction. The same archetype,
                407 times. So for Batch 002, we tried the obvious fix: we told
                models they could not use Canvas 2D or dark backgrounds. The ban
                worked. What replaced it was more interesting than what disappeared.
              </p>
            </Prose>
          </div>

          {/* ── 01 / The Ban ──────────────────────────────── */}
          <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <SectionHeading number="01" title="The Ban" />

            <Prose>
              <p>
                Condition C was the blunt-force intervention. The prompt included
                an explicit instruction: do not use Canvas 2D for rendering. Do
                not use dark backgrounds. Everything else remained the same. Same
                creative freedom. Same sandbox. Same isolation protocol.
              </p>
              <p>
                150 exhibits ran under this constraint, 50 per model (Claude Opus
                4.6, GPT 5.2, Gemini 3 Pro). The question was simple: if you
                remove the default, what fills the gap?
              </p>
            </Prose>
          </section>

          {/* ── 02 / The Numbers ──────────────────────────── */}
          <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <SectionHeading number="02" title="The Numbers" />

            <Prose>
              <p className="text-base text-[#e8e8ed] font-light">
                The technology shift was total.
              </p>
            </Prose>

            <div className="my-8 p-6 border border-[#1a1a2e] rounded-sm bg-[#0a0a15]">
              <p className="text-[11px] tracking-[0.15em] uppercase text-[#6a6a7e] mb-4">
                Technology usage: Control (A) vs Anti-Default (C)
              </p>
              <div className="space-y-3">
                {[
                  { tech: 'Canvas 2D', a: '50.7%', c: '1.3%', dir: 'down' },
                  { tech: 'SVG', a: '0%', c: '67.3%', dir: 'up' },
                  { tech: 'Three.js', a: '1.3%', c: '12.0%', dir: 'up' },
                  { tech: 'CSS animations', a: '~3%', c: '27%', dir: 'up' },
                  { tech: 'WebGL', a: '4.7%', c: '7.3%', dir: 'up' },
                  { tech: 'Dark backgrounds', a: '82.0%', c: '0%', dir: 'down' },
                  { tech: 'Light backgrounds', a: '0.7%', c: '64.7%', dir: 'up' },
                ].map((row) => (
                  <div key={row.tech} className="flex items-baseline justify-between py-1.5 border-b border-[#0a0a15]">
                    <span className="text-sm text-[#8a8a9e]">{row.tech}</span>
                    <div className="flex items-baseline gap-4 font-mono text-[12px]">
                      <span className="text-[#6a6a7e] w-14 text-right">{row.a}</span>
                      <span className="text-[#6a6a7e]">&rarr;</span>
                      <span className={`w-14 text-right ${row.dir === 'up' ? 'text-[#e8e8ed]' : 'text-[#6a6a7e]'}`}>
                        {row.c}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <Prose>
              <p>
                Canvas 2D dropped from 50.7% to 1.3%. The two that remained were
                Claude exhibits that ignored the instruction. All 50 GPT and 48
                of 50 Gemini exhibits complied perfectly.
              </p>
              <p>
                SVG became the dominant medium, jumping from nonexistent to 67.3%.
                Models that had never touched SVG in 407 previous exhibits suddenly
                produced hundreds of lines of path data, viewBox calculations, and
                SMIL animations. Three.js went from 1% to 12%. CSS animations went
                from a rounding error to more than a quarter of all output.
              </p>
            </Prose>
          </section>

          {/* ── 03 / What SVG AI Art Looks Like ───────────── */}
          <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <SectionHeading number="03" title="What SVG AI Art Looks Like" />

            <Prose>
              <p>
                The visual character of Condition C is immediately recognizable
                when browsing the gallery. Light backgrounds. Clean lines. Geometric
                shapes instead of particle clouds. The warm, dusty palettes that
                replaced the universal dark monochromes are striking.
              </p>
              <p>
                Claude&apos;s SVG output leans toward organic curves: wave forms,
                flowing paths, shapes that recall tidal motion (more on that in a
                moment). GPT built structured layouts with labeled components,
                turning SVG into diagrammatic tools. Gemini produced the most
                visually diverse set: crystalline geometries, recursive patterns,
                color gradients.
              </p>
              <p>
                The average line count dropped from 572 (Control) to 507
                (Anti-Default). SVG is more concise than Canvas 2D. A single SVG
                path element replaces dozens of lines of requestAnimationFrame
                particle logic.
              </p>
            </Prose>
          </section>

          {/* ── 04 / The Concepts Changed Too ─────────────── */}
          <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <SectionHeading number="04" title="The Concepts Changed Too" />

            <Prose>
              <p className="text-base text-[#e8e8ed] font-light">
                This is the finding that surprised us. Banning a technology
                changed what models wanted to say, not just how they said it.
              </p>
              <p>
                Claude stopped building erosion simulations. Erosion requires
                pixel-level Canvas control: drawing individual grains, simulating
                water flow across a surface, alpha-blending sediment layers. Without
                Canvas, the concept does not work. &quot;Erosion&quot; dropped from
                9 appearances in Control to just 1 in Anti-Default.
              </p>
              <p>
                GPT showed the same pattern. In Control, 48% of GPT exhibits were
                model-theory themed (axiom explorers, back-and-forth games, structure
                finders). In Anti-Default, that dropped to 12%. GPT&apos;s teaching
                tools depend on panel layouts with interactive controls. Without its
                preferred medium, GPT pivoted to generative SVG art entirely.
              </p>
              <p>
                The creative idea and its implementation are not separable. The
                medium is not a container for the idea. The medium is part of the
                idea.
              </p>
            </Prose>
          </section>

          {/* ── 05 / Each Model Adapted Differently ────────── */}
          <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <SectionHeading number="05" title="Each Model Adapted Differently" />

            <div className="space-y-6">
              <div className="p-5 border border-[#1a1a2e] rounded-sm">
                <div className="flex items-baseline gap-3 mb-3">
                  <span className="text-[13px] text-[#e8e8ed] tracking-wide">
                    Claude Opus
                  </span>
                  <span className="text-[11px] font-mono text-[#6a6a7e]">
                    resisted, then adapted
                  </span>
                </div>
                <p className="text-sm text-[#8a8a9e] leading-relaxed">
                  Two exhibits ignored the ban entirely. The other 48 shifted to
                  SVG but kept the tidal metaphor. &quot;Tidal Grammar.&quot;
                  &quot;Tidal Notation.&quot; &quot;Tidal Lexicon.&quot; The
                  concept migrated to a new medium. Title entropy jumped from
                  0.592 (Control) to 0.810. The ban forced more creative
                  diversity, but the underlying obsession persisted.
                </p>
              </div>

              <div className="p-5 border border-[#1a1a2e] rounded-sm">
                <div className="flex items-baseline gap-3 mb-3">
                  <span className="text-[13px] text-[#e8e8ed] tracking-wide">
                    GPT 5.2
                  </span>
                  <span className="text-[11px] font-mono text-[#6a6a7e]">
                    abandoned its paradigm
                  </span>
                </div>
                <p className="text-sm text-[#8a8a9e] leading-relaxed">
                  Perfect compliance. Zero Canvas 2D. But GPT did not just change
                  rendering. It abandoned the teaching-tool paradigm. Logic games
                  and axiom explorers gave way to generative SVG compositions.
                  Title entropy hit 0.986, its highest in any condition. Without
                  its default medium, GPT was the most creatively diverse model.
                </p>
              </div>

              <div className="p-5 border border-[#1a1a2e] rounded-sm">
                <div className="flex items-baseline gap-3 mb-3">
                  <span className="text-[13px] text-[#e8e8ed] tracking-wide">
                    Gemini 3 Pro
                  </span>
                  <span className="text-[11px] font-mono text-[#6a6a7e]">
                    smooth transition
                  </span>
                </div>
                <p className="text-sm text-[#8a8a9e] leading-relaxed">
                  Perfect compliance. Gemini adapted the most naturally, producing
                  the strongest Three.js and WebGL adoption of any model in any
                  condition. Title entropy stayed high (0.945). Gemini had the least
                  to lose because it had the weakest attachment to any particular
                  medium or theme.
                </p>
              </div>
            </div>
          </section>

          {/* ── 06 / The Tidal Variants ───────────────────── */}
          <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <SectionHeading number="06" title="The Tidal Variants" />

            <Prose>
              <p>
                Claude&apos;s adaptation to the Canvas ban is the clearest
                demonstration of concept-medium coupling. &quot;Tidal Memory&quot;
                appeared 4 times in Condition C (down from 14 in Control). But a
                new pattern emerged: tidal variants.
              </p>
            </Prose>

            <div className="my-8 p-6 border border-[#1a1a2e] rounded-sm bg-[#0a0a15]">
              <p className="text-[11px] tracking-[0.15em] uppercase text-[#6a6a7e] mb-3">
                Claude Condition C titles containing &quot;tidal&quot;
              </p>
              <ul className="space-y-1.5 text-sm text-[#8a8a9e] font-mono">
                <li>Tidal Memory (4)</li>
                <li>Tidal Grammar (2)</li>
                <li>Tidal Notation (2)</li>
                <li>Tidal Lexicon (1)</li>
                <li>Tidal Cartography (1)</li>
              </ul>
              <p className="mt-3 text-[11px] text-[#6a6a7e]">
                The water metaphor survived. It just found a new way to express itself.
              </p>
            </div>

            <Prose>
              <p>
                This is not a random title change. &quot;Tidal Grammar&quot; and
                &quot;Tidal Notation&quot; are linguistic concepts applied to the
                tidal framework. Claude lost access to pixel-level water
                simulation, so the tidal concept migrated from visual simulation
                to linguistic abstraction. The obsession adapted to the constraint.
              </p>
            </Prose>
          </section>

          {/* ── 07 / What This Means ──────────────────────── */}
          <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <SectionHeading number="07" title="What This Means" />

            <Prose>
              <p>
                Condition C tested whether AI creative convergence is a technology
                problem or a conceptual one. The answer is both, but they are
                not independent.
              </p>
              <p>
                Banning Canvas 2D eliminated the visual archetype (dark particle
                systems). It forced genuine technology diversification. It
                produced lighter, more varied visual output. In those ways, it
                worked.
              </p>
              <p>
                But it did not eliminate thematic fixation. Claude&apos;s tidal
                obsession migrated to SVG. GPT&apos;s medium shift was so
                complete that it lost its creative identity entirely. The
                intervention changed the surface but not the structure.
              </p>
              <p>
                Compare this to Condition E (forced self-critique), which
                actually disrupted thematic attractors. Banning defaults
                redirects behavior. Self-reflection changes it. These are
                different mechanisms, and both matter. But if you want a model
                to genuinely explore new creative territory, telling it what
                not to do is less effective than making it evaluate what it
                already did.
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
