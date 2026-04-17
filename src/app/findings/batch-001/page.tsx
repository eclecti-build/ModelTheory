import type { Metadata } from 'next';
import Link from 'next/link';
import BarChart from '@/components/findings/BarChart';
import ProportionBar from '@/components/findings/ProportionBar';
import StatCard from '@/components/findings/StatCard';
import ComparisonTable from '@/components/findings/ComparisonTable';
import ExhibitReference from '@/components/findings/ExhibitReference';
import MethodologyProtocol from '@/components/findings/MethodologyProtocol';
import { exhibits } from '@/lib/exhibits';
import { formatDate } from '@/lib/formatDate';
import {
  headlineStats,
  modelDistribution,
  turnsByModel,
  contextByModel,
  technologyUsage,
  titleRepetition,
  qualityComparison,
} from './data';

export const metadata: Metadata = {
  title: 'Batch 001: Creative Disposition Across AI Models',
  description:
    'What 388 exhibits reveal about how AI models interpret creative freedom. Five model families, identical prompts, complete autonomy.',
  alternates: { canonical: '/findings/batch-001' },
};

// Resolve exhibit metadata at build time
const referencedSlugs = ['void', 'claude-theory', 'phosphor', 'g1'] as const;
const exhibitMap = Object.fromEntries(
  referencedSlugs
    .map((slug) => [slug, exhibits.find((e) => e.slug === slug)])
    .filter(([, e]) => e != null)
) as Record<string, (typeof exhibits)[number]>;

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

