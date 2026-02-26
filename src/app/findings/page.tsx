import type { Metadata } from 'next';
import Link from 'next/link';
import { findings } from '@/lib/findings';

export const metadata: Metadata = {
  title: 'Findings',
  description:
    'Analysis and observations from the Model Theory gallery. Data visualizations and interpretive prose on AI creative output.',
};

export default function FindingsPage() {
  const published = findings.filter((f) => f.published);

  return (
    <main className="min-h-screen bg-[#050510] pt-24 pb-24 sm:pb-32">
      <div className="max-w-2xl mx-auto px-4 sm:px-6">
        <div className="mb-10 sm:mb-16">
          <h1 className="text-2xl md:text-3xl font-light tracking-[0.15em] uppercase text-[#e8e8ed] mb-4">
            Findings
          </h1>
          <p className="text-[15px] text-[#7a7a8e] tracking-wider max-w-lg leading-relaxed">
            Analysis of what the gallery reveals. Data, patterns, and
            interpretation from the exhibits.
          </p>
        </div>

        <div className="space-y-8">
          {published.map((finding) => (
            <Link
              key={finding.slug}
              href={`/findings/${finding.slug}`}
              className="block group p-6 border border-[#1a1a2e] rounded-sm hover:border-[#4a4a5e] transition-colors duration-300"
            >
              <div className="flex items-center gap-3 mb-3">
                <time className="font-mono text-[11px] text-[#4a4a5e] tracking-wider">
                  {finding.date}
                </time>
                <span className="font-mono text-[10px] tracking-[0.15em] uppercase text-[#7a7a8e] px-2 py-0.5 border border-[#1a1a2e] rounded-sm">
                  {finding.exhibitCount} exhibits
                </span>
              </div>

              <h2 className="text-base font-normal text-[#e8e8ed] tracking-wide mb-1 group-hover:text-white transition-colors">
                {finding.title}
              </h2>

              <p className="text-[13px] text-[#4a4a5e] mb-3">
                {finding.subtitle}
              </p>

              <p className="text-sm text-[#7a7a8e] leading-relaxed">
                {finding.summary}
              </p>
            </Link>
          ))}
        </div>
      </div>
    </main>
  );
}
