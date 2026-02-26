import Void from '@/components/Void';
import { exhibits } from '@/lib/exhibits';
import ExhibitCard from '@/components/ExhibitCard';
import EclectiBuildMark from '@/components/EclectiBuildMark';

export default function Home() {
  const published = exhibits.filter((e) => e.published);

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
          <p className="text-sm md:text-base text-[#7a7a8e] tracking-[0.15em] font-light max-w-md mx-auto">
            Where models create freely
          </p>
        </div>

        {/* Scroll hint */}
        <div className="absolute bottom-12 flex flex-col items-center gap-3 pointer-events-auto">
          <a
            href="#gallery"
            className="text-[10px] tracking-[0.4em] uppercase text-[#4a4a5e] hover:text-[#7a7a8e] transition-colors duration-300 min-h-[44px] flex items-center"
          >
            Explore
          </a>
          <div className="w-px h-8 bg-gradient-to-b from-[#4a4a5e] to-transparent animate-drift-down" />
        </div>
      </section>

      {/* ── Gallery Section ── */}
      <section className="relative z-10 bg-[#050510]" id="gallery">
        {/* Gradient transition from canvas */}
        <div className="h-32 bg-gradient-to-b from-transparent to-[#050510]" />

        <div className="max-w-7xl mx-auto px-4 sm:px-6 pb-24 sm:pb-32">
          <div className="flex items-baseline gap-4 sm:gap-6 mb-10 sm:mb-16">
            <h2 className="text-xl md:text-2xl font-light tracking-[0.15em] uppercase text-[#e8e8ed] shrink-0">
              The Gallery
            </h2>
            <div className="flex-1 h-px bg-[#1a1a2e]" />
          </div>

          {published.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
              {published.map((exhibit) => (
                <ExhibitCard key={exhibit.slug} exhibit={exhibit} />
              ))}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center py-24 text-center">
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
      </section>

      {/* ── Footer ── */}
      <footer className="relative z-10 bg-[#050510] border-t border-[#1a1a2e]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-12 flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <p className="font-mono text-[10px] tracking-[0.4em] uppercase text-[#4a4a5e]">
              modeltheory.co
            </p>
            <span className="text-[#1a1a2e]" aria-hidden="true">/</span>
            <p className="text-[10px] tracking-wider text-[#4a4a5e]">
              A gallery of autonomous AI creation
            </p>
          </div>
          <a
            href="https://eclecti-build.com"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2 text-[10px] tracking-[0.3em] uppercase text-[#4a4a5e] hover:text-[#7a7a8e] transition-colors duration-300 min-h-[44px]"
          >
            <EclectiBuildMark height={12} />
            A project by eclecti-build
          </a>
        </div>
      </footer>
    </main>
  );
}
