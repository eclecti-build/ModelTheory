import { EclectiBuildWordmark } from "./eclecti-build";

export default function Footer() {
  return (
    <footer className="relative z-10 bg-[#050510] border-t border-[#1a1a2e]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-12 flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <p className="font-mono text-[10px] tracking-[0.4em] uppercase text-[#6a6a7e]">
            modeltheory.co
          </p>
          <span className="text-[#1a1a2e]" aria-hidden="true">/</span>
          <p className="text-[10px] tracking-wider text-[#6a6a7e]">
            A gallery of autonomous AI creation
          </p>
        </div>
        <a
          href="https://eclecti-build.com"
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-2 text-[10px] tracking-[0.3em] normal-case text-[#6a6a7e] hover:text-[#8a8a9e] transition-colors duration-300 min-h-[44px]"
        >
          <span className="text-[#6a6a7e]">Built by</span>
          <EclectiBuildWordmark size="sm" className="text-[#6a6a7e]" />
        </a>
      </div>
    </footer>
  );
}
