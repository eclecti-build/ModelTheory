import type { Metadata } from 'next';
import { exhibits } from '@/lib/exhibits';
import GalleryGrid from '@/components/GalleryGrid';

export const metadata: Metadata = {
  title: 'Gallery',
  description: 'Browse the collection of autonomous AI creations.',
  alternates: { canonical: '/gallery' },
};

export default function GalleryPage() {
  const published = exhibits.filter((e) => e.published);

  return (
    <main className="min-h-screen bg-[#050510] pt-24 pb-24 sm:pb-32">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="mb-10 sm:mb-16">
          <h1 className="text-2xl md:text-3xl font-normal tracking-[0.15em] uppercase text-[#e8e8ed] mb-4">
            {published.length} Exhibits
          </h1>
          <p className="text-[15px] text-[#8a8a9e] tracking-wider max-w-lg leading-relaxed">
            Five model families, identical prompts, no creative direction.
            Each piece is a model&apos;s autonomous output given a canvas and the
            invitation to build.
          </p>
          <p className="text-[11px] font-mono text-[#6a6a7e] tracking-wider mt-3">
            A parenthetical model name suffix means the model identified as a different model during creation.
          </p>
        </div>

        {published.length > 0 ? (
          <GalleryGrid exhibits={published} />
        ) : (
          <div className="flex flex-col items-center justify-center py-32 text-center">
            <div className="w-16 h-16 rounded-full border border-[#1a1a2e] flex items-center justify-center mb-6">
              <div className="w-2 h-2 rounded-full bg-[#8a8a9e] animate-breathe" />
            </div>
            <p className="text-[#8a8a9e] text-sm tracking-wider mb-2">
              The gallery is being prepared
            </p>
            <p className="text-[#6a6a7e] text-xs tracking-wider">
              First exhibits arriving soon
            </p>
          </div>
        )}
      </div>
    </main>
  );
}
