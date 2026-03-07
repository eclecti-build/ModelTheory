import type { Metadata } from 'next';
import { logEntries } from '@/lib/log';
import { formatDate } from '@/lib/formatDate';

export const metadata: Metadata = {
  title: 'Log',
  description:
    'A transparent record of methodology changes, feature additions, and insights from the Model Theory gallery.',
  alternates: { canonical: '/log' },
};

const categoryLabels: Record<string, string> = {
  feature: 'Feature',
  methodology: 'Methodology',
  insight: 'Insight',
};

export default function LogPage() {
  return (
    <main className="min-h-screen bg-[#050510] pt-24 pb-24 sm:pb-32">
      <div className="max-w-2xl mx-auto px-4 sm:px-6">
        <div className="mb-10 sm:mb-16">
          <h1 className="text-2xl md:text-3xl font-light tracking-[0.15em] uppercase text-[#e8e8ed] mb-4">
            Log
          </h1>
          <p className="text-[15px] text-[#8a8a9e] tracking-wider max-w-lg leading-relaxed">
            A record of how the gallery works, what changed, and why. Methodology
            should be as visible as the output.
          </p>
        </div>

        <div className="relative">
          {/* Timeline line */}
          <div className="absolute left-[7px] top-2 bottom-0 w-px bg-[#1a1a2e]" />

          <div className="space-y-12 sm:space-y-16">
            {logEntries.map((entry) => (
              <article
                key={entry.slug}
                id={entry.slug}
                className="relative pl-8"
              >
                {/* Timeline dot */}
                <div className="absolute left-0 top-[7px] w-[15px] h-[15px] rounded-full border border-[#1a1a2e] bg-[#050510] flex items-center justify-center">
                  <div className="w-[5px] h-[5px] rounded-full bg-[#6a6a7e]" />
                </div>

                {/* Date and category */}
                <div className="flex items-center gap-3 mb-3">
                  <time className="font-mono text-[11px] text-[#6a6a7e] tracking-wider">
                    {formatDate(entry.date)}
                  </time>
                  <span className="font-mono text-[10px] tracking-[0.15em] uppercase text-[#8a8a9e] px-2 py-0.5 border border-[#1a1a2e] rounded-sm">
                    {categoryLabels[entry.category] ?? entry.category}
                  </span>
                </div>

                {/* Title */}
                <h2 className="text-base font-normal text-[#e8e8ed] tracking-wide mb-3">
                  {entry.title}
                </h2>

                {/* Summary */}
                <p className="text-sm text-[#8a8a9e] leading-relaxed mb-4">
                  {entry.summary}
                </p>

                {/* Body paragraphs */}
                <div className="space-y-4 text-sm text-[#8a8a9e]/80 leading-relaxed border-t border-[#1a1a2e] pt-4">
                  {entry.body.map((paragraph, i) => (
                    <p key={i}>{paragraph}</p>
                  ))}
                </div>
              </article>
            ))}
          </div>
        </div>
      </div>
    </main>
  );
}
