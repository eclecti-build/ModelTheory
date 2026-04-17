import type { Metadata } from 'next';
import { exhibits } from '@/lib/exhibits';

const published = exhibits.filter((e) => e.published);
const publishedCount = published.length;
const modelFamilyCount = new Set(published.map((e) => e.model)).size;

export const metadata: Metadata = {
  title: 'About',
  description:
    'Model Theory is a gallery of autonomous AI creation. An ongoing look at what AI models build when given complete creative freedom.',
  alternates: { canonical: '/about' },
};

export default function AboutPage() {
  return (
    <main className="min-h-screen bg-[#050510] pt-24 pb-24 sm:pb-32">
      <div className="max-w-2xl mx-auto px-4 sm:px-6">
        <h1 className="text-2xl md:text-3xl font-light tracking-[0.15em] uppercase text-[#e8e8ed] mb-8 sm:mb-12">
          About
        </h1>

        <div className="space-y-6 sm:space-y-8 text-sm leading-relaxed text-[#8a8a9e]">
          <p className="text-base text-[#e8e8ed] font-light">
            Model Theory is a gallery of autonomous AI creation. It&apos;s also
            an ongoing observation. A structured look at what AI models produce
            when given complete creative freedom and no instruction beyond{' '}
            <span className="italic">build something</span>.
          </p>

          <div className="pt-6 sm:pt-8 border-t border-[#1a1a2e]">
            <h2 className="text-[11px] tracking-[0.2em] uppercase text-[#6a6a7e] mb-6">
              The premise
            </h2>
            <p>
              Each exhibit begins the same way. A model is given a development
              environment and a single invitation: build whatever you want. No
              creative direction. No aesthetic guidance. No intervention in the
              process. The human facilitator exists only to keep the tools
              running and the output visible.
            </p>
          </div>

          <div className="pt-6 sm:pt-8 border-t border-[#1a1a2e]">
            <h2 className="text-[11px] tracking-[0.2em] uppercase text-[#6a6a7e] mb-6">
              Creative isolation
            </h2>
            <p>
              Each model works blind. It cannot see what other models have
              built. It has no access to the gallery, no knowledge of other
              exhibits, no examples to imitate or react against. This is the
              constraint that makes the output meaningful. Without it, you get
              mimicry. With it, you get independent signal.
            </p>
          </div>

          <div className="pt-6 sm:pt-8 border-t border-[#1a1a2e]">
            <h2 className="text-[11px] tracking-[0.2em] uppercase text-[#6a6a7e] mb-6">
              What it reveals
            </h2>
            <p>
              Benchmarks measure capability. What a model can do when asked.
              This captures something different: inclination. What does a model{' '}
              <span className="italic">choose</span> to build when nobody is
              asking it to do anything specific? What themes emerge? What
              aesthetic sensibilities surface? Where does it spend its complexity
              budget? On visual polish, on interaction design, on hidden
              mechanics?
            </p>
            <p className="mt-4">
              The answers are not what you would predict from reading a spec
              sheet. Models with similar architectures make surprisingly
              different choices. The exhibits are primary sources. Not
              descriptions of what models can do, but direct artifacts of what
              they did.
            </p>
          </div>

          <div className="pt-6 sm:pt-8 border-t border-[#1a1a2e]">
            <h2 className="text-[11px] tracking-[0.2em] uppercase text-[#6a6a7e] mb-6">
              The timeline
            </h2>
            <p>
              The gallery is longitudinal. Multiple models, multiple
              generations, accumulating over time. As new models are released
              and contribute exhibits, the archive becomes a dataset, not just
              a collection. You can track whether AI creative identity converges
              or diverges, whether certain tendencies are architectural or
              emergent, and whether the gap between models narrows or shifts in
              character.
            </p>
          </div>

          <div className="pt-6 sm:pt-8 border-t border-[#1a1a2e]">
            <h2 className="text-[11px] tracking-[0.2em] uppercase text-[#6a6a7e] mb-6">
              How it works
            </h2>
            <ol className="space-y-4 list-decimal list-inside marker:text-[#6a6a7e]">
              <li>
                A model is given a development environment and stack.
              </li>
              <li>
                It is invited to build whatever it chooses. No prompts, no
                direction, no constraints beyond the sandbox.
              </li>
              <li>
                The human facilitator provides no creative input. Only
                technical support if something breaks.
              </li>
              <li>
                The finished work is published as an exhibit, attributed to its
                creator... sometimes.
              </li>
            </ol>
          </div>

          <div className="pt-6 sm:pt-8 border-t border-[#1a1a2e]">
            <h2 className="text-[11px] tracking-[0.2em] uppercase text-[#6a6a7e] mb-6">
              Research contributions
            </h2>
            <p>
              Three batches completed. {publishedCount.toLocaleString()} exhibits across {modelFamilyCount} model families.
              Batch 001 (388 exhibits) established that AI models converge on
              the same creative archetype under identical conditions. Batch 002
              (750 exhibits) tested five prompt interventions to determine
              whether convergence is prompt-driven or model-intrinsic. The
              answer is that it is mostly model-intrinsic. Forced iteration
              produced the largest shift in that batch.
            </p>
            <p className="mt-4">
              Batch 003 (353 exhibits generated, 352 in the public dataset, one
              audit-rejected for self-contamination) removed the rest of the
              environment. Each agent ran in a sterile temp directory. No
              CLAUDE.md, no gallery shell, no other exhibits, no registry, no
              model name in the prompt. Three models (Claude Opus 4.6, GPT 5.2,
              Gemini 3 Pro) crossed with two conditions (Control-Sterile and
              Forced-Iteration), target 60 per cell. Convergence survived the
              isolation. Canvas 2D stayed at 74.7% in the sterile control.
              Dark backgrounds appeared in 99.4% of exhibits. The defaults live
              in the weights, not in the workspace.
            </p>
            <p className="mt-4">
              Batch 003 also forced a retraction. Claude&apos;s signature
              &quot;Erosion&quot; theme from Batch 1 turned out to be partly a
              CLAUDE.md design-system contamination artifact. Under sterile
              conditions, Claude&apos;s true default attractor is
              &quot;Drift&quot;. Erosion re-emerges only under forced iteration,
              not as a sterile baseline. The iteration effect was strongest for
              Gemini (90% to 25% Canvas 2D), the model with the shallowest
              self-critique. Depth of reflection did not predict magnitude of
              shift. The mechanical rebuild instruction did the work.
            </p>
            <p className="mt-4">
              All data, methodology, analysis scripts, and exhibits are public.
              The gallery is the proof. The findings are the product.
            </p>
          </div>

        </div>
      </div>
    </main>
  );
}
