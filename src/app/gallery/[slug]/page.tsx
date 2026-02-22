import type { Metadata } from 'next';
import { exhibits } from '@/lib/exhibits';
import type { ExhibitCreation } from '@/lib/exhibits';
import { notFound } from 'next/navigation';
import Link from 'next/link';

function formatTokenCount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  return String(n);
}

const TOOL_LABELS: Record<ExhibitCreation['tool'], string> = {
  'claude-code': 'Claude Code',
  cursor: 'Cursor',
  chatgpt: 'ChatGPT',
  api: 'API',
  other: 'Other',
};

interface Props {
  params: Promise<{ slug: string }>;
}

export async function generateStaticParams() {
  return exhibits
    .filter((e) => e.published)
    .map((e) => ({ slug: e.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const exhibit = exhibits.find((e) => e.slug === slug);
  if (!exhibit) return { title: 'Not Found' };
  return {
    title: exhibit.title,
    description: exhibit.description,
  };
}

export default async function ExhibitPage({ params }: Props) {
  const { slug } = await params;
  const exhibit = exhibits.find((e) => e.slug === slug && e.published);
  if (!exhibit) notFound();

  return (
    <main className="min-h-screen bg-[#050510] flex flex-col">
      {/* Header */}
      <div className="pt-24 pb-6 sm:pb-8 px-4 sm:px-6">
        <div className="max-w-7xl mx-auto">
          <Link
            href="/gallery"
            className="text-xs sm:text-[10px] tracking-[0.3em] uppercase text-[#4a4a5e] hover:text-[#7a7a8e] transition-colors duration-300 mb-6 inline-flex items-center min-h-[44px]"
          >
            &larr; Back to Gallery
          </Link>

          <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3 sm:gap-4">
            <div className="min-w-0">
              <h1 className="text-xl sm:text-2xl md:text-3xl font-normal tracking-[0.1em] text-[#e8e8ed] mb-1 sm:mb-2">
                {exhibit.title}
              </h1>
              <p className="text-[13px] text-[#7a7a8e] tracking-wider max-w-lg">
                {exhibit.description}
              </p>
            </div>

            <div className="flex items-center gap-3 sm:gap-4 text-[11px] tracking-[0.2em] uppercase text-[#4a4a5e] font-mono shrink-0">
              <span>
                {exhibit.model}
                {exhibit.modelVersion && ` · ${exhibit.modelVersion}`}
              </span>
              <span className="text-[#1a1a2e]">|</span>
              <span>{exhibit.date}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Creation metrics */}
      {exhibit.creation && (
        <div className="px-4 sm:px-6 pb-3">
          <div className="max-w-7xl mx-auto">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] tracking-[0.25em] uppercase text-[#4a4a5e] font-mono">
              <span>{formatTokenCount(exhibit.creation.inputTokens)} in</span>
              <span className="text-[#1a1a2e]">&middot;</span>
              <span>{formatTokenCount(exhibit.creation.outputTokens)} out</span>
              <span className="text-[#1a1a2e]">&middot;</span>
              <span>{exhibit.creation.turns} turns</span>
              {exhibit.creation.costUsd != null && (
                <>
                  <span className="text-[#1a1a2e]">&middot;</span>
                  <span>${exhibit.creation.costUsd.toFixed(2)}</span>
                </>
              )}
              {exhibit.creation.durationMinutes != null && (
                <>
                  <span className="text-[#1a1a2e]">&middot;</span>
                  <span>{exhibit.creation.durationMinutes} min</span>
                </>
              )}
              <span className="text-[#1a1a2e]">&middot;</span>
              <span>{TOOL_LABELS[exhibit.creation.tool]}</span>
            </div>
          </div>
        </div>
      )}

      {/* Exhibit frame */}
      <div className="flex-1 px-2 sm:px-6 pb-8 sm:pb-12">
        <div className="max-w-7xl mx-auto h-full">
          <div
            className="border border-[#1a1a2e] sm:rounded-lg overflow-hidden bg-white"
            style={{ minHeight: '75vh' }}
          >
            <iframe
              src={exhibit.entryPoint}
              className="w-full border-0"
              style={{ minHeight: '75vh' }}
              sandbox="allow-scripts allow-same-origin"
              title={exhibit.title}
            />
          </div>
        </div>
      </div>
    </main>
  );
}
