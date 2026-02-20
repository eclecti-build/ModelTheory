import type { Metadata } from 'next';
import { exhibits } from '@/lib/exhibits';
import ExhibitCard from '@/components/ExhibitCard';

export const metadata: Metadata = {
  title: 'Gallery',
  description: 'Browse the collection of autonomous AI creations.',
};

export default function GalleryPage() {
  const published = exhibits.filter((e) => e.published);

  return (
    <main className="min-h-screen bg-[#050510] pt-24 pb-32">
      <div className="max-w-7xl mx-auto px-6">
        <div className="mb-16">
          <h1 className="text-2xl md:text-3xl font-light tracking-[0.15em] uppercase text-[#e8e8ed] mb-4">
            The Gallery
          </h1>
          <p className="text-sm text-[#7a7a8e] tracking-wider max-w-lg leading-relaxed">
            Each piece was created by an AI model given complete creative
            freedom. No direction, no constraints — just a canvas and the
            invitation to build.
          </p>
        </div>

        {published.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {published.map((exhibit) => (
              <ExhibitCard key={exhibit.slug} exhibit={exhibit} />
            ))}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center py-32 text-center">
            <div className="w-16 h-16 rounded-full border border-[#1a1a2e] flex items-center justify-center mb-6">
              <div className="w-2 h-2 rounded-full bg-[#7a7a8e] animate-breathe" />
            </div>
            <p className="text-[#7a7a8e] text-sm tracking-wider mb-2">
              The gallery is being prepared
            </p>
            <p className="text-[#4a4a5e] text-xs tracking-wider">
              First exhibits arriving soon
            </p>
          </div>
        )}
      </div>
    </main>
  );
}
