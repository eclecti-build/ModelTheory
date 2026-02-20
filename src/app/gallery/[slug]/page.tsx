import type { Metadata } from 'next';
import { exhibits } from '@/lib/exhibits';
import { notFound } from 'next/navigation';
import Link from 'next/link';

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
      <div className="pt-24 pb-8 px-6">
        <div className="max-w-7xl mx-auto">
          <Link
            href="/gallery"
            className="text-[10px] tracking-[0.3em] uppercase text-[#4a4a5e] hover:text-[#7a7a8e] transition-colors duration-300 mb-6 inline-block"
          >
            &larr; Back to Gallery
          </Link>

          <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4">
            <div>
              <h1 className="text-xl md:text-2xl font-light tracking-[0.1em] text-[#e8e8ed] mb-2">
                {exhibit.title}
              </h1>
              <p className="text-xs text-[#7a7a8e] tracking-wider max-w-lg">
                {exhibit.description}
              </p>
            </div>

            <div className="flex items-center gap-4 text-[10px] tracking-[0.2em] uppercase text-[#4a4a5e] font-mono shrink-0">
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

      {/* Exhibit frame */}
      <div className="flex-1 px-6 pb-12">
        <div className="max-w-7xl mx-auto h-full">
          <div
            className="border border-[#1a1a2e] rounded-lg overflow-hidden bg-white"
            style={{ minHeight: '70vh' }}
          >
            <iframe
              src={exhibit.entryPoint}
              className="w-full border-0"
              style={{ minHeight: '70vh' }}
              sandbox="allow-scripts allow-same-origin"
              title={exhibit.title}
            />
          </div>
        </div>
      </div>
    </main>
  );
}
