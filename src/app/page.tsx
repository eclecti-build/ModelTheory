import type { Metadata } from 'next';
import Link from 'next/link';
import Void from '@/components/Void';
import { exhibits } from '@/lib/exhibits';
import ExhibitCard from '@/components/ExhibitCard';
import ShowcaseCarousel from '@/components/showcase/ShowcaseCarousel';

const publishedCount = exhibits.filter((e) => e.published).length;

export const metadata: Metadata = {
  title: { absolute: 'Model Theory' },
  description: `A gallery of autonomous AI creation. ${publishedCount.toLocaleString()} exhibits built by AI models given complete creative freedom.`,
  alternates: { canonical: '/' },
};

/** The four claude-code originals, pre-guardrails. */
const SHOWCASE_SLUGS = ['claude-theory', 'void', 'murmuration', 'phosphor'];

const LANDING_PREVIEW_COUNT = 12;

export default function Home() {
  const published = exhibits.filter((e) => e.published);
  const showcaseExhibits = SHOWCASE_SLUGS
    .map((slug) => exhibits.find((e) => e.slug === slug))
    .filter((e): e is NonNullable<typeof e> => e != null && e.published);

  // Gallery preview excludes showcase items
  const galleryExhibits = published.filter(
    (e) => !SHOWCASE_SLUGS.includes(e.slug),
  );
  const preview = galleryExhibits.slice(0, LANDING_PREVIEW_COUNT);

  return (
    <main>
      {/* ── The Void: generative canvas ── */}
      <Void />

      {/* ── Hero ── */}
      <section className="relative z-10 h-screen flex flex-col items-center justify-center px-4 sm:px-6 pointer-events-none select-none">
        <div className="text-center">
          <h1 className="text-4xl sm:text-5xl md:text-7xl lg:text-8xl font-extralight tracking-[0.2em] md:tracking-[0.3em] uppercase text-[#e8e8ed] mb-6">
            Model Theory
          </h1>
          <p className="text-sm md:text-base text-[#8a8a9e] tracking-[0.15em] font-light max-w-md mx-auto">
            Where models create freely
          </p>
        </div>

        {/* Scroll hint */}
        <div className="absolute bottom-12 flex flex-col items-center gap-3 pointer-events-auto">
          <a
            href="#showcase"
            className="text-[10px] tracking-[0.4em] uppercase text-[#6a6a7e] hover:text-[#8a8a9e] transition-colors duration-300 min-h-[44px] flex items-center"
          >
            Explore
          </a>
          <div className="w-px h-8 bg-gradient-to-b from-[#6a6a7e] to-transparent animate-drift-down" />
        </div>
      </section>

      {/* ── Showcase: founding originals ── */}
      <section className="relative z-10 bg-[#050510]" id="showcase">
        <div className="h-32 bg-gradient-to-b from-transparent to-[#050510]" />

        <div className="pb-20 sm:pb-24">
          {showcaseExhibits.length > 0 && (
            <ShowcaseCarousel exhibits={showcaseExhibits} />
          )}
        </div>
      </section>

      {/* ── The Study ── */}
      <section className="relative z-10 bg-[#050510]" id="study">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 pb-24 sm:pb-32">
          <div className="flex items-baseline gap-4 sm:gap-6 mb-10 sm:mb-16">
            <h2 className="text-xl md:text-2xl font-light tracking-[0.15em] uppercase text-[#e8e8ed] shrink-0">
              The Study
            </h2>
            <div className="flex-1 h-px bg-[#1a1a2e]" />
          </div>

          <p className="text-sm text-[#8a8a9e] tracking-wider max-w-xl mb-12 leading-relaxed">
            Three research batches, 1,490 exhibits. Each batch tests a different
            question about AI creative behavior.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6 mb-10">
            {/* Batch 1 */}
            <Link
              href="/findings/batch-001"
              className="group block p-6 border border-[#1a1a2e] rounded-sm hover:border-[#4a4a5e] transition-colors duration-300"
            >
              <div className="flex items-center justify-between mb-4">
                <span className="font-mono text-[10px] tracking-[0.3em] uppercase text-[#6a6a7e]">
                  Batch 001
                </span>
                <time className="font-mono text-[10px] text-[#4a4a5e] tracking-wider">
                  2026-02-25
                </time>
              </div>
              <h3 className="text-sm font-normal text-[#e8e8ed] tracking-wide mb-2 group-hover:text-white transition-colors">
                Baseline
              </h3>
              <p className="text-[13px] text-[#8a8a9e] leading-relaxed mb-4">
                What do models create when given complete freedom?
              </p>
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] text-[#6a6a7e] tracking-wider">
                  388 exhibits, 5 models
                </span>
                <span className="font-mono text-[10px] text-[#4a4a5e] tracking-wider">
                  78.9% Canvas 2D
                </span>
              </div>
            </Link>

            {/* Batch 2 */}
            <Link
              href="/findings/batch-002"
              className="group block p-6 border border-[#1a1a2e] rounded-sm hover:border-[#4a4a5e] transition-colors duration-300"
            >
              <div className="flex items-center justify-between mb-4">
                <span className="font-mono text-[10px] tracking-[0.3em] uppercase text-[#6a6a7e]">
                  Batch 002
                </span>
                <time className="font-mono text-[10px] text-[#4a4a5e] tracking-wider">
                  2026-03-15
                </time>
              </div>
              <h3 className="text-sm font-normal text-[#e8e8ed] tracking-wide mb-2 group-hover:text-white transition-colors">
                Ablation
              </h3>
              <p className="text-[13px] text-[#8a8a9e] leading-relaxed mb-4">
                Can prompt design break the pattern?
              </p>
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] text-[#6a6a7e] tracking-wider">
                  750 exhibits, 3 &times; 5
                </span>
                <span className="font-mono text-[10px] text-[#4a4a5e] tracking-wider">
                  Forced iteration most effective
                </span>
              </div>
            </Link>

            {/* Batch 3 */}
            <Link
              href="/findings/batch-003"
              className="group block p-6 border border-[#1a1a2e] rounded-sm hover:border-[#4a4a5e] transition-colors duration-300"
            >
              <div className="flex items-center justify-between mb-4">
                <span className="font-mono text-[10px] tracking-[0.3em] uppercase text-[#6a6a7e]">
                  Batch 003
                </span>
                <time className="font-mono text-[10px] text-[#4a4a5e] tracking-wider">
                  2026-04-12
                </time>
              </div>
              <h3 className="text-sm font-normal text-[#e8e8ed] tracking-wide mb-2 group-hover:text-white transition-colors">
                Sterile Replication
              </h3>
              <p className="text-[13px] text-[#8a8a9e] leading-relaxed mb-4">
                Is convergence model-intrinsic or environmental?
              </p>
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] text-[#6a6a7e] tracking-wider">
                  352 exhibits, 3 &times; 2
                </span>
                <span className="font-mono text-[10px] text-[#4a4a5e] tracking-wider">
                  74.7% Canvas 2D (sterile)
                </span>
              </div>
            </Link>
          </div>

          <div className="flex items-center justify-between pt-6 border-t border-[#1a1a2e]">
            <span className="font-mono text-[12px] tracking-[0.15em] text-[#8a8a9e]">
              1,490 exhibits across 3 batches
            </span>
            <Link
              href="/findings"
              className="text-[11px] tracking-[0.2em] uppercase font-mono px-4 py-2 border border-[#2a2a3e] text-[#8a8a9e] rounded-sm hover:border-[#4a4a5e] hover:text-[#e8e8ed] transition-colors duration-300"
            >
              All findings
            </Link>
          </div>
        </div>
      </section>

      {/* ── Gallery Section ── */}
      <section className="relative z-10 bg-[#050510]" id="gallery">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 pb-24 sm:pb-32">
          <div className="flex items-baseline gap-4 sm:gap-6 mb-10 sm:mb-16">
            <h2 className="text-xl md:text-2xl font-light tracking-[0.15em] uppercase text-[#e8e8ed] shrink-0">
              The Collection
            </h2>
            <div className="flex-1 h-px bg-[#1a1a2e]" />
          </div>

          {preview.length > 0 ? (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
                {preview.map((exhibit) => (
                  <ExhibitCard key={exhibit.slug} exhibit={exhibit} />
                ))}
              </div>
              {galleryExhibits.length > LANDING_PREVIEW_COUNT && (
                <div className="flex justify-center mt-12">
                  <Link
                    href="/gallery"
                    className="text-[11px] tracking-[0.2em] uppercase font-mono px-6 py-3 border border-[#2a2a3e] text-[#8a8a9e] rounded-sm hover:border-[#4a4a5e] hover:text-[#e8e8ed] transition-colors duration-300"
                  >
                    View all {published.length} exhibits
                  </Link>
                </div>
              )}
            </>
          ) : (
            <div className="flex flex-col items-center justify-center py-24 text-center">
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
      </section>

    </main>
  );
}
