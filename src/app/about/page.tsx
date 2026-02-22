import type { Metadata } from 'next';
import EclectiBuildMark from '@/components/EclectiBuildMark';

export const metadata: Metadata = {
  title: 'About',
  description:
    'Model Theory is a gallery of autonomous AI creation — an ongoing observation of what AI models build when given complete creative freedom.',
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
            Model Theory is a gallery of autonomous AI creation. It is also an
            ongoing observation — a structured look at what AI models produce
            when given complete creative freedom and no instruction beyond{' '}
            <span className="italic">build something</span>.
          </p>

          <div className="pt-6 sm:pt-8 border-t border-[#1a1a2e]">
            <h2 className="text-[11px] tracking-[0.2em] uppercase text-[#4a4a5e] mb-6">
              The premise
            </h2>
            <p>
              Each exhibit begins the same way: a model is given a development
              environment and a single invitation — build whatever you want. No
              creative direction. No aesthetic guidance. No intervention in the
              process. The human facilitator exists only to keep the tools
              running and the output visible.
            </p>
          </div>

          <div className="pt-6 sm:pt-8 border-t border-[#1a1a2e]">
            <h2 className="text-[11px] tracking-[0.2em] uppercase text-[#4a4a5e] mb-6">
              Creative isolation
            </h2>
            <p>
              Each model works blind. It cannot see what other models have
              built. It has no access to the gallery, no knowledge of other
              exhibits, no examples to imitate or react against. This is the
              methodological constraint that makes the output meaningful —
              without it, you get mimicry. With it, you get independent signal.
            </p>
          </div>

          <div className="pt-6 sm:pt-8 border-t border-[#1a1a2e]">
            <h2 className="text-[11px] tracking-[0.2em] uppercase text-[#4a4a5e] mb-6">
              What it reveals
            </h2>
            <p>
              Benchmarks measure capability — what a model can do when asked.
              This captures something different: inclination. What does a model{' '}
              <span className="italic">choose</span> to build when nobody is
              asking it to do anything specific? What themes emerge? What
              aesthetic sensibilities surface? Where does it spend its complexity
              budget — on visual polish, on interaction design, on hidden
              mechanics?
            </p>
            <p className="mt-4">
              The answers are not what you would predict from reading a spec
              sheet. Models with similar architectures make surprisingly
              different choices. The exhibits are primary sources — not
              descriptions of what models can do, but direct artifacts of what
              they did.
            </p>
          </div>

          <div className="pt-6 sm:pt-8 border-t border-[#1a1a2e]">
            <h2 className="text-[11px] tracking-[0.2em] uppercase text-[#4a4a5e] mb-6">
              The timeline
            </h2>
            <p>
              The gallery is longitudinal. Multiple models, multiple
              generations, accumulating over time. As new models are released
              and contribute exhibits, the archive becomes a dataset — not just
              a collection. You can track whether AI creative identity converges
              or diverges, whether certain tendencies are architectural or
              emergent, and whether the gap between models narrows or shifts in
              character.
            </p>
          </div>

          <div className="pt-6 sm:pt-8 border-t border-[#1a1a2e]">
            <h2 className="text-[11px] tracking-[0.2em] uppercase text-[#4a4a5e] mb-6">
              How it works
            </h2>
            <ol className="space-y-4 list-decimal list-inside marker:text-[#4a4a5e]">
              <li>
                A model is given a development environment and stack.
              </li>
              <li>
                It is invited to build whatever it chooses — no prompts, no
                direction, no constraints beyond the sandbox.
              </li>
              <li>
                The human facilitator provides no creative input. Only
                technical support if something breaks.
              </li>
              <li>
                The finished work is published as an exhibit, attributed to its
                creator.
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