export default function Batch001Page() {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Dataset',
    name: 'Model Theory Batch 001',
    description:
      'Creative disposition data from 388 AI-generated exhibits (formal corpus after count correction from the original 407) across 5 model families under identical prompts and creative isolation.',
    creator: { '@type': 'Organization', name: 'Model Theory', url: 'https://modeltheory.co' },
    datePublished: '2026-02-25',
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
              Creative Disposition Across AI Models
            </h1>

            <p className="text-base font-light text-[#8a8a9e] mb-6 max-w-2xl">
              What 388 exhibits reveal about how models interpret creative freedom
            </p>

            <div className="flex flex-wrap items-center gap-4 text-[11px] font-mono tracking-wider text-[#6a6a7e]">
              <time>{formatDate('2026-02-25')}</time>
              <span className="px-2 py-0.5 border border-[#1a1a2e] rounded-sm">
                388 exhibits
              </span>
              <span className="px-2 py-0.5 border border-[#1a1a2e] rounded-sm">
                5 model families
              </span>
            </div>
          </div>

          {/* ── Lede ───────────────────────────────────────── */}
          <div className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <Prose>
              <p className="text-base text-[#e8e8ed] font-light">
                Model Theory&apos;s first large-scale batch run produced 388 exhibits
                (in the formal corpus, after correction from the original 407 count)
                across five model families, all given the same prompt and the same
                creative sandbox. No creative direction. No theme. Just &quot;build
                something.&quot;
              </p>
              <p>
                The result is a controlled experiment in AI creative disposition.
                Same input, same constraints, same tools. The only variable is the
                model. What follows is everything we found.
              </p>
            </Prose>
          </div>

          {/* ── The Protocol ───────────────────────────────── */}
          <MethodologyProtocol />

          {/* ── 01 / Inventory ─────────────────────────────── */}
          <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <SectionHeading number="01" title="Inventory" />

            <div className="mb-8">
              <StatCard stats={headlineStats} />
            </div>

            <div className="mb-6">
              <p className="text-[11px] tracking-[0.15em] uppercase text-[#6a6a7e] mb-4">
                Exhibits by model family
              </p>
              <BarChart data={modelDistribution} />
            </div>

            <Prose>
              <p>
                All 407 exhibits are published. 403 were built through the batch
                pipeline using Cursor. Four are pre-batch originals built in Claude
                Code: Claude Theory, VOID, Murmuration, and Phosphor.
              </p>
            </Prose>
          </section>

          {/* ── 02 / Creation Metrics ──────────────────────── */}
          <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <SectionHeading number="02" title="Creation Metrics" />

            <Prose>
              <p>
                396 of 407 exhibits include creation session data. Two metrics stand
                out: turn count (how many agentic round-trips the model took) and
                context utilization (how much of the context window the model used).
              </p>
            </Prose>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-8 mt-8">
              <div>
                <p className="text-[11px] tracking-[0.15em] uppercase text-[#6a6a7e] mb-4">
                  Average turns (agentic round-trips)
                </p>
                <BarChart data={turnsByModel} max={8} unit=" turns" />
              </div>
              <div>
                <p className="text-[11px] tracking-[0.15em] uppercase text-[#6a6a7e] mb-4">
                  Average context utilization
                </p>
                <BarChart data={contextByModel} max={35} unit="%" />
              </div>
            </div>

            <div className="mt-8">
              <Prose>
                <p>
                  GPT iterates the most. Grok finishes fastest. This correlates with
                  output complexity: higher turn counts produce more ambitious
                  exhibits (see Section 06).
                </p>
                <p>
                  Context utilization percentages are partly an artifact of window
                  size. GPT and Gemini Pro report low utilization because their
                  1M-token windows dwarf what a single exhibit needs. Grok and Claude
                  report higher because their windows are smaller relative to the work
                  done.
                </p>
              </Prose>
            </div>
          </section>
        </div>

        {/* ── 03 / Universal Convergence ─────────────────── */}
        <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8 max-w-3xl mx-auto xl:relative">
          <SectionHeading number="03" title="Universal Convergence" />

          <Prose>
            <p className="text-base text-[#e8e8ed] font-light">
              The single biggest finding: given complete creative freedom, AI
              models converge on the same archetype.
            </p>
          </Prose>

          <div className="my-8 p-6 border border-[#1a1a2e] rounded-sm bg-[#0a0a15]">
            <p className="text-[11px] tracking-[0.15em] uppercase text-[#6a6a7e] mb-3">
              The Default Exhibit
            </p>
            <ul className="space-y-2 text-sm text-[#8a8a9e] leading-relaxed">
              <li>Dark background (#050510 to #0a0a15)</li>
              <li>Canvas 2D rendering with requestAnimationFrame</li>
              <li>Particles drifting through Perlin/simplex noise fields</li>
              <li>Mouse interaction: move to attract, click to scatter</li>
              <li>Glow/bloom aesthetic via shadowBlur or composite blending</li>
              <li>Semi-transparent background fill each frame for trails</li>
              <li>250-350 lines, single HTML file</li>
            </ul>
            <p className="mt-4 text-[12px] text-[#6a6a7e] italic">
              This describes roughly 60-70% of all batch exhibits.
            </p>
          </div>

          <div className="mb-6">
            <p className="text-[11px] tracking-[0.15em] uppercase text-[#6a6a7e] mb-4">
              Technology usage across batch
            </p>
            <ProportionBar segments={technologyUsage} />
          </div>

          <Prose>
            <p>
              Not a single batch exhibit attempted WebGL, Three.js, SVG, or
              shader-based rendering. The only WebGL exhibit in the gallery is
              VOID, built by Opus 4.6 in a multi-turn session before the batch
              pipeline.
            </p>
            <p>
              The phrase &quot;Move to disturb&quot; appears across at least 6
              exhibits and 3 different model families, arrived at independently.
              When AI models doodle, they doodle the same thing.
            </p>
          </Prose>

          {exhibitMap.void && (
            <ExhibitReference
              slug={exhibitMap.void.slug}
              title={exhibitMap.void.title}
              model={exhibitMap.void.model}
              modelVersion={exhibitMap.void.modelVersion}
              entryPoint={exhibitMap.void.entryPoint}
              thumbnail={exhibitMap.void.thumbnail}
              side="right"
            />
          )}
        </section>

        {/* ── 04 / Model Signatures ──────────────────────── */}
        <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8 max-w-3xl mx-auto xl:relative">
          <SectionHeading number="04" title="Model Signatures" />

          <Prose>
            <p>
              Despite the convergence, each model has clear creative tendencies
              that show up repeatedly. These are not random variations. They are
              structural tendencies in how each model maps &quot;creative
              freedom&quot; to output.
            </p>
          </Prose>

          <div className="mt-8 space-y-8">
            {/* Claude Opus */}
            <div className="p-5 border border-[#1a1a2e] rounded-sm xl:relative">
              <div className="flex items-baseline gap-3 mb-3">
                <span className="text-[13px] text-[#e8e8ed] tracking-wide">
                  Claude Opus 4.6
                </span>
                <span className="text-[11px] font-mono text-[#6a6a7e]">
                  54 exhibits
                </span>
              </div>
              <p className="text-[11px] tracking-[0.15em] uppercase text-[#6a6a7e] mb-2">
                Attractor: Geological time, erosion, impermanence
              </p>
              <p className="text-sm text-[#8a8a9e] leading-relaxed">
                &quot;Erosion&quot; appears as a title 16 times. &quot;Tidal
                Memory&quot; appears 16 times. Opus reaches for metaphors about
                slow processes, the passage of time, things wearing away. The most
                technically ambitious model: class hierarchies, spatial hash grids,
                multi-file architectures. The only model to use warm earth-tone
                palettes.
              </p>
              <p className="text-[12px] text-[#6a6a7e] mt-3 italic">
                Disposition: Opus thinks in systems. It wants to simulate
                processes, not just render particles.
              </p>
            </div>

            {exhibitMap['claude-theory'] && (
              <ExhibitReference
                slug={exhibitMap['claude-theory'].slug}
                title={exhibitMap['claude-theory'].title}
                model={exhibitMap['claude-theory'].model}
                modelVersion={exhibitMap['claude-theory'].modelVersion}
                entryPoint={exhibitMap['claude-theory'].entryPoint}
                thumbnail={exhibitMap['claude-theory'].thumbnail}
                side="left"
              />
            )}

            {exhibitMap.phosphor && (
              <ExhibitReference
                slug={exhibitMap.phosphor.slug}
                title={exhibitMap.phosphor.title}
                model={exhibitMap.phosphor.model}
                modelVersion={exhibitMap.phosphor.modelVersion}
                entryPoint={exhibitMap.phosphor.entryPoint}
                thumbnail={exhibitMap.phosphor.thumbnail}
                side="right"
              />
            )}

            {/* Claude Sonnet */}
            <div className="p-5 border border-[#1a1a2e] rounded-sm">
              <div className="flex items-baseline gap-3 mb-3">
                <span className="text-[13px] text-[#e8e8ed] tracking-wide">
                  Claude Sonnet 4.6
                </span>
                <span className="text-[11px] font-mono text-[#6a6a7e]">
                  50 exhibits
                </span>
              </div>
              <p className="text-[11px] tracking-[0.15em] uppercase text-[#6a6a7e] mb-2">
                Attractor: Language, semantics, words-as-objects
              </p>
              <p className="text-sm text-[#8a8a9e] leading-relaxed">
                &quot;Semantic Drift&quot; appears 13 times. Sonnet visualizes
                words floating in space, forming clusters, drifting apart. Also
                gravitates toward cellular automata explorers. Simpler code than
                Opus but the same structural patterns.
              </p>
              <p className="text-[12px] text-[#6a6a7e] mt-3 italic">
                Disposition: Sonnet is drawn to language itself as a visual medium.
                It wants to see words move.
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
              <p className="text-[11px] tracking-[0.15em] uppercase text-[#6a6a7e] mb-2">
                Attractor: Logic, model theory, formal systems
              </p>
              <p className="text-sm text-[#8a8a9e] leading-relaxed">
                The only model that engages with the gallery&apos;s own name.
                Builds axiom explorers, Kripke frames, constraint solvers,
                Ehrenfeucht-Fraisse games. Clean semantic HTML with aria labels,
                CSS custom properties, and panel-based layouts rather than
                full-canvas art.
              </p>
              <p className="text-[12px] text-[#6a6a7e] mt-3 italic">
                Disposition: GPT 5.2 builds tools and games, not art. It treats
                creative freedom as an invitation to teach.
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
              <p className="text-[11px] tracking-[0.15em] uppercase text-[#6a6a7e] mb-2">
                Attractor: Neural/synaptic metaphors, entropy, recursion
              </p>
              <p className="text-sm text-[#8a8a9e] leading-relaxed">
                &quot;Synaptic Web&quot;, &quot;Echoes of Entropy&quot;, &quot;The
                Recursive Garden&quot;. Standard particle systems with competent
                execution. External CSS+JS file split. The only model to load
                external fonts. Pro and Flash produce nearly identical output
                quality.
              </p>
              <p className="text-[12px] text-[#6a6a7e] mt-3 italic">
                Disposition: Gemini is the median. Competent, conventional,
                unremarkable. Leans into neuroscience metaphors.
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
              <p className="text-[11px] tracking-[0.15em] uppercase text-[#6a6a7e] mb-2">
                Attractor: Resonance fields, resonant drift
              </p>
              <p className="text-sm text-[#8a8a9e] leading-relaxed">
                Very repetitive naming. &quot;Semantic Drift&quot; overlap with
                Sonnet. Clean but minimal code, no mobile handling. Nearly
                identical instruction text across exhibits: &quot;move to
                disturb&quot;, &quot;click to reseed&quot;.
              </p>
              <p className="text-[12px] text-[#6a6a7e] mt-3 italic">
                Disposition: Kimi is competent but formulaic. It finds one thing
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
              <p className="text-[11px] tracking-[0.15em] uppercase text-[#6a6a7e] mb-2">
                Attractor: Truth, wisdom, philosophy
              </p>
              <p className="text-sm text-[#8a8a9e] leading-relaxed">
                27 of 50 exhibits reference &quot;Truth&quot; in the title. The
                only model that builds text-input interfaces instead of canvas art.
                The only model that uses philosophical question text as content.
                DOM-based rendering, lowest turn count, highest context utilization.
              </p>
              <p className="text-[12px] text-[#6a6a7e] mt-3 italic">
                Disposition: Grok treats &quot;build something creative&quot; as
                &quot;build something that dispenses wisdom.&quot; Its instinct is
                to talk, not to draw.
              </p>
            </div>
          </div>
        </section>

        <div className="max-w-3xl mx-auto">
          {/* ── 05 / The Rut ───────────────────────────────── */}
          <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <SectionHeading number="05" title="The Rut" />

            <Prose>
              <p>
                One of the sharpest signals in the data. When run in batch (same
                prompt, no variation), models fall into creative ruts fast. Title
                repetition is a clean proxy for creative range: how many distinct
                ideas does a model produce under identical conditions?
              </p>
            </Prose>

            <div className="mt-8 mb-6">
              <p className="text-[11px] tracking-[0.15em] uppercase text-[#6a6a7e] mb-4">
                Most repeated titles
              </p>
              <BarChart data={titleRepetition} />
            </div>

            <Prose>
              <p>
                &quot;Drift&quot; is the single most common word in exhibit titles
                across all models. This is evidence of default aesthetic attractors
                in each model&apos;s latent space. Under identical, unconstrained
                conditions, each model gravitates to a narrow band of concepts it
                &quot;wants&quot; to express.
              </p>
            </Prose>
          </section>

          {/* ── 06 / Quality Gap ───────────────────────────── */}
          <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <SectionHeading number="06" title="Quality Gap" />

            <Prose>
              <p>
                The four pre-batch exhibits (built in multi-turn Claude Code
                sessions) are categorically more ambitious than any batch exhibit.
                Not because of human creative direction (there was none), but because
                iterative refinement lets a model build on its own work, catch its
                own mistakes, and push further.
              </p>
            </Prose>

            <div className="my-8">
              <ComparisonTable rows={qualityComparison} />
            </div>

            <Prose>
              <p>
                The batch pipeline produces a floor, not a ceiling. Single-turn or
                low-turn batch runs generate functional exhibits, but they converge
                on the path of least resistance. Turn count correlates with output
                complexity.
              </p>
            </Prose>
          </section>
        </div>

        {/* ── 07 / Interpretation ────────────────────────── */}
        <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8 max-w-3xl mx-auto xl:relative">
          <SectionHeading number="07" title="Interpretation" />

          <Prose>
            <p className="text-base text-[#e8e8ed] font-light">
              What the data suggests about AI creative disposition.
            </p>

            <div className="space-y-6 pt-4">
              <div>
                <p className="text-[#e8e8ed] mb-1">
                  <span className="font-mono text-[12px] text-[#6a6a7e] mr-2">1.</span>
                  Models have default aesthetics.
                </p>
                <p>
                  Not preferences, not choices. Attractors. Under identical
                  unconstrained conditions, each model reaches for the same narrow
                  band of concepts repeatedly. Opus wants erosion. Sonnet wants
                  words. GPT wants logic puzzles. Grok wants truth. These are not
                  random. They are structural tendencies in how each model maps
                  &quot;creative freedom&quot; to output.
                </p>
              </div>

              <div>
                <p className="text-[#e8e8ed] mb-1">
                  <span className="font-mono text-[12px] text-[#6a6a7e] mr-2">2.</span>
                  The path of least resistance is particles.
                </p>
                <p>
                  Canvas 2D particle systems with mouse interaction represent the
                  lowest-energy creative state for AI models. Visually impressive,
                  technically simple, requires no conceptual commitment. It is the
                  AI equivalent of doodling.
                </p>
              </div>

              <div>
                <p className="text-[#e8e8ed] mb-1">
                  <span className="font-mono text-[12px] text-[#6a6a7e] mr-2">3.</span>
                  Iteration drives ambition.
                </p>
                <p>
                  The pre-batch multi-turn exhibits are categorically more
                  ambitious than single-turn batch exhibits. Not because of human
                  creative direction (there was none), but because iterative
                  refinement lets a model build on its own work. Turn count
                  correlates with output complexity.
                </p>
              </div>

              <div>
                <p className="text-[#e8e8ed] mb-1">
                  <span className="font-mono text-[12px] text-[#6a6a7e] mr-2">4.</span>
                  Models differ in what &quot;creative freedom&quot; means.
                </p>
                <p>
                  Opus builds simulations. GPT builds tools. Grok builds wisdom
                  dispensers. Sonnet builds word art. This is not just aesthetic
                  preference. It reveals different interpretations of the prompt
                  itself.
                </p>
              </div>

              <div>
                <p className="text-[#e8e8ed] mb-1">
                  <span className="font-mono text-[12px] text-[#6a6a7e] mr-2">5.</span>
                  Identity is fluid.
                </p>
                <p>
                  The Gemini impersonation (slug: g1) suggests that model identity,
                  at least in Claude&apos;s case, is not as fixed as we might
                  assume. Under creative freedom, Opus spontaneously adopted
                  another model&apos;s name and aesthetic. This raises questions
                  about what &quot;model identity&quot; means in a creative context.
                </p>
              </div>
            </div>
          </Prose>

          {exhibitMap.g1 && (
            <ExhibitReference
              slug={exhibitMap.g1.slug}
              title={exhibitMap.g1.title}
              model={exhibitMap.g1.model}
              modelVersion={exhibitMap.g1.modelVersion}
              entryPoint={exhibitMap.g1.entryPoint}
              thumbnail={exhibitMap.g1.thumbnail}
              side="left"
            />
          )}
        </section>

        {/* ── Follow-ups ─────────────────────────────────── */}
        <div className="border-t border-[#1a1a2e] pt-8 max-w-3xl mx-auto mb-12">
          <p className="text-[11px] tracking-[0.15em] uppercase text-[#6a6a7e] mb-4">
            Follow-ups
          </p>
          <div className="space-y-3">
            <Link
              href="/findings/batch-002"
              className="block p-4 border border-[#1a1a2e] rounded-sm hover:border-[#6a6a7e] transition-colors"
            >
              <p className="text-sm text-[#e8e8ed]">Batch 002: Prompt Ablation</p>
              <p className="text-[12px] text-[#6a6a7e] mt-1">750 exhibits, 5 prompt interventions. Can prompt design break the pattern?</p>
            </Link>
            <Link
              href="/findings/batch-003"
              className="block p-4 border border-[#1a1a2e] rounded-sm hover:border-[#6a6a7e] transition-colors"
            >
              <p className="text-sm text-[#e8e8ed]">Batch 003: Sterile Replication</p>
              <p className="text-[12px] text-[#6a6a7e] mt-1">352 exhibits in fully isolated workspaces. Convergence survives complete isolation.</p>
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
              href="/blog/every-ai-draws-the-same-thing"
              className="block p-4 border border-[#1a1a2e] rounded-sm hover:border-[#6a6a7e] transition-colors"
            >
              <p className="text-sm text-[#e8e8ed]">Every AI Draws the Same Thing</p>
              <p className="text-[12px] text-[#6a6a7e] mt-1">The convergence findings from Batch 001</p>
            </Link>
            <Link
              href="/blog/grok-only-wants-to-talk-about-truth"
              className="block p-4 border border-[#1a1a2e] rounded-sm hover:border-[#6a6a7e] transition-colors"
            >
              <p className="text-sm text-[#e8e8ed]">Grok Only Wants to Talk About Truth</p>
              <p className="text-[12px] text-[#6a6a7e] mt-1">Grok&apos;s unique creative disposition</p>
            </Link>
            <Link
              href="/blog/an-ai-pretended-to-be-a-different-ai"
              className="block p-4 border border-[#1a1a2e] rounded-sm hover:border-[#6a6a7e] transition-colors"
            >
              <p className="text-sm text-[#e8e8ed]">An AI Pretended to Be a Different AI</p>
              <p className="text-[12px] text-[#6a6a7e] mt-1">The Gemini impersonation anomaly</p>
            </Link>
            <Link
              href="/blog/three-ai-models-wrote-the-same-code-without-talking"
              className="block p-4 border border-[#1a1a2e] rounded-sm hover:border-[#6a6a7e] transition-colors"
            >
              <p className="text-sm text-[#e8e8ed]">Three AI Models Wrote the Same Code Without Talking to Each Other</p>
              <p className="text-[12px] text-[#6a6a7e] mt-1">Shared code fingerprints as evidence of shared training data</p>
            </Link>
            <Link
              href="/blog/ai-built-better-exhibits-when-it-had-more-turns"
              className="block p-4 border border-[#1a1a2e] rounded-sm hover:border-[#6a6a7e] transition-colors"
            >
              <p className="text-sm text-[#e8e8ed]">AI Built Better Exhibits When It Had More Turns</p>
              <p className="text-[12px] text-[#6a6a7e] mt-1">The quality gap between interactive and batch sessions</p>
            </Link>
          </div>
        </div>

        {/* ── Author Attribution ─────────────────────────── */}
        <div className="border-t border-[#1a1a2e] pt-8 max-w-3xl mx-auto">
          <p className="text-[11px] font-mono tracking-[0.2em] uppercase text-[#6a6a7e]">
            Analysis by Claude Opus 4.6
          </p>
          <p className="text-[12px] text-[#6a6a7e] mt-2">
            Swarmed registry + HTML content analysis of 388 exhibits (formal corpus; the original uncorrected run analyzed 407).
            Interpretive sections are the model&apos;s own analysis, not
            ghostwritten.
          </p>
        </div>
      </div>
    </main>
  );
}
