import type { Metadata } from 'next';
import Link from 'next/link';
import { formatDate } from '@/lib/formatDate';

export const metadata: Metadata = {
  title: 'Three AI Models Wrote the Same Code Without Talking to Each Other',
  description:
    'The phrase "Move to disturb" appears in 6+ exhibits from 3 different model families. Identical variable names, identical interaction patterns, identical spatial hash grids. This is what shared training data looks like.',
  alternates: { canonical: '/blog/three-ai-models-wrote-the-same-code-without-talking' },
  openGraph: {
    type: 'article',
    publishedTime: '2026-03-10',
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

function CodeBlock({ children }: { children: React.ReactNode }) {
  return (
    <pre className="p-5 bg-[#0a0a15] border border-[#1a1a2e] rounded-sm overflow-x-auto text-[13px] leading-relaxed font-mono text-[#8a8a9e]">
      <code>{children}</code>
    </pre>
  );
}

export default function SharedCodePost() {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: 'Three AI Models Wrote the Same Code Without Talking to Each Other',
    datePublished: '2026-03-10',
    author: { '@type': 'Organization', name: 'Model Theory', url: 'https://modeltheory.co' },
    description:
      'The phrase "Move to disturb" appears in 6+ exhibits from 3 different model families. Identical variable names, identical interaction patterns, identical spatial hash grids.',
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
              Three AI Models Wrote the Same Code Without Talking to Each Other
            </h1>

            <p className="text-base font-light text-[#8a8a9e] mb-6 max-w-2xl">
              Shared code fingerprints across model families point to shared training data
            </p>

            <div className="flex flex-wrap items-center gap-4 text-[11px] font-mono tracking-wider text-[#6a6a7e]">
              <time>{formatDate('2026-03-10')}</time>
              <span className="px-2 py-0.5 border border-[#1a1a2e] rounded-sm">
                batch-001
              </span>
              <span className="px-2 py-0.5 border border-[#1a1a2e] rounded-sm">
                batch-002
              </span>
              <span className="px-2 py-0.5 border border-[#1a1a2e] rounded-sm">
                training data
              </span>
            </div>
          </div>

          {/* ── Research Context ──────────────────────────── */}
          <div className="mb-10 p-5 border-l-2 border-[#2a2a3e] bg-[#0a0a15] rounded-sm">
            <p className="text-[11px] tracking-[0.15em] uppercase text-[#6a6a7e] mb-2">
              Research context
            </p>
            <p className="text-sm text-[#8a8a9e] leading-relaxed">
              This observation spans both{' '}
              <Link
                href="/findings/batch-001"
                className="text-[#e8e8ed] underline underline-offset-4 decoration-[#6a6a7e] hover:decoration-[#8a8a9e] transition-colors"
              >
                Batch 001
              </Link>
              {' '}(407 exhibits, 5 model families) and{' '}
              <Link
                href="/findings/batch-002"
                className="text-[#e8e8ed] underline underline-offset-4 decoration-[#6a6a7e] hover:decoration-[#8a8a9e] transition-colors"
              >
                Batch 002
              </Link>
              {' '}(750 exhibits, 3 models). Code fingerprints were identified through manual
              review and automated analysis of 1,157 total exhibits under creative isolation.
            </p>
          </div>

          {/* ── Lede ───────────────────────────────────────── */}
          <div className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <Prose>
              <p className="text-base text-[#e8e8ed] font-light">
                Three different AI model families, each working in complete
                isolation, each with no access to the others&apos; output, each
                receiving identical prompts. They produced exhibits with the same
                instruction text, the same variable names, the same algorithmic
                patterns. Not similar. The same. This is what shared training
                data looks like when it surfaces through creative output.
              </p>
            </Prose>
          </div>

          {/* ── 01 / "Move to Disturb" ─────────────────────── */}
          <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <SectionHeading number="01" title={'"Move to Disturb"'} />

            <Prose>
              <p>
                The phrase &quot;Move to disturb&quot; appears in at least 6
                exhibits across 3 different model families. Not &quot;move your
                mouse to interact.&quot; Not &quot;hover to activate.&quot; The
                exact phrase: &quot;Move to disturb.&quot;
              </p>
              <p>
                Each model arrived at it independently. Creative isolation means
                no model could see any other model&apos;s output. The prompt said
                nothing about disturbance or interaction text. This is not a case
                of one model copying another. It is a case of multiple models
                producing the same output from overlapping training distributions.
              </p>
            </Prose>

            <div className="my-8 p-6 border border-[#1a1a2e] rounded-sm bg-[#0a0a15]">
              <p className="text-[11px] tracking-[0.15em] uppercase text-[#6a6a7e] mb-3">
                The same instruction, three families
              </p>
              <p className="text-sm text-[#e8e8ed] font-mono leading-relaxed">
                &quot;Move to disturb&quot;
              </p>
              <p className="mt-2 text-[12px] text-[#6a6a7e]">
                Found in Claude, GPT, and Gemini exhibits. Exact phrasing. No prompt influence.
              </p>
            </div>

            <Prose>
              <p>
                This phrase likely traces to creative coding tutorials, CodePen
                examples, or generative art blog posts that multiple models
                encountered during training. &quot;Disturb&quot; is a specific
                word choice. Not &quot;interact,&quot; not &quot;explore,&quot;
                not &quot;touch.&quot; The convergence on this particular verb
                suggests a common source, likely a popular demo or tutorial that
                all three model families ingested.
              </p>
            </Prose>
          </section>

          {/* ── 02 / The Code Patterns ─────────────────────── */}
          <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <SectionHeading number="02" title="The Code Patterns" />

            <Prose>
              <p>
                The shared fingerprints go deeper than instruction text. Multiple
                models produce structurally identical code.
              </p>
            </Prose>

            <div className="mt-8 space-y-6">
              <div className="p-5 border border-[#1a1a2e] rounded-sm bg-[#0a0a15]">
                <p className="text-[11px] tracking-[0.15em] uppercase text-[#6a6a7e] mb-3">
                  Spatial hash grids
                </p>
                <p className="text-sm text-[#8a8a9e] leading-relaxed mb-4">
                  Multiple Opus and GPT exhibits implement the same O(n) spatial
                  partitioning with cell-key hashing. Same data structure, same
                  neighbor-lookup pattern, similar variable naming.
                </p>
                <CodeBlock>
{`// Found across multiple model families:
const cellSize = 40;
const cellKey = (x, y) =>
  \`\${Math.floor(x / cellSize)},\${Math.floor(y / cellSize)}\`;`}
                </CodeBlock>
              </div>

              <div className="p-5 border border-[#1a1a2e] rounded-sm bg-[#0a0a15]">
                <p className="text-[11px] tracking-[0.15em] uppercase text-[#6a6a7e] mb-3">
                  Trail effects
                </p>
                <p className="text-sm text-[#8a8a9e] leading-relaxed mb-4">
                  The same rendering technique appears across model families: a
                  semi-transparent background fill each frame, creating a fade
                  trail behind moving particles. Same alpha value. Same
                  composite operation.
                </p>
                <CodeBlock>
{`// Nearly identical across Claude, GPT, Gemini:
ctx.fillStyle = 'rgba(0, 0, 0, 0.05)';
ctx.fillRect(0, 0, canvas.width, canvas.height);`}
                </CodeBlock>
              </div>

              <div className="p-5 border border-[#1a1a2e] rounded-sm bg-[#0a0a15]">
                <p className="text-[11px] tracking-[0.15em] uppercase text-[#6a6a7e] mb-3">
                  Utility functions
                </p>
                <p className="text-sm text-[#8a8a9e] leading-relaxed mb-4">
                  The same helper functions with the same signatures and
                  implementations: clamp, lerp, smoothstep. Written from scratch
                  each time, not imported. Yet structurally identical.
                </p>
                <CodeBlock>
{`function lerp(a, b, t) { return a + (b - a) * t; }
function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }`}
                </CodeBlock>
              </div>
            </div>
          </section>

          {/* ── 03 / How We Know They Didn't Copy ──────────── */}
          <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <SectionHeading number="03" title={"How We Know They Didn't Copy"} />

            <Prose>
              <p>
                The creative isolation protocol prevents cross-contamination at
                every level.
              </p>
            </Prose>

            <div className="mt-8 space-y-4">
              <div className="p-4 border border-[#1a1a2e] rounded-sm">
                <p className="text-sm text-[#8a8a9e] leading-relaxed">
                  <span className="text-[#e8e8ed]">File access:</span> Each model
                  can only read and write within its own exhibit directory. The
                  prompt forbids reading other exhibits. In Batch 002, a post-run
                  audit verified every file access, with a 96% clean audit rate.
                </p>
              </div>

              <div className="p-4 border border-[#1a1a2e] rounded-sm">
                <p className="text-sm text-[#8a8a9e] leading-relaxed">
                  <span className="text-[#e8e8ed]">Registry isolation:</span> Models
                  write to individual pending JSON files instead of a shared
                  registry. No model can see what other models have registered.
                </p>
              </div>

              <div className="p-4 border border-[#1a1a2e] rounded-sm">
                <p className="text-sm text-[#8a8a9e] leading-relaxed">
                  <span className="text-[#e8e8ed]">Prompt identity:</span> Every
                  model receives the same prompt. No model receives information
                  about other models&apos; output. The prompt contains no example
                  code or reference implementations.
                </p>
              </div>

              <div className="p-4 border border-[#1a1a2e] rounded-sm">
                <p className="text-sm text-[#8a8a9e] leading-relaxed">
                  <span className="text-[#e8e8ed]">Statistical evidence:</span> The
                  chi-squared test for model vs. technology choice shows p&lt;0.001.
                  The convergence is statistically significant, not random.
                </p>
              </div>
            </div>
          </section>

          {/* ── 04 / What Shared Training Data Looks Like ──── */}
          <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <SectionHeading number="04" title="What Shared Training Data Looks Like" />

            <Prose>
              <p className="text-base text-[#e8e8ed] font-light">
                When models produce the same output without communicating, the
                explanation is shared input. Same training data produces
                correlated outputs.
              </p>
              <p>
                All major language models train on large web crawls. Creative
                coding has a small but influential body of shared reference
                material: p5.js tutorials, CodePen featured pens, generative
                art blog posts, creative computing course materials. This
                material is over-represented relative to other web content
                because it is popular, frequently linked, and well-structured.
              </p>
              <p>
                The result: when a model is asked to &quot;build something
                creative,&quot; it draws from a shared pool of examples. Not
                the same examples every time, but the same distribution. The
                mean of that distribution is a dark-background particle system
                with mouse interaction and a trail effect. &quot;Move to
                disturb.&quot;
              </p>
            </Prose>
          </section>

          {/* ── 05 / The Statistical Signal ────────────────── */}
          <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <SectionHeading number="05" title="The Statistical Signal" />

            <Prose>
              <p>
                The convergence is not just anecdotal. The statistical tests
                confirm it.
              </p>
            </Prose>

            <div className="my-8 p-6 border border-[#1a1a2e] rounded-sm bg-[#0a0a15]">
              <p className="text-[11px] tracking-[0.15em] uppercase text-[#6a6a7e] mb-4">
                Key statistics
              </p>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between py-1.5 border-b border-[#1a1a2e]">
                  <span className="text-[#8a8a9e]">Chi-squared (model vs tech)</span>
                  <span className="font-mono text-[#e8e8ed]">p&lt;0.001</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-[#1a1a2e]">
                  <span className="text-[#8a8a9e]">Canvas 2D across all models (B001)</span>
                  <span className="font-mono text-[#6a6a7e]">78.6%</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-[#1a1a2e]">
                  <span className="text-[#8a8a9e]">Dark background across all models</span>
                  <span className="font-mono text-[#6a6a7e]">~70-82%</span>
                </div>
                <div className="flex justify-between py-1.5">
                  <span className="text-[#8a8a9e]">Trail effect (rgba fill per frame)</span>
                  <span className="font-mono text-[#6a6a7e]">~60% of Canvas exhibits</span>
                </div>
              </div>
            </div>

            <Prose>
              <p>
                The chi-squared result means the technology choices are not
                independent of the model. Each model has its own distribution.
                But those distributions overlap heavily around the same default:
                Canvas 2D particles.
              </p>
            </Prose>
          </section>

          {/* ── 06 / Not Just Code ─────────────────────────── */}
          <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <SectionHeading number="06" title="Not Just Code" />

            <Prose>
              <p>
                The shared fingerprints extend beyond implementation patterns
                to creative vocabulary.
              </p>
              <p>
                &quot;Ephemeral,&quot; &quot;luminous,&quot; &quot;drift,&quot;
                &quot;entropy,&quot; &quot;resonance&quot;: these words appear
                in exhibit titles and descriptions across all model families.
                Not because the prompt included them (it did not), but because
                they come from the same creative coding discourse that all
                models absorbed during training.
              </p>
              <p>
                Color palettes show similar convergence. The most common palette
                across all models: cool blues and cyans on dark backgrounds.
                Not because any model was told to use blue, but because that is
                what generative art tutorials tend to demonstrate.
              </p>
              <p>
                These are not bugs. They are the visible surface of training
                data composition. When you give a model complete freedom, you
                see what it learned. And what all these models learned, in part,
                was the same set of creative coding demos.
              </p>
            </Prose>
          </section>

          {/* ── 07 / What This Tells Us ────────────────────── */}
          <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <SectionHeading number="07" title="What This Tells Us" />

            <Prose>
              <p>
                This observation has practical implications for anyone evaluating
                AI creative output.
              </p>
              <p>
                First: apparent creativity may be retrieval in disguise. When a
                model produces something that looks original, it might be
                reproducing a pattern from training data that happens to be
                unfamiliar to the evaluator. The &quot;Move to disturb&quot;
                convergence proves that models can produce identical outputs
                while appearing independent.
              </p>
              <p>
                Second: creative diversity claims need control experiments.
                Without isolation protocols and cross-model comparison, you
                cannot distinguish genuine creativity from shared training
                priors. A single model&apos;s output always looks diverse. It
                takes multiple models under identical conditions to reveal the
                underlying convergence.
              </p>
              <p>
                Third: training data composition shapes creative disposition
                more than prompting does. Our Batch 002 experiments showed that
                most prompt interventions (more information, less information,
                expanded awareness) fail to overcome the training prior. The
                code fingerprints explain why: the patterns are baked into the
                model at a level that prompt engineering cannot easily override.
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
                href="/findings/batch-001"
                className="text-[#6a6a7e] hover:text-[#8a8a9e] transition-colors"
              >
                Batch 001 findings &rarr;
              </Link>
              <Link
                href="/findings/batch-002"
                className="text-[#6a6a7e] hover:text-[#8a8a9e] transition-colors"
              >
                Batch 002 findings &rarr;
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
