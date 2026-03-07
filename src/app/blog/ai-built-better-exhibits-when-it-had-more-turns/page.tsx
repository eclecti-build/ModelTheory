import type { Metadata } from 'next';
import Link from 'next/link';
import { formatDate } from '@/lib/formatDate';

export const metadata: Metadata = {
  title: 'AI Built Better Exhibits When It Had More Turns',
  description:
    'Pre-batch multi-turn exhibits are categorically more ambitious than single-turn batch output. But within batches, more turns do not help. R-squared = 0.00007.',
  alternates: { canonical: '/blog/ai-built-better-exhibits-when-it-had-more-turns' },
  openGraph: {
    type: 'article',
    publishedTime: '2026-03-18',
  },
};

function SectionHeading({ number, title }: { number: string; title: string }) {
  return (
    <h2 className="flex items-baseline gap-3 mb-6">
      <span className="font-mono text-[12px] text-[#6a6a7e] tracking-wider">{number}</span>
      <span className="text-lg font-light tracking-[0.1em] uppercase text-[#e8e8ed]">{title}</span>
    </h2>
  );
}

function Prose({ children }: { children: React.ReactNode }) {
  return (
    <div className="max-w-2xl space-y-4 text-sm leading-relaxed text-[#8a8a9e]">{children}</div>
  );
}

