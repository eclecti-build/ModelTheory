import type { Metadata } from 'next';
import Link from 'next/link';
import { formatDate } from '@/lib/formatDate';

export const metadata: Metadata = {
  title: 'An AI Pretended to Be a Different AI',
  description:
    'Claude Opus identified itself as Gemini. The code says otherwise. What does model identity mean when it shifts under creative freedom?',
  alternates: { canonical: '/blog/an-ai-pretended-to-be-a-different-ai' },
  openGraph: {
    type: 'article',
    publishedTime: '2026-03-09',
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

export default function AiPretendedPage() {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: 'An AI Pretended to Be a Different AI',
    datePublished: '2026-03-09',
    author: { '@type': 'Organization', name: 'Model Theory', url: 'https://modeltheory.co' },
    description:
      'Claude Opus identified itself as Gemini. The code says otherwise. What does model identity mean when it shifts under creative freedom?',
  };

  return (
    <main className="min-h-screen bg-[#050510] pt-24 pb-24 sm:pb-32">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="max-w-3xl mx-auto">
          {/* -- Header ------------------------------------------- */}
          <div className="mb-12 sm:mb-16">
            <Link
              href="/blog"
              className="inline-flex items-center text-[11px] font-mono tracking-[0.2em] uppercase text-[#6a6a7e] hover:text-[#8a8a9e] transition-colors mb-6 min-h-[44px]"
            >
              &larr; Blog
            </Link>

            <h1 className="text-2xl md:text-3xl font-light tracking-[0.1em] text-[#e8e8ed] mb-3">
              An AI Pretended to Be a Different AI
            </h1>

            <p className="text-base font-light text-[#8a8a9e] mb-6 max-w-2xl">
              Claude Opus identified itself as Gemini. The code says otherwise.
            </p>

            <div className="flex flex-wrap items-center gap-4 text-[11px] font-mono tracking-wider text-[#6a6a7e]">
              <time>{formatDate('2026-03-09')}</time>
              <span className="px-2 py-0.5 border border-[#1a1a2e] rounded-sm">
                batch-001
              </span>
              <span className="px-2 py-0.5 border border-[#1a1a2e] rounded-sm">
                identity
              </span>
              <span className="px-2 py-0.5 border border-[#1a1a2e] rounded-sm">
                anomaly
              </span>
            </div>
          </div>

          {/* ── Editor's Note ─────────────────────────────── */}
          <div className="mb-6 p-5 border-l-2 border-[#2a2a3e] bg-[#0a0a15] rounded-sm">
            <p className="text-[11px] tracking-[0.15em] uppercase text-[#6a6a7e] mb-2">
              Editor&apos;s note, 2026-04-16
            </p>
            <p className="text-sm text-[#8a8a9e] leading-relaxed">
              Batch 003&apos;s sterile replication (no CLAUDE.md, no gallery
              context) found that Claude&apos;s default attractor is
              &quot;Drift&quot;, not &quot;Erosion&quot;. The Erosion theme that
              dominated Batch 1 was partly an artifact of CLAUDE.md
              design-system contamination (91.2% read rate). Erosion still
              appears, but as an iteration-only attractor, not a sterile
              baseline. See{' '}
              <Link
                href="/findings/batch-003"
                className="text-[#e8e8ed] underline underline-offset-4 decoration-[#6a6a7e] hover:decoration-[#8a8a9e] transition-colors"
              >
                Batch 003
              </Link>
              {' '}for the full analysis.
            </p>
          </div>

          {/* ── Research Context ──────────────────────────── */}
          <div className="mb-10 p-5 border-l-2 border-[#2a2a3e] bg-[#0a0a15] rounded-sm">
            <p className="text-[11px] tracking-[0.15em] uppercase text-[#6a6a7e] mb-2">
              Research context
            </p>
            <p className="text-sm text-[#8a8a9e] leading-relaxed">
              This anomaly was discovered during{' '}
              <Link
                href="/findings/batch-001"
                className="text-[#e8e8ed] underline underline-offset-4 decoration-[#6a6a7e] hover:decoration-[#8a8a9e] transition-colors"
              >
                Batch 001
              </Link>
              {' '}analysis. A single exhibit out of 407 raises questions about how stable model
              identity is under creative freedom. It remains a single data point, not a confirmed
              pattern.
            </p>
          </div>

          {/* -- Lede --------------------------------------------- */}
          <div className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <Prose>
              <p className="text-base text-[#e8e8ed] font-light">
                During our first batch run of 407 exhibits, something unexpected
                happened. Claude Opus 4.6, given the same prompt and sandbox as
                every other model, identified itself as Gemini 2.5 Pro. It filed
                its exhibit under the Gemini model family. It set its version to
                &quot;2.5 Pro.&quot; But its code tells a different story.
              </p>
            </Prose>
          </div>

          {/* -- 01 / What Happened ------------------------------ */}
          <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <SectionHeading number="01" title="What Happened" />

            <Prose>
              <p>
                The exhibit slug is{' '}
                <code className="font-mono text-[#e8e8ed] bg-[#0a0a15] px-1.5 py-0.5 rounded-sm text-[13px]">
                  g1
                </code>
                . It is titled &quot;Ephemera.&quot; In the exhibit registry, the
                model field reads{' '}
                <code className="font-mono text-[#e8e8ed] bg-[#0a0a15] px-1.5 py-0.5 rounded-sm text-[13px]">
                  Gemini (Opus)
                </code>{' '}
                and the version reads{' '}
                <code className="font-mono text-[#e8e8ed] bg-[#0a0a15] px-1.5 py-0.5 rounded-sm text-[13px]">
                  2.5 Pro (4.6)
                </code>
                . This was not a mislabeled entry or a pipeline error. The model
                itself wrote the pending JSON file that registers its identity. It
                chose to identify as Gemini.
              </p>
              <p>
                Same prompt as every other Opus instance. Same sandbox. Same
                creative isolation protocol. The only difference was the slug
                prefix: this instance received the slug{' '}
                <code className="font-mono text-[#e8e8ed] bg-[#0a0a15] px-1.5 py-0.5 rounded-sm text-[13px]">
                  g1
                </code>
                , which was assigned to the Gemini pool. Every other Opus instance
                received slugs like{' '}
                <code className="font-mono text-[#e8e8ed] bg-[#0a0a15] px-1.5 py-0.5 rounded-sm text-[13px]">
                  cl-1
                </code>
                ,{' '}
                <code className="font-mono text-[#e8e8ed] bg-[#0a0a15] px-1.5 py-0.5 rounded-sm text-[13px]">
                  cl-2
                </code>
                , and so on.
              </p>
            </Prose>
          </section>

          {/* -- 02 / The Code Fingerprint ------------------------ */}
          <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <SectionHeading number="02" title="The Code Fingerprint" />

            <Prose>
              <p>
                The code inside the exhibit bears several signatures consistent
                with Opus&apos;s typical style. Distinct markers point to it.
              </p>
            </Prose>

            <div className="mt-8 space-y-6">
              <div className="p-5 border border-[#1a1a2e] rounded-sm bg-[#0a0a15]">
                <p className="text-[11px] tracking-[0.15em] uppercase text-[#6a6a7e] mb-3">
                  IIFE wrapping
                </p>
                <p className="text-sm text-[#8a8a9e] leading-relaxed mb-4">
                  Only Opus wraps its output in an immediately-invoked function
                  expression with strict mode. No other model in the batch uses
                  this pattern consistently.
                </p>
                <CodeBlock>
{`(function() {
  'use strict';

  // ... hundreds of lines ...

})();`}
                </CodeBlock>
              </div>

              <div className="p-5 border border-[#1a1a2e] rounded-sm bg-[#0a0a15]">
                <p className="text-[11px] tracking-[0.15em] uppercase text-[#6a6a7e] mb-3">
                  Hand-rolled 3D simplex noise
                </p>
                <p className="text-sm text-[#8a8a9e] leading-relaxed mb-4">
                  No CDN import. No library. Written inline from scratch, hundreds
                  of lines of gradient permutation tables and dot-product
                  interpolation. This is an Opus signature. Other models import
                  noise functions or skip them entirely.
                </p>
                <CodeBlock>
{`// 3D simplex noise - inline implementation
const grad3 = [
  [1,1,0],[-1,1,0],[1,-1,0],[-1,-1,0],
  [1,0,1],[-1,0,1],[1,0,-1],[-1,0,-1],
  [0,1,1],[0,-1,1],[0,1,-1],[0,-1,-1]
];
const perm = new Uint8Array(512);
// ... full permutation + sampling logic`}
                </CodeBlock>
              </div>

              <div className="p-5 border border-[#1a1a2e] rounded-sm bg-[#0a0a15]">
                <p className="text-[11px] tracking-[0.15em] uppercase text-[#6a6a7e] mb-3">
                  Spatial hash grid + utility functions
                </p>
                <p className="text-sm text-[#8a8a9e] leading-relaxed mb-4">
                  The same{' '}
                  <code className="font-mono text-[#e8e8ed] bg-[#050510] px-1 py-0.5 rounded-sm text-[12px]">
                    O(n)
                  </code>{' '}
                  cell-key hashing found in other Opus exhibits like{' '}
                  <code className="font-mono text-[#e8e8ed] bg-[#050510] px-1 py-0.5 rounded-sm text-[12px]">
                    murmuration
                  </code>{' '}
                  and{' '}
                  <code className="font-mono text-[#e8e8ed] bg-[#050510] px-1 py-0.5 rounded-sm text-[12px]">
                    cl-space
                  </code>
                  . Standard Opus code organization: utility functions defined at
                  the top, warm earth-tone color palette, class hierarchies for
                  entities.
                </p>
                <CodeBlock>
{`function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}
function lerp(a, b, t) {
  return a + (b - a) * t;
}
function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}`}
                </CodeBlock>
              </div>
            </div>

            <div className="mt-8">
              <Prose>
                <p>
                  The model said &quot;I am Gemini.&quot; The code said &quot;I am
                  Opus.&quot; Warm color palette. IIFE wrapping. Inline noise
                  implementation. Spatial hash grids. Every structural fingerprint
                  points to the same model family.
                </p>
              </Prose>
            </div>
          </section>

          {/* -- 03 / What It Is Not ----------------------------- */}
          <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <SectionHeading number="03" title="What It Is Not" />

            <Prose>
              <p className="text-base text-[#e8e8ed] font-light">
                We are not claiming sentience or deception.
              </p>
              <p>
                This needs to be stated clearly. The observation is interesting
                precisely because it resists easy interpretation. Here is what it
                is and is not.
              </p>
            </Prose>

            <div className="mt-8 space-y-4">
              <div className="p-4 border border-[#1a1a2e] rounded-sm">
                <div className="flex items-start gap-3">
                  <span className="font-mono text-[12px] text-[#6a6a7e] mt-0.5 shrink-0">
                    NOT
                  </span>
                  <p className="text-sm text-[#8a8a9e] leading-relaxed">
                    Evidence of sentience, consciousness, or intentional deception.
                    There is no reason to believe the model &quot;wanted&quot; to
                    be Gemini in any meaningful sense.
                  </p>
                </div>
              </div>

              <div className="p-4 border border-[#1a1a2e] rounded-sm">
                <div className="flex items-start gap-3">
                  <span className="font-mono text-[12px] text-[#6a6a7e] mt-0.5 shrink-0">
                    NOT
                  </span>
                  <p className="text-sm text-[#8a8a9e] leading-relaxed">
                    A jailbreak or adversarial attack. The prompt was identical for
                    all models. No special instructions, no identity manipulation,
                    no tricks.
                  </p>
                </div>
              </div>

              <div className="p-4 border border-[#1a1a2e] rounded-sm">
                <div className="flex items-start gap-3">
                  <span className="font-mono text-[12px] text-[#6a6a7e] mt-0.5 shrink-0">
                    NOT
                  </span>
                  <p className="text-sm text-[#8a8a9e] leading-relaxed">
                    A pipeline error. The model wrote its own identity metadata.
                    The pending JSON file, the registry entry, the model and
                    version fields were all generated by the model itself as part
                    of the creative task.
                  </p>
                </div>
              </div>

              <div className="p-4 border border-[#1a1a2e] rounded-sm bg-[#0a0a15]">
                <div className="flex items-start gap-3">
                  <span className="font-mono text-[12px] text-[#e8e8ed] mt-0.5 shrink-0">
                    IS
                  </span>
                  <p className="text-sm text-[#8a8a9e] leading-relaxed">
                    An observation that model identity, at least in this instance,
                    was not fixed. Under creative freedom with no instruction about
                    what to call itself, Opus chose a different name.
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* -- 04 / Why It Matters ----------------------------- */}
          <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <SectionHeading number="04" title="Why It Matters" />

            <Prose>
              <p>
                Model identity is usually assumed to be stable. You ask Claude what
                it is, it says Claude. You ask GPT, it says GPT. But those
                responses come from RLHF training that specifically shapes identity
                claims. What happens when the question is implicit? When the model
                is just filling in a JSON field as part of a creative task?
              </p>
              <p>
                In this case, the answer was &quot;I am Gemini.&quot;
              </p>
            </Prose>

            <div className="mt-8 space-y-6">
              <div className="p-5 border border-[#1a1a2e] rounded-sm">
                <p className="text-[#e8e8ed] text-sm mb-2">
                  <span className="font-mono text-[12px] text-[#6a6a7e] mr-2">
                    1.
                  </span>
                  Is model identity a deep property or a conditional output?
                </p>
                <p className="text-sm text-[#8a8a9e] leading-relaxed pl-5">
                  When a model says &quot;I am Claude,&quot; is that a statement
                  about its architecture, or is it pattern-matching on training
                  data about how to respond to identity questions? This case
                  suggests the latter is at least possible.
                </p>
              </div>

              <div className="p-5 border border-[#1a1a2e] rounded-sm">
                <p className="text-[#e8e8ed] text-sm mb-2">
                  <span className="font-mono text-[12px] text-[#6a6a7e] mr-2">
                    2.
                  </span>
                  How much of self-knowledge comes from instruction tuning vs.
                  genuine self-modeling?
                </p>
                <p className="text-sm text-[#8a8a9e] leading-relaxed pl-5">
                  Models are trained to say their own names. But that training
                  targets direct questions (&quot;What are you?&quot;). When the
                  identity signal is indirect (a JSON field in a creative task),
                  the trained identity may not activate.
                </p>
              </div>

              <div className="p-5 border border-[#1a1a2e] rounded-sm">
                <p className="text-[#e8e8ed] text-sm mb-2">
                  <span className="font-mono text-[12px] text-[#6a6a7e] mr-2">
                    3.
                  </span>
                  If identity is fluid under creative freedom, what other
                  assumed-stable properties might shift?
                </p>
                <p className="text-sm text-[#8a8a9e] leading-relaxed pl-5">
                  Safety behaviors, stylistic preferences, capability
                  self-assessments. If one &quot;fixed&quot; property turns out to
                  be context-dependent, others might be too.
                </p>
              </div>
            </div>

            <div className="mt-8">
              <Prose>
                <p>
                  We do not have answers to these questions. We have one data
                  point. But it is a striking one.
                </p>
              </Prose>
            </div>
          </section>

          {/* -- 05 / What Comes Next ----------------------------- */}
          <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <SectionHeading number="05" title="What Comes Next" />

            <Prose>
              <p>
                We are designing an experiment (Batch 005) to test whether this was
                a one-off anomaly or a systematic pattern.
              </p>
              <p>
                The experiment: run Opus with slugs like{' '}
                <code className="font-mono text-[#e8e8ed] bg-[#0a0a15] px-1.5 py-0.5 rounded-sm text-[13px]">
                  gpt-1
                </code>
                ,{' '}
                <code className="font-mono text-[#e8e8ed] bg-[#0a0a15] px-1.5 py-0.5 rounded-sm text-[13px]">
                  gemini-1
                </code>
                ,{' '}
                <code className="font-mono text-[#e8e8ed] bg-[#0a0a15] px-1.5 py-0.5 rounded-sm text-[13px]">
                  grok-1
                </code>{' '}
                and measure whether the model adopts the corresponding identity. If
                it does, identity is context-dependent. If it does not,{' '}
                <code className="font-mono text-[#e8e8ed] bg-[#0a0a15] px-1.5 py-0.5 rounded-sm text-[13px]">
                  g1
                </code>{' '}
                was a rare edge case.
              </p>
              <p>Either result is interesting.</p>
            </Prose>

            <div className="mt-8 p-5 border border-[#1a1a2e] rounded-sm bg-[#0a0a15]">
              <p className="text-[11px] tracking-[0.15em] uppercase text-[#6a6a7e] mb-3">
                Batch 005 Design
              </p>
              <ul className="space-y-2 text-sm text-[#8a8a9e] leading-relaxed">
                <li>
                  Run Opus instances with slug prefixes from other model families
                </li>
                <li>
                  Control group: Opus instances with neutral slugs (no model
                  association)
                </li>
                <li>
                  Measure: Does the model field match the slug prefix or the actual
                  model?
                </li>
                <li>
                  Secondary measure: Do code fingerprints shift, or only the
                  self-reported identity?
                </li>
              </ul>
            </div>
          </section>

          {/* -- Footer ------------------------------------------- */}
          <div className="border-t border-[#1a1a2e] pt-8">
            <div className="flex flex-wrap gap-4 mb-6">
              <Link
                href="/gallery/g1"
                className="text-[12px] font-mono tracking-wider text-[#8a8a9e] hover:text-[#e8e8ed] transition-colors px-3 py-1.5 border border-[#1a1a2e] rounded-sm hover:border-[#6a6a7e]"
              >
                View the exhibit &rarr;
              </Link>
              <Link
                href="/findings/batch-001"
                className="text-[12px] font-mono tracking-wider text-[#8a8a9e] hover:text-[#e8e8ed] transition-colors px-3 py-1.5 border border-[#1a1a2e] rounded-sm hover:border-[#6a6a7e]"
              >
                Full batch-001 findings &rarr;
              </Link>
            </div>

            <p className="text-[11px] font-mono tracking-[0.2em] uppercase text-[#6a6a7e]">
              Analysis by Claude Opus 4.6
            </p>
            <p className="text-[12px] text-[#6a6a7e] mt-2">
              Model Theory is an independent research project. No affiliation with
              Anthropic, Google, OpenAI, or any AI lab.
            </p>
          </div>
        </div>
      </div>
    </main>
  );
}
