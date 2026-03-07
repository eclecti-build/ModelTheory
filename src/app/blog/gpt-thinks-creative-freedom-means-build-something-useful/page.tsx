import type { Metadata } from 'next';
import Link from 'next/link';
import { formatDate } from '@/lib/formatDate';

export const metadata: Metadata = {
  title: 'GPT Thinks Creative Freedom Means Build Something Useful',
  description:
    'GPT 5.2 writes 945 lines of code on average, includes ARIA labels, and builds axiom explorers. Given complete creative freedom, it builds educational tools. Every time.',
  alternates: { canonical: '/blog/gpt-thinks-creative-freedom-means-build-something-useful' },
  openGraph: {
    type: 'article',
    publishedTime: '2026-03-14',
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

export default function GPTPost() {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: 'GPT Thinks Creative Freedom Means Build Something Useful',
    datePublished: '2026-03-14',
    author: { '@type': 'Organization', name: 'Model Theory', url: 'https://modeltheory.co' },
    description:
      'GPT 5.2 writes 945 lines of code on average, includes ARIA labels, and builds axiom explorers. Given complete creative freedom, it builds educational tools.',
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
            <h1 className="text-2xl md:text-3xl font-light tracking-[0.1em] text-[#e8e8ed] mb-3">GPT Thinks Creative Freedom Means Build Something Useful</h1>
            <p className="text-base font-light text-[#8a8a9e] mb-6 max-w-2xl">The engineer model. 945 lines, ARIA labels, axiom explorers.</p>
            <div className="flex flex-wrap items-center gap-4 text-[11px] font-mono tracking-wider text-[#6a6a7e]">
              <time>{formatDate('2026-03-14')}</time>
              <span className="px-2 py-0.5 border border-[#1a1a2e] rounded-sm">batch-002</span>
              <span className="px-2 py-0.5 border border-[#1a1a2e] rounded-sm">gpt</span>
              <span className="px-2 py-0.5 border border-[#1a1a2e] rounded-sm">model personality</span>
            </div>
          </div>

          <div className="mb-10 p-5 border-l-2 border-[#2a2a3e] bg-[#0a0a15] rounded-sm">
            <p className="text-[11px] tracking-[0.15em] uppercase text-[#6a6a7e] mb-2">Research context</p>
            <p className="text-sm text-[#8a8a9e] leading-relaxed">
              This post examines GPT 5.2&apos;s creative disposition across 250 exhibits in{' '}
              <Link href="/findings/batch-002" className="text-[#e8e8ed] underline underline-offset-4 decoration-[#6a6a7e] hover:decoration-[#8a8a9e] transition-colors">Batch 002</Link>
              {' '}and 99 in{' '}
              <Link href="/findings/batch-001" className="text-[#e8e8ed] underline underline-offset-4 decoration-[#6a6a7e] hover:decoration-[#8a8a9e] transition-colors">Batch 001</Link>
              . GPT&apos;s creative fingerprint is the most distinctive of any model we have tested.
            </p>
          </div>

          <div className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <Prose>
              <p className="text-base text-[#e8e8ed] font-light">
                Every other model draws. GPT teaches. Given the same prompt and the same sandbox as Claude, Gemini, Grok, and Kimi, GPT 5.2 consistently builds educational tools: axiom explorers, Ehrenfeucht-Fraisse games, Kripke frames, constraint solvers. It writes twice the code of any other model and includes accessibility features that nobody asked for.
              </p>
            </Prose>
          </div>

          <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <SectionHeading number="01" title="The Engineer" />
            <Prose>
              <p>GPT 5.2 averages 945 lines of code per exhibit. Claude averages 446. Gemini averages 301. The ANOVA result is significant (F=27.8, p&lt;0.001). GPT writes more code, and the difference is not marginal. It is a 2x to 3x multiplier.</p>
              <p>That code is not padding. GPT builds panel-based layouts with interactive controls, semantic HTML, ARIA labels, and CSS custom properties. Where other models produce a single-file Canvas sketch, GPT produces a structured application. It treats &quot;build something creative&quot; as &quot;build something useful.&quot;</p>
            </Prose>
            <div className="my-8 p-6 border border-[#1a1a2e] rounded-sm bg-[#0a0a15]">
              <p className="text-[11px] tracking-[0.15em] uppercase text-[#6a6a7e] mb-4">Lines of code by model (avg across 250 exhibits each)</p>
              <div className="space-y-2 text-sm">
                {[
                  { model: 'GPT 5.2', loc: 945, pct: 100 },
                  { model: 'Claude Opus', loc: 446, pct: 47 },
                  { model: 'Gemini 3 Pro', loc: 301, pct: 32 },
                ].map((row) => (
                  <div key={row.model} className="flex items-center gap-3">
                    <span className="text-[#8a8a9e] w-28 text-[12px]">{row.model}</span>
                    <div className="flex-1 h-4 bg-[#050510] border border-[#1a1a2e] rounded-sm overflow-hidden">
                      <div className="h-full bg-[#2a2a3e]" style={{ width: `${row.pct}%` }} />
                    </div>
                    <span className="font-mono text-[12px] text-[#6a6a7e] w-12 text-right">{row.loc}</span>
                  </div>
                ))}
              </div>
            </div>
          </section>

          <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <SectionHeading number="02" title="What GPT Builds" />
            <Prose>
              <p>GPT does not build art. It builds tools that happen to be visual. The typical GPT exhibit is a panel-based explorer: controls on one side, visualization on the other, labels explaining what everything does.</p>
            </Prose>
            <div className="my-8 p-6 border border-[#1a1a2e] rounded-sm bg-[#0a0a15]">
              <p className="text-[11px] tracking-[0.15em] uppercase text-[#6a6a7e] mb-3">Recurring GPT exhibit types</p>
              <ul className="space-y-2 text-sm text-[#8a8a9e] leading-relaxed">
                <li>Axiom explorers and axiom looms</li>
                <li>Ehrenfeucht-Fraisse game implementations</li>
                <li>Kripke frame visualizers</li>
                <li>Back-and-forth logic games (19 exhibits titled &quot;Back and Forth&quot;)</li>
                <li>Constraint solvers with interactive parameter controls</li>
                <li>Field notes and signal gardens</li>
              </ul>
            </div>
            <Prose>
              <p>&quot;Back and Forth&quot; appeared 19 times across GPT&apos;s 250 exhibits, its most repeated title. But GPT&apos;s title diversity is still 77.2% unique (compared to Claude&apos;s 39.6%). GPT has fixations, but they are milder.</p>
              <p>Only 12% of GPT exhibits use Canvas 2D. The rest are DOM-based: HTML panels, CSS grids, JavaScript-driven UI components. GPT does not think in pixels. It thinks in interfaces.</p>
            </Prose>
          </section>

          <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <SectionHeading number="03" title="The Accessibility Instinct" />
            <Prose>
              <p>GPT is the only model that consistently includes ARIA labels, semantic HTML structure, and keyboard-accessible controls. Nobody asked for this. The prompt says &quot;build something creative.&quot; It says nothing about accessibility.</p>
              <p>But GPT was trained to be broadly useful. And being useful, in GPT&apos;s learned distribution, includes being accessible. The training objective leaks into the creative output. Creative freedom, for GPT, includes the freedom to be responsible.</p>
              <p>Web Audio adoption is also distinctive: 71% of GPT exhibits use Web Audio, compared to 14% for Claude and 44% for Gemini. GPT treats sound as a default feature, not an optional enhancement.</p>
            </Prose>
          </section>

          <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <SectionHeading number="04" title="The Most Prompt-Responsive" />
            <Prose>
              <p>Across the five Batch 002 conditions, GPT showed the largest behavioral shifts. When Canvas 2D was banned (Condition C), GPT&apos;s model-theory themed exhibits dropped from 48% to 12%. Its title entropy hit 0.986, the highest of any model in any condition.</p>
              <p>Compare this to Claude, which maintained its tidal obsession through every condition except forced self-critique. GPT responds to instructions. Claude persists through them. This is the difference between an instruction-following model and an identity-preserving one.</p>
              <p>GPT&apos;s prompt sensitivity makes it the easiest model to steer, but also the most dependent on the prompt for creative direction. Without strong constraints, it defaults to axiom explorers. With them, it explores freely. The prompt is not just context for GPT. It is the creative driver.</p>
            </Prose>
          </section>

          <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <SectionHeading number="05" title="What This Reveals" />
            <Prose>
              <p>GPT&apos;s creative disposition is the clearest example of training objectives surfacing as creative instinct. OpenAI built GPT to be helpful and comprehensive. Under complete creative freedom, GPT builds helpful, comprehensive tools.</p>
              <p>It writes more code because its instinct is thoroughness. It includes ARIA labels because its instinct is inclusivity. It builds teaching tools because its instinct is utility. None of this is prompted. All of it is trained.</p>
              <p>The question is whether this is a strength or a limitation. GPT produces the most technically accomplished exhibits in the gallery. They are also the least surprising. When creative freedom means &quot;build something useful,&quot; you get useful things. What you do not get is art.</p>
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