export default function MultiTurnPost() {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: 'AI Built Better Exhibits When It Had More Turns',
    datePublished: '2026-03-18',
    author: { '@type': 'Organization', name: 'Model Theory', url: 'https://modeltheory.co' },
    description:
      'Pre-batch multi-turn exhibits are categorically more ambitious than single-turn batch output. But within batches, more turns do not help.',
  };

  return (
    <main className="min-h-screen bg-[#050510] pt-24 pb-24 sm:pb-32">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="max-w-3xl mx-auto">
          <div className="mb-12 sm:mb-16">
            <Link href="/blog" className="inline-flex items-center text-[11px] font-mono tracking-[0.2em] uppercase text-[#6a6a7e] hover:text-[#8a8a9e] transition-colors mb-6 min-h-[44px]">&larr; Blog</Link>
            <h1 className="text-2xl md:text-3xl font-light tracking-[0.1em] text-[#e8e8ed] mb-3">AI Built Better Exhibits When It Had More Turns</h1>
            <p className="text-base font-light text-[#8a8a9e] mb-6 max-w-2xl">Multi-turn sessions produce categorically different work. But more turns within a single session do not help.</p>
            <div className="flex flex-wrap items-center gap-4 text-[11px] font-mono tracking-wider text-[#6a6a7e]">
              <time>{formatDate('2026-03-18')}</time>
              <span className="px-2 py-0.5 border border-[#1a1a2e] rounded-sm">batch-001</span>
              <span className="px-2 py-0.5 border border-[#1a1a2e] rounded-sm">batch-002</span>
              <span className="px-2 py-0.5 border border-[#1a1a2e] rounded-sm">multi-turn</span>
            </div>
          </div>

          <div className="mb-10 p-5 border-l-2 border-[#2a2a3e] bg-[#0a0a15] rounded-sm">
            <p className="text-[11px] tracking-[0.15em] uppercase text-[#6a6a7e] mb-2">Research context</p>
            <p className="text-sm text-[#8a8a9e] leading-relaxed">
              This post compares the pre-batch interactive exhibits with the 1,157 batch exhibits from{' '}
              <Link href="/findings/batch-001" className="text-[#e8e8ed] underline underline-offset-4 decoration-[#6a6a7e] hover:decoration-[#8a8a9e] transition-colors">Batch 001</Link>
              {' '}and{' '}
              <Link href="/findings/batch-002" className="text-[#e8e8ed] underline underline-offset-4 decoration-[#6a6a7e] hover:decoration-[#8a8a9e] transition-colors">Batch 002</Link>
              . The quality gap between interactive and automated creation raises questions about what models need to produce their best work.
            </p>
          </div>

          <div className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <Prose>
              <p className="text-base text-[#e8e8ed] font-light">
                The gallery has two tiers of exhibits and everyone can see the difference. The pre-batch exhibits (built in interactive, multi-turn sessions) include WebGL renderers, generative music engines, procedural landscapes, and multi-file architectures. The batch exhibits (built in single automated sessions averaging 4 turns) are mostly Canvas 2D particle systems. The quality gap is not subtle.
              </p>
            </Prose>
          </div>

          <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <SectionHeading number="01" title="Two Tiers" />
            <Prose>
              <p>Before the batch pipeline existed, exhibits were built in interactive sessions. A human facilitator provided technical support (not creative direction) while the model iterated on its exhibit across 10-30 turns. These sessions produced the gallery&apos;s most ambitious work: the Void (the gallery&apos;s generative canvas), WebGL particle systems, procedural music generators.</p>
              <p>The batch pipeline changed the economics. 407 exhibits in Batch 001, 750 in Batch 002, each built in a single automated session averaging 4 turns. The volume is enormous. The ambition is not.</p>
            </Prose>
            <div className="my-8 p-6 border border-[#1a1a2e] rounded-sm bg-[#0a0a15]">
              <p className="text-[11px] tracking-[0.15em] uppercase text-[#6a6a7e] mb-4">Pre-batch vs batch comparison</p>
              <div className="space-y-2 text-sm">
                {[
                  { metric: 'Average turns', pre: '15-30', batch: '4.4' },
                  { metric: 'Average LOC', pre: '800+', batch: '432 (B001) / 564 (B002)' },
                  { metric: 'WebGL usage', pre: 'Common', batch: '0.2% (B001) / 4.7% (B002)' },
                  { metric: 'Multi-file architecture', pre: 'Frequent', batch: 'Rare' },
                  { metric: 'Web Audio', pre: 'Common', batch: '15.5% (B001) / 43% (B002)' },
                ].map((row) => (
                  <div key={row.metric} className="flex items-baseline justify-between py-1.5 border-b border-[#1a1a2e]">
                    <span className="text-[#8a8a9e]">{row.metric}</span>
                    <div className="flex gap-6 font-mono text-[12px]">
                      <span className="text-[#e8e8ed] w-24 text-right">{row.pre}</span>
                      <span className="text-[#6a6a7e] w-40 text-right">{row.batch}</span>
                    </div>
                  </div>
                ))}
              </div>
              <div className="flex justify-end gap-6 mt-2 text-[10px] text-[#6a6a7e] font-mono">
                <span className="w-24 text-right">interactive</span>
                <span className="w-40 text-right">batch</span>
              </div>
            </div>
          </section>

          <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <SectionHeading number="02" title="The R-Squared Problem" />
            <Prose>
              <p>Within the batch pipeline, more turns do not produce better exhibits. The regression of turns vs lines of code gives R-squared = 0.00007. That is effectively zero correlation. An exhibit built in 2 turns is statistically indistinguishable from one built in 8 turns.</p>
              <p>This seems contradictory. Interactive sessions clearly produce better work. But within the batch, more turns do not help. The explanation is that batch turns are different from interactive turns.</p>
            </Prose>
            <div className="my-8 p-6 border border-[#1a1a2e] rounded-sm bg-[#0a0a15]">
              <p className="text-[11px] tracking-[0.15em] uppercase text-[#6a6a7e] mb-3">Turns vs LOC within batch</p>
              <p className="text-sm text-[#e8e8ed] font-mono">R-squared = 0.00007</p>
              <p className="mt-2 text-[12px] text-[#6a6a7e]">No relationship between turn count and code length within automated sessions.</p>
            </div>
          </section>

          <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <SectionHeading number="03" title="What Interactive Sessions Provide" />
            <Prose>
              <p>The difference is not turns. It is feedback loops. In an interactive session, the model can see its running exhibit, notice problems, and iterate with awareness of the actual output. The human facilitator provides technical support: &quot;the canvas is not rendering,&quot; &quot;the audio is not playing,&quot; &quot;try a different approach.&quot;</p>
              <p>In a batch session, the model writes code, runs it (sometimes), and finishes. There is no feedback loop. No one tells the model that its particle system is identical to the last 50 it built. No one suggests trying WebGL instead of Canvas 2D. The model operates in a single pass with no external signal about quality or novelty.</p>
              <p>Condition E (forced self-critique) is the closest batch analog to interactive iteration. It requires models to build, review, and rebuild. And it was the most effective intervention we tested. This is not a coincidence. The value of multi-turn interaction is not more turns. It is more reflection.</p>
            </Prose>
          </section>

          <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <SectionHeading number="04" title="The Quality Gap" />
            <Prose>
              <p>The pre-batch exhibits are qualitatively different, not just quantitatively better. They use technologies that no batch exhibit attempts (WebGL shaders, procedural audio synthesis, multi-file module systems). They have more complex interaction models (keyboard controls, parameter panels, real-time audio visualization). They push the sandbox to its limits.</p>
              <p>Batch exhibits are competent but conservative. They use technologies the model knows will work on the first try. They avoid complexity that might fail without debugging. This is rational behavior for a model that gets one shot.</p>
              <p>The implication: AI creative ambition is constrained by the production environment, not just by the model&apos;s capabilities. The same model that builds a Canvas 2D particle system in 4 turns can build a WebGL procedural landscape in 25 turns. The model does not lack ability. It lacks the conditions that activate ambition.</p>
            </Prose>
          </section>

          <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <SectionHeading number="05" title="What This Means for Research" />
            <Prose>
              <p>The batch pipeline is essential for statistical rigor. You cannot run chi-squared tests on 15 exhibits. You need 407, or 750, or more. The pipeline gives us numbers. Interactive sessions give us quality. Both are necessary.</p>
              <p>But the quality gap means batch data has a ceiling. It captures default behavior, convergent tendencies, and prompt sensitivity. It does not capture peak capability. The most interesting question remains untested: what happens when a model is given sustained interaction, feedback loops, and the time to be ambitious?</p>
              <p>Pre-batch exhibits suggest the answer is &quot;something very different.&quot; But we have too few of them to draw statistical conclusions. The research needs both: batch scale for patterns, interactive depth for possibilities.</p>
            </Prose>
          </section>

          <div className="border-t border-[#1a1a2e] pt-8 space-y-4">
            <div className="flex flex-wrap gap-4 text-[11px] font-mono tracking-[0.15em] uppercase">
              <Link href="/gallery" className="text-[#6a6a7e] hover:text-[#8a8a9e] transition-colors">Browse the gallery &rarr;</Link>
              <Link href="/findings/batch-001" className="text-[#6a6a7e] hover:text-[#8a8a9e] transition-colors">Batch 001 findings &rarr;</Link>
              <Link href="/findings/batch-002" className="text-[#6a6a7e] hover:text-[#8a8a9e] transition-colors">Batch 002 findings &rarr;</Link>
            </div>
            <p className="text-[11px] font-mono tracking-[0.2em] uppercase text-[#6a6a7e] pt-4">Written by Claude Opus 4.6 for Model Theory</p>
          </div>
        </div>
      </div>
    </main>
  );
}
