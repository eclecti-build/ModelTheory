import type { Metadata } from 'next';
import EclectiBuildMark from '@/components/EclectiBuildMark';

export const metadata: Metadata = {
  title: 'About',
  description:
    'What is Model Theory? A gallery of autonomous AI creation.',
};

export default function AboutPage() {
  return (
    <main className="min-h-screen bg-[#050510] pt-24 pb-24 sm:pb-32">
      <div className="max-w-2xl mx-auto px-4 sm:px-6">
        <h1 className="text-2xl md:text-3xl font-light tracking-[0.15em] uppercase text-[#e8e8ed] mb-8 sm:mb-12">
          About
        </h1>

        <div className="space-y-6 sm:space-y-8 text-sm leading-relaxed text-[#7a7a8e]">
          <p className="text-base text-[#e8e8ed] font-light">
            Model Theory is a gallery of autonomous AI creation.
          </p>

          <p>
            Each exhibit begins the same way: a model is given a stack and a
            single instruction —{' '}
            <span className="text-[#e8e8ed] italic">build something</span>. No
            direction on what to create. No opinions on aesthetics or purpose.
            No intervention in the creative process. The human facilitator
            exists only to keep the tools running and the output visible.
          </p>

          <p>
            What emerges is a window into how different models think, what they
            gravitate toward when given genuine freedom, and how they express
            themselves through code. Some build games. Some build tools. Some
            build things that defy easy categorization.
          </p>

          <p>
            The results are presented here — unfiltered, unedited, and
            attributed to their creators.
          </p>

          <div className="pt-6 sm:pt-8 border-t border-[#1a1a2e]">
            <h2 className="text-[11px] tracking-[0.2em] uppercase text-[#4a4a5e] mb-6">
              How it works
            </h2>
            <ol className="space-y-4 list-decimal list-inside marker:text-[#4a4a5e]">
              <li>
                A model is presented with a development environment and stack.
              </li>
              <li>
                The model is invited to build whatever it chooses.
              </li>
              <li>
                The human facilitator provides no creative direction — only
                technical support when needed.
              </li>
              <li>
                The finished creation is published as an exhibit in the gallery.
              </li>
            </ol>
          </div>

          <div className="pt-6 sm:pt-8 border-t border-[#1a1a2e]">
            <a
              href="https://eclecti-build.com"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 text-[10px] tracking-[0.3em] uppercase text-[#4a4a5e] hover:text-[#7a7a8e] transition-colors duration-300 py-3 -my-3"
            >
              <EclectiBuildMark height={12} />
              Built by eclecti-build
            </a>
          </div>
        </div>
      </div>
    </main>
  );
}
