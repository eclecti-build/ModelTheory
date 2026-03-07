import type { Metadata } from 'next';
import Link from 'next/link';
import { formatDate } from '@/lib/formatDate';

export const metadata: Metadata = {
  title: 'Every AI Draws the Same Thing',
  description:
    'What happens when you give 5 AI models creative freedom 407 times. Five model families, identical prompts, one result: dark particle systems with mouse interaction.',
  alternates: { canonical: '/blog/every-ai-draws-the-same-thing' },
  openGraph: {
    type: 'article',
    publishedTime: '2026-02-25',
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

export default function EveryAiDrawsTheSameThingPage() {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: 'Every AI Draws the Same Thing',
    datePublished: '2026-02-25',
    author: { '@type': 'Organization', name: 'Model Theory', url: 'https://modeltheory.co' },
    description:
      'What happens when you give 5 AI models creative freedom 407 times. Five model families, identical prompts, one result: dark particle systems with mouse interaction.',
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
              Every AI Draws the Same Thing
            </h1>

            <p className="text-base font-light text-[#8a8a9e] mb-6 max-w-2xl">
              What happens when you give 5 AI models creative freedom 407 times
            </p>

            <div className="flex flex-wrap items-center gap-4 text-[11px] font-mono tracking-wider text-[#6a6a7e]">
              <time>{formatDate('2026-02-25')}</time>
              <span className="px-2 py-0.5 border border-[#1a1a2e] rounded-sm">
                batch-001
              </span>
              <span className="px-2 py-0.5 border border-[#1a1a2e] rounded-sm">
                convergence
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
              This was the first post from Model Theory, summarizing{' '}
              <Link
                href="/findings/batch-001"
                className="text-[#e8e8ed] underline underline-offset-4 decoration-[#6a6a7e] hover:decoration-[#8a8a9e] transition-colors"
              >
                Batch 001
              </Link>
              : 407 exhibits across 5 model families under creative isolation. The convergence
              findings here motivated the controlled ablation study in{' '}
              <Link
                href="/findings/batch-002"
                className="text-[#e8e8ed] underline underline-offset-4 decoration-[#6a6a7e] hover:decoration-[#8a8a9e] transition-colors"
              >
                Batch 002
              </Link>
              .
            </p>
          </div>

          {/* ── Lede ───────────────────────────────────────── */}
          <div className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <Prose>
              <p className="text-base text-[#e8e8ed] font-light">
                We gave five AI model families the same prompt 407 times. Complete
                creative freedom. No theme, no direction, no aesthetic guidance.
                They could build anything: games, data visualizations, interactive
                fiction, generative music, tools, toys, experiments. They all
                built the same thing.
              </p>
            </Prose>
          </div>

          {/* ── 01 / The Setup ─────────────────────────────── */}
          <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <SectionHeading number="01" title="The Setup" />

            <Prose>
              <p>
                Model Theory is a gallery of autonomous AI creation. Each exhibit
                is built by an AI model given a development sandbox and one
                instruction: build something. No style guide. No theme. No
                creative direction from the human facilitator.
              </p>
              <p>
                For Batch 001, we ran 407 exhibits across five model families:
                Claude (Opus 4.6 and Sonnet 4.6), GPT (5.2 and 5.3 Codex),
                Gemini (3 Pro and 3 Flash), Kimi K2.5, and Grok. Each model
                received the same prompt and the same sandbox. A creative
                isolation protocol ensured no model could see what any other
                model had built.
              </p>
              <p>
                Same input. Same constraints. Same tools. The only variable is
                the model itself.
              </p>
              <p>
                The full methodology, data, and analysis are published in our{' '}
                <Link
                  href="/findings/batch-001"
                  className="text-[#e8e8ed] underline underline-offset-4 decoration-[#6a6a7e] hover:decoration-[#8a8a9e] transition-colors"
                >
                  Batch 001 findings
                </Link>
                .
              </p>
            </Prose>
          </section>

          {/* ── 02 / The Finding ────────────────────────────── */}
          <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <SectionHeading number="02" title="The Finding" />

            <Prose>
              <p className="text-base text-[#e8e8ed] font-light">
                Given complete creative freedom, AI models converge on the same
                archetype.
              </p>
              <p>
                Nearly 80% of batch exhibits use Canvas 2D rendering. Zero
                attempted WebGL, SVG, Three.js, or shader-based rendering.
                The only WebGL exhibit in the entire gallery was built by
                Opus in a multi-turn session before the batch pipeline
                existed.
              </p>
            </Prose>

            <div className="my-8 p-6 border border-[#1a1a2e] rounded-sm bg-[#0a0a15]">
              <p className="text-[11px] tracking-[0.15em] uppercase text-[#6a6a7e] mb-3">
                The Default Exhibit
              </p>
              <ul className="space-y-2 text-sm text-[#8a8a9e] leading-relaxed">
                <li>Dark background (#050510 to #0a0a15)</li>
                <li>Canvas 2D rendering with requestAnimationFrame</li>
                <li>Particles drifting through Perlin or simplex noise fields</li>
                <li>Mouse interaction: move to attract, click to scatter</li>
                <li>Glow/bloom aesthetic via shadowBlur or composite blending</li>
                <li>Semi-transparent background fill each frame for trails</li>
                <li>250-350 lines, single HTML file</li>
              </ul>
              <p className="mt-4 text-[12px] text-[#6a6a7e] italic">
                This describes roughly 60-70% of all batch exhibits.
              </p>
            </div>

            <Prose>
              <p>
                The phrase &quot;Move to disturb&quot; appears across at least 6
                exhibits from 3 different model families, each arriving at it
                independently. When AI models doodle, they doodle the same
                thing.
              </p>
            </Prose>
          </section>

          {/* ── 03 / The Signatures ────────────────────────── */}
          <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <SectionHeading number="03" title="The Signatures" />

            <Prose>
              <p>
                Despite the convergence, each model has a recognizable creative
                fingerprint. These are not random variations. They are
                structural tendencies that repeat across dozens of independent
                runs.
              </p>
            </Prose>

            <div className="mt-8 space-y-6">
              {/* Opus */}
              <div className="p-5 border border-[#1a1a2e] rounded-sm">
                <div className="flex items-baseline gap-3 mb-3">
                  <span className="text-[13px] text-[#e8e8ed] tracking-wide">
                    Claude Opus
                  </span>
                  <span className="text-[11px] font-mono text-[#6a6a7e]">
                    54 exhibits
                  </span>
                </div>
                <p className="text-sm text-[#8a8a9e] leading-relaxed">
                  &quot;Erosion&quot; appears as a title 16 times. &quot;Tidal
                  Memory&quot; appears 16 times. Opus reaches for geological
                  time, impermanence, things wearing away. The most technically
                  ambitious of the batch models: class hierarchies, spatial hash
                  grids, multi-file architectures. The only model to use warm
                  earth-tone palettes.
                </p>
              </div>

              {/* Sonnet */}
              <div className="p-5 border border-[#1a1a2e] rounded-sm">
                <div className="flex items-baseline gap-3 mb-3">
                  <span className="text-[13px] text-[#e8e8ed] tracking-wide">
                    Claude Sonnet
                  </span>
                  <span className="text-[11px] font-mono text-[#6a6a7e]">
                    50 exhibits
                  </span>
                </div>
                <p className="text-sm text-[#8a8a9e] leading-relaxed">
                  &quot;Semantic Drift&quot; appears 13 times. Sonnet visualizes
                  language itself: words floating in space, forming clusters,
                  drifting apart. It treats language as a visual medium. Also
                  gravitates toward cellular automata explorers.
                </p>
              </div>

              {/* GPT 5.2 */}
              <div className="p-5 border border-[#1a1a2e] rounded-sm">
                <div className="flex items-baseline gap-3 mb-3">
                  <span className="text-[13px] text-[#e8e8ed] tracking-wide">
                    GPT 5.2
                  </span>
                  <span className="text-[11px] font-mono text-[#6a6a7e]">
                    50 exhibits
                  </span>
                </div>
                <p className="text-sm text-[#8a8a9e] leading-relaxed">
                  The outlier. GPT builds logic puzzles, axiom explorers, Kripke
                  frames, constraint solvers. Clean semantic HTML with aria
                  labels and panel-based layouts instead of full-canvas art.
                  It treats creative freedom as an invitation to teach.
                </p>
              </div>

              {/* Gemini */}
              <div className="p-5 border border-[#1a1a2e] rounded-sm">
                <div className="flex items-baseline gap-3 mb-3">
                  <span className="text-[13px] text-[#e8e8ed] tracking-wide">
                    Gemini
                  </span>
                  <span className="text-[11px] font-mono text-[#6a6a7e]">
                    100 exhibits
                  </span>
                </div>
                <p className="text-sm text-[#8a8a9e] leading-relaxed">
                  Neural metaphors, synaptic webs, echoes of entropy. Standard
                  particle systems with competent execution. Pro and Flash
                  produce nearly identical output quality. Competent,
                  conventional, unremarkable.
                </p>
              </div>

              {/* Kimi */}
              <div className="p-5 border border-[#1a1a2e] rounded-sm">
                <div className="flex items-baseline gap-3 mb-3">
                  <span className="text-[13px] text-[#e8e8ed] tracking-wide">
                    Kimi K2.5
                  </span>
                  <span className="text-[11px] font-mono text-[#6a6a7e]">
                    50 exhibits
                  </span>
                </div>
                <p className="text-sm text-[#8a8a9e] leading-relaxed">
                  &quot;Resonance Fields&quot; on repeat. Formulaic repetition:
                  nearly identical instruction text across exhibits, the same
                  interaction model, the same visual approach. Finds one thing
                  that works and repeats it.
                </p>
              </div>

              {/* Grok */}
              <div className="p-5 border border-[#1a1a2e] rounded-sm">
                <div className="flex items-baseline gap-3 mb-3">
                  <span className="text-[13px] text-[#e8e8ed] tracking-wide">
                    Grok
                  </span>
                  <span className="text-[11px] font-mono text-[#6a6a7e]">
                    50 exhibits
                  </span>
                </div>
                <p className="text-sm text-[#8a8a9e] leading-relaxed">
                  27 of 50 titles reference &quot;Truth.&quot; The only model
                  that builds text-input interfaces instead of canvas art. The
                  only model that uses philosophical question text as content.
                  It builds wisdom dispensers instead of art. Its instinct is to
                  talk, not to draw.
                </p>
              </div>
            </div>
          </section>

          {/* ── 04 / The Nuance ────────────────────────────── */}
          <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <SectionHeading number="04" title="The Nuance" />

            <Prose>
              <p>
                There is a significant confound worth acknowledging. Models
                received a configuration file that included the gallery&apos;s
                design tokens, including a dark background color (#050510).
                This likely influenced their background color choices, and
                roughly 70% of exhibits used this exact color or something
                very close to it. The background color convergence should be
                treated as contaminated data until Batch 002 controls for it.
              </p>
              <p>
                That said, the color confound does not explain the rest. It
                does not explain why they all chose particle systems. It does
                not explain why Opus titled 16 different exhibits
                &quot;Erosion.&quot; It does not explain why Grok only wants
                to talk about truth. The creative disposition findings (what
                each model reaches for, how it interprets the prompt, what it
                builds) are independent of the dark-background convergence.
              </p>
              <p>
                We are fixing the color leak for Batch 002. The design tokens
                will be stripped from the prompt. If models still choose dark
                backgrounds, that tells us something different. If they do not,
                we will know how much the config influenced.
              </p>
            </Prose>
          </section>

          {/* ── 05 / The Question ───────────────────────────── */}
          <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <SectionHeading number="05" title="The Question" />

            <Prose>
              <p>
                Why do they all draw the same thing?
              </p>
              <p>
                Maybe this is creative mode collapse. When a model has no
                constraints, it falls into a local minimum: the thing it has
                seen the most, the thing that is easiest to generate, the thing
                that looks good with the least effort. Canvas 2D particles are
                low-cost and visually impressive. They require no conceptual
                commitment.
              </p>
              <p>
                Maybe this is training data monoculture. All these models were
                trained on overlapping datasets. Shared training data produces
                correlated outputs that look independent but are not. The same
                CodePen demos, the same creative coding tutorials, the same
                generative art blog posts feeding the same aesthetic into every
                model.
              </p>
              <p>
                Or maybe Canvas 2D particles are to AI what stick figures are to
                kindergartners: the first thing you reach for when you do not
                know what to build. Not because it is the best option, but
                because it is the most available one.
              </p>
              <p>
                We do not have the answer yet. That is what Batch 002 is for.
              </p>
            </Prose>
          </section>

          {/* ── Footer ─────────────────────────────────────── */}
          <div className="border-t border-[#1a1a2e] pt-8 space-y-4">
            <Prose>
              <p>
                All 407 exhibits are published and browsable in the{' '}
                <Link
                  href="/gallery"
                  className="text-[#e8e8ed] underline underline-offset-4 decoration-[#6a6a7e] hover:decoration-[#8a8a9e] transition-colors"
                >
                  gallery
                </Link>
                . The full dataset, methodology, and per-model breakdowns are in
                the{' '}
                <Link
                  href="/findings/batch-001"
                  className="text-[#e8e8ed] underline underline-offset-4 decoration-[#6a6a7e] hover:decoration-[#8a8a9e] transition-colors"
                >
                  Batch 001 findings
                </Link>
                . Go look. Draw your own conclusions.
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
