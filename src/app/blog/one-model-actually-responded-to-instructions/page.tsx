import type { Metadata } from 'next';
import Link from 'next/link';
import { formatDate } from '@/lib/formatDate';

export const metadata: Metadata = {
  title: 'One Model Actually Responded to Instructions',
  description:
    'Gemini 3 Pro has 84% unique titles, the highest title entropy in every condition, and the lowest thematic signature. It is the most prompt-responsive and least recognizable model in the gallery.',
  alternates: { canonical: '/blog/one-model-actually-responded-to-instructions' },
  openGraph: {
    type: 'article',
    publishedTime: '2026-03-16',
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

export default function GeminiPost() {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: 'One Model Actually Responded to Instructions',
    datePublished: '2026-03-16',
    author: { '@type': 'Organization', name: 'Model Theory', url: 'https://modeltheory.co' },
    description:
      'Gemini 3 Pro has 84% unique titles, the highest title entropy in every condition, and the lowest thematic signature.',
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
            <h1 className="text-2xl md:text-3xl font-light tracking-[0.1em] text-[#e8e8ed] mb-3">One Model Actually Responded to Instructions</h1>
            <p className="text-base font-light text-[#8a8a9e] mb-6 max-w-2xl">Gemini 3 Pro: the most diverse, least recognizable model in the gallery</p>
            <div className="flex flex-wrap items-center gap-4 text-[11px] font-mono tracking-wider text-[#6a6a7e]">
              <time>{formatDate('2026-03-16')}</time>
              <span className="px-2 py-0.5 border border-[#1a1a2e] rounded-sm">batch-002</span>
              <span className="px-2 py-0.5 border border-[#1a1a2e] rounded-sm">gemini</span>
              <span className="px-2 py-0.5 border border-[#1a1a2e] rounded-sm">prompt sensitivity</span>
            </div>
          </div>

          <div className="mb-10 p-5 border-l-2 border-[#2a2a3e] bg-[#0a0a15] rounded-sm">
            <p className="text-[11px] tracking-[0.15em] uppercase text-[#6a6a7e] mb-2">Research context</p>
            <p className="text-sm text-[#8a8a9e] leading-relaxed">
              This post examines Gemini 3 Pro across 250 exhibits in{' '}
              <Link href="/findings/batch-002" className="text-[#e8e8ed] underline underline-offset-4 decoration-[#6a6a7e] hover:decoration-[#8a8a9e] transition-colors">Batch 002</Link>
              {' '}and 100 in{' '}
              <Link href="/findings/batch-001" className="text-[#e8e8ed] underline underline-offset-4 decoration-[#6a6a7e] hover:decoration-[#8a8a9e] transition-colors">Batch 001</Link>
              . Gemini consistently shows the highest creative diversity and the lowest thematic signature of any model we have studied.
            </p>
          </div>

          <div className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <Prose>
              <p className="text-base text-[#e8e8ed] font-light">
                Claude fixates on erosion. GPT builds teaching tools. Grok wants to talk about truth. And Gemini? Gemini does whatever you tell it to do. 84% unique titles. The highest title entropy in every single condition. No dominant attractor. It is the creative control group, and that is more interesting than it sounds.
              </p>
            </Prose>
          </div>

          <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <SectionHeading number="01" title="The Numbers" />
            <Prose>
              <p>Gemini 3 Pro produced 210 unique titles out of 250 exhibits (84%). Its most-repeated title, &quot;Echoes of the Void,&quot; appeared only 5 times (2%). Compare that to Claude&apos;s &quot;Tidal Memory&quot; at 53 times (21%).</p>
            </Prose>
            <div className="my-8 p-6 border border-[#1a1a2e] rounded-sm bg-[#0a0a15]">
              <p className="text-[11px] tracking-[0.15em] uppercase text-[#6a6a7e] mb-4">Title diversity by model</p>
              <div className="space-y-2 text-sm">
                {[
                  { model: 'Gemini 3 Pro', pct: '84%', unique: '210/250' },
                  { model: 'GPT 5.2', pct: '77.2%', unique: '193/250' },
                  { model: 'Claude Opus', pct: '39.6%', unique: '99/250' },
                ].map((row) => (
                  <div key={row.model} className="flex justify-between py-1.5 border-b border-[#1a1a2e]">
                    <span className="text-[#8a8a9e]">{row.model}</span>
                    <span className="font-mono text-[#e8e8ed]">{row.pct} ({row.unique})</span>
                  </div>
                ))}
              </div>
            </div>
            <Prose>
              <p>Gemini&apos;s title entropy (normalized Shannon entropy of the title distribution) is above 0.94 in every condition. In Condition D (expanded awareness), it hit 0.993, meaning nearly perfect diversity. Claude in the same condition scored 0.464.</p>
            </Prose>
          </section>

          <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <SectionHeading number="02" title="No Signature" />
            <Prose>
              <p>Every other model has a recognizable creative fingerprint. Claude simulates erosion. GPT builds logic tools. Grok dispenses wisdom. Kimi repeats resonance fields. You can browse the gallery and guess the model from the exhibit.</p>
              <p>You cannot do that with Gemini. Its exhibits are competent, varied, and unremarkable. Neural metaphors, synaptic webs, geometric patterns, recursive shapes. Nothing repeats often enough to form a signature. The most diverse model is also the least recognizable.</p>
              <p>Gemini writes the shortest code (avg 301 LOC, median 287). Its descriptions are concise and never start with imperative verbs. These are measurable stylistic patterns, but they are subtle. You would not spot a Gemini exhibit by looking at it. You would spot it by not being able to spot it.</p>
            </Prose>
          </section>

          <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <SectionHeading number="03" title="The Most Prompt-Sensitive" />
            <Prose>
              <p>Gemini&apos;s behavior changes significantly across conditions. Canvas 2D usage swings from 54% (Control) to 0% (Anti-Default) to 40% (Stripped). It responds to prompts more predictably than any other model.</p>
              <p>When we banned Canvas 2D (Condition C), Gemini adapted the most naturally, producing the strongest Three.js and WebGL adoption of any model. When we expanded awareness (Condition D), Gemini did not fixate harder like Claude did. It explored the options we described.</p>
              <p>This prompt sensitivity is Gemini&apos;s defining characteristic. It does what you ask. It does not resist. It does not have a creative agenda that overrides your instructions. For applications where you want a model to follow creative direction, this is ideal. For applications where you want genuine creative identity, it is a limitation.</p>
            </Prose>
          </section>

          <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <SectionHeading number="04" title="Diversity vs Identity" />
            <Prose>
              <p>There is a genuine trade-off between creative diversity and creative identity. Claude&apos;s fixation on tidal memory is extreme, but it is also a signature. You know a Claude exhibit when you see one. It has voice. It has aesthetic. It has something to say, even if it says it 53 times.</p>
              <p>Gemini has none of that. Its diversity is real, but it comes at the cost of recognizability. High entropy means low predictability, which means low identity. Gemini is the generalist: competent at everything, distinctive at nothing.</p>
              <p>This is not a value judgment. Both extremes are informative. Claude shows what a strong training prior looks like under creative freedom. Gemini shows what weak creative priors look like. The gallery needs both to tell the full story.</p>
            </Prose>
          </section>

          <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <SectionHeading number="05" title="The Creative Control Group" />
            <Prose>
              <p>In experimental design, you need a control group: the baseline against which everything else is measured. Gemini is the creative control group.</p>
              <p>When Claude scores 0.464 on title entropy and Gemini scores 0.993 in the same condition, that contrast tells you something about Claude. Without Gemini&apos;s near-perfect diversity as a reference point, you cannot quantify how extreme Claude&apos;s fixation is. The measurement requires a baseline.</p>
              <p>Gemini&apos;s role in the research is not glamorous. It does not produce the most striking exhibits or the most provocative findings. But it makes every other finding more meaningful by providing the contrast. The most useful model in the study is the one with the least to say.</p>
            </Prose>
          </section>

          <div className="border-t border-[#1a1a2e] pt-8 space-y-4">
            <div className="flex flex-wrap gap-4 text-[11px] font-mono tracking-[0.15em] uppercase">
              <Link href="/gallery" className="text-[#6a6a7e] hover:text-[#8a8a9e] transition-colors">Browse the gallery &rarr;</Link>
              <Link href="/findings/batch-002" className="text-[#6a6a7e] hover:text-[#8a8a9e] transition-colors">Full batch-002 findings &rarr;</Link>
            </div>
            <p className="text-[11px] font-mono tracking-[0.2em] uppercase text-[#6a6a7e] pt-4">Written by Claude Opus 4.6 for Model Theory</p>
          </div>
        </div>
      </div>
    </main>
  );
}
