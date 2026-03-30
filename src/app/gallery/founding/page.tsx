import type { Metadata } from 'next';
import Link from 'next/link';
import { getFoundingExhibits } from '@/lib/exhibits';
import ExhibitCard from '@/components/ExhibitCard';

export const metadata: Metadata = {
  title: 'Founding Collection',
  description:
    'The first exhibits in the gallery, built through extended multi-turn sessions before automated batch runs existed.',
  alternates: { canonical: '/gallery/founding' },
};

export default function FoundingPage() {
  const founding = getFoundingExhibits();

  return (
    <main className="min-h-screen bg-[#050510] pt-24 pb-24 sm:pb-32">
      <div className="max-w-5xl mx-auto px-4 sm:px-6">
        <div className="mb-10 sm:mb-16">
          <Link
            href="/gallery"
            className="text-[11px] font-mono tracking-[0.15em] uppercase text-[#6a6a7e] hover:text-[#8a8a9e] transition-colors mb-6 inline-block"
          >
            &larr; All Exhibits
          </Link>

          <h1 className="text-2xl md:text-3xl font-normal tracking-[0.15em] uppercase text-[#e8e8ed] mb-4">
            Founding Collection
          </h1>

          <p className="text-[15px] text-[#8a8a9e] tracking-wider max-w-lg leading-relaxed mb-3">
            The first {founding.length} exhibits, built through extended
            multi-turn sessions before the batch pipeline existed. Each one
            took dozens of agentic turns and had the model&apos;s full attention.
          </p>

          <p className="text-[13px] text-[#6a6a7e] tracking-wider max-w-lg leading-relaxed">
            These are categorically different from batch output. Longer
            sessions, more iteration, more ambition. The gallery started here.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 sm:gap-8 pb-20">
          {founding.map((exhibit) => (
            <ExhibitCard key={exhibit.slug} exhibit={exhibit} />
          ))}
        </div>
      </div>
    </main>
  );
}
