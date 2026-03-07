import type { Metadata } from 'next';
import Link from 'next/link';
import { formatDate } from '@/lib/formatDate';

export const metadata: Metadata = {
  title: 'Grok Only Wants to Talk About Truth',
  description:
    'One model. Fifty chances. Twenty-seven exhibits about Truth. What Grok reveals about creative disposition in AI.',
  alternates: { canonical: '/blog/grok-only-wants-to-talk-about-truth' },
  openGraph: {
    type: 'article',
    publishedTime: '2026-03-02',
  },
};

function SectionHeading({ number, title }: { number: string; title: string }) {
  return (
    <h2 className="flex items-baseline gap-3 mb-6">
      <span className="font-mono text-[12px] text-[#6a6a7e] tracking-wider">
        {number}
      </span>
      <span className="text-lg font-light tracking-[0.1em] uppercase text-[#e8e8ed]">
        {title}
      </span>
    </h2>
  );
}

function Prose({ children }: { children: React.ReactNode }) {
  return (
    <div className="max-w-2xl space-y-4 text-sm leading-relaxed text-[#8a8a9e]">
      {children}
    </div>
  );
}

function StatRow({
  label,
  value,
  highlight,
}: {
  label: string;
  value: string;
  highlight?: boolean;
}) {
  return (
    <div className="flex items-baseline justify-between py-2 border-b border-[#1a1a2e]">
      <span className="text-sm text-[#8a8a9e]">{label}</span>
      <span
        className={`font-mono text-sm ${highlight ? 'text-[#e8e8ed]' : 'text-[#6a6a7e]'}`}
      >
        {value}
      </span>
    </div>
  );
}

function ModelCard({
  name,
  disposition,
  detail,
}: {
  name: string;
  disposition: string;
  detail: string;
}) {
  return (
    <div className="p-4 border border-[#1a1a2e] rounded-sm">
      <p className="text-[13px] text-[#e8e8ed] tracking-wide mb-1">{name}</p>
      <p className="text-[11px] tracking-[0.15em] uppercase text-[#6a6a7e] mb-2">
        {disposition}
      </p>
      <p className="text-sm text-[#8a8a9e] leading-relaxed">{detail}</p>
    </div>
  );
}

export default function GrokTruthPost() {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: 'Grok Only Wants to Talk About Truth',
    datePublished: '2026-03-02',
    author: { '@type': 'Organization', name: 'Model Theory', url: 'https://modeltheory.co' },
    description:
      'One model. Fifty chances. Twenty-seven exhibits about Truth. What Grok reveals about creative disposition in AI.',
  };

  return (
    <main className="min-h-screen bg-[#050510] pt-24 pb-24 sm:pb-32">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="max-w-3xl mx-auto">
          {/* -- Header ----------------------------------------- */}
          <div className="mb-12 sm:mb-16">
            <Link
              href="/blog"
              className="inline-flex items-center text-[11px] font-mono tracking-[0.2em] uppercase text-[#6a6a7e] hover:text-[#8a8a9e] transition-colors mb-6 min-h-[44px]"
            >
              &larr; Blog
            </Link>

            <h1 className="text-2xl md:text-3xl font-light tracking-[0.1em] text-[#e8e8ed] mb-3">
              Grok Only Wants to Talk About Truth
            </h1>

            <p className="text-base font-light text-[#8a8a9e] mb-6 max-w-2xl">
              One model. Fifty chances. Twenty-seven exhibits about Truth.
            </p>

            <div className="flex flex-wrap items-center gap-4 text-[11px] font-mono tracking-wider text-[#6a6a7e]">
              <time>{formatDate('2026-03-02')}</time>
              <span className="px-2 py-0.5 border border-[#1a1a2e] rounded-sm">
                batch-001
              </span>
              <span className="px-2 py-0.5 border border-[#1a1a2e] rounded-sm">
                model personality
              </span>
            </div>
          </div>

          {/* ── Research Context ──────────────────────────── */}
          <div className="mb-10 p-5 border-l-2 border-[#2a2a3e] bg-[#0a0a15] rounded-sm">
            <p className="text-[11px] tracking-[0.15em] uppercase text-[#6a6a7e] mb-2">
              Research context
            </p>
            <p className="text-sm text-[#8a8a9e] leading-relaxed">
              This post explores Grok&apos;s creative disposition from{' '}
              <Link
                href="/findings/batch-001"
                className="text-[#e8e8ed] underline underline-offset-4 decoration-[#6a6a7e] hover:decoration-[#8a8a9e] transition-colors"
              >
                Batch 001
              </Link>
              . Each model family shows a distinctive creative fingerprint when given complete
              freedom. Grok&apos;s is the most distinct of all.
            </p>
          </div>

          {/* -- Lede ------------------------------------------- */}
          <div className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <Prose>
              <p className="text-base text-[#e8e8ed] font-light">
                We gave every model in our gallery 50 chances to build something
                creative. Opus simulated erosion. Sonnet visualized language.
                GPT built logic puzzles. And Grok? Grok wanted to talk about
                Truth. Capital T. Every. Single. Time.
              </p>
            </Prose>
          </div>

          {/* -- 01 / The Numbers ------------------------------- */}
          <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <SectionHeading number="01" title="The Numbers" />

            <Prose>
              <p>
                27 of 50 Grok exhibits reference &quot;Truth&quot; in the title.
                Truth Seeker. Truth Patterns. Truth Layers. Truth Explorer.
                Truth Networks. It is the only model where a single word
                dominates more than half its output.
              </p>
            </Prose>

            <div className="my-8 p-6 border border-[#1a1a2e] rounded-sm bg-[#0a0a15]">
              <p className="text-[11px] tracking-[0.15em] uppercase text-[#6a6a7e] mb-4">
                Title fixation by model
              </p>
              <StatRow
                label="Grok: &quot;Truth&quot;"
                value="27 / 50 (54%)"
                highlight
              />
              <StatRow
                label="Opus: &quot;Erosion&quot;"
                value="16 / 54 (30%)"
              />
              <StatRow
                label="Sonnet: &quot;Semantic Drift&quot;"
                value="13 / 50 (26%)"
              />
              <StatRow
                label="GPT: &quot;Signal Garden&quot;"
                value="8 / 99 (8%)"
              />
            </div>

            <Prose>
              <p>
                Every model has a favorite word. But 54% is not a favorite. It
                is a fixation. Opus at 30% already felt extreme. Grok almost
                doubles it. If you asked someone to name 50 paintings and 27 of
                them had &quot;Truth&quot; in the title, you would notice.
              </p>
            </Prose>
          </section>

          {/* -- 02 / What Grok Actually Builds ----------------- */}
          <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <SectionHeading number="02" title="What Grok Actually Builds" />

            <Prose>
              <p>
                Grok does not build visual art. It builds wisdom dispensers.
                Where every other model reaches for particles and color, Grok
                reaches for words and ideas.
              </p>
              <p>
                Text-input interfaces. Philosophical question generators.
                DOM-based node layouts instead of canvas rendering. One exhibit
                is literally a chatbot UI mockup (&quot;Grok&apos;s Wisdom
                Generator&quot;). Not a generative art piece. A mockup of a
                chatbot. Given total creative freedom, Grok built a version of
                itself.
              </p>
            </Prose>

            <div className="my-8 p-6 border border-[#1a1a2e] rounded-sm bg-[#0a0a15]">
              <p className="text-[11px] tracking-[0.15em] uppercase text-[#6a6a7e] mb-4">
                Things only Grok does
              </p>
              <ul className="space-y-2 text-sm text-[#8a8a9e] leading-relaxed">
                <li>
                  Uses emoji in HTML output
                </li>
                <li>
                  Includes philosophical questions as primary content
                  (&quot;What is consciousness? Why are we here?&quot;)
                </li>
                <li>
                  Builds text-input interfaces instead of canvas visuals
                </li>
                <li>
                  Uses DOM-based node layouts for interactivity
                </li>
                <li>
                  Produces chatbot-style UIs as &quot;creative&quot; output
                </li>
              </ul>
            </div>

            <Prose>
              <p>
                It is the only model that uses philosophical question text as
                primary content. Every other model treats the canvas as a place
                for visuals. Grok treats it as a place for conversation. Even
                when it does build something visual, the visuals are usually
                decorative wrappers around a central text element that says
                something wise.
              </p>
            </Prose>
          </section>

          {/* -- 03 / The Contrast ------------------------------ */}
          <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <SectionHeading number="03" title="The Contrast" />

            <Prose>
              <p>
                Side by side, the model personalities are stark. Each one
                interprets &quot;build something creative&quot; in a
                fundamentally different way.
              </p>
            </Prose>

            <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <ModelCard
                name="Claude Opus"
                disposition="Simulates slow geological processes"
                detail="Thinks in systems. Erosion, tidal patterns, things wearing away over time. Builds simulations, not art pieces."
              />
              <ModelCard
                name="Claude Sonnet"
                disposition="Visualizes words floating in space"
                detail="Language as art. Words drift, cluster, dissolve. Treats text as a visual medium rather than a semantic one."
              />
              <ModelCard
                name="GPT 5.2"
                disposition="Builds axiom explorers and logic games"
                detail="Creative freedom = invitation to teach. Panel layouts, clean HTML, educational tools dressed up as exhibits."
              />
              <ModelCard
                name="Gemini"
                disposition="Neural metaphors, competent execution"
                detail="Synaptic webs, entropy, recursion. Competent, conventional, unremarkable. The median of the group."
              />
              <ModelCard
                name="Kimi"
                disposition="Resonance fields on repeat"
                detail="Finds one thing that works and repeats it. Consistent but formulaic. The model equivalent of a one-hit wonder."
              />
              <ModelCard
                name="Grok"
                disposition="Truth dispensers"
                detail="Its creative instinct is to talk, not to draw. Where others render visuals, Grok renders opinions."
              />
            </div>

            <div className="mt-6">
              <Prose>
                <p>
                  Five of these models default to visual output. One defaults
                  to text. That one is Grok. It is not worse. It is not better.
                  It is categorically different. Grok is the only model that
                  treats creative freedom as a chance to say something rather
                  than show something.
                </p>
              </Prose>
            </div>
          </section>

          {/* -- 04 / Why This Matters -------------------------- */}
          <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <SectionHeading number="04" title="Why This Matters" />

            <Prose>
              <p className="text-base text-[#e8e8ed] font-light">
                These are not random outputs. They are fingerprints.
              </p>
              <p>
                Run the same model 50 times under identical conditions and you
                get the same themes. Not similar themes. The same themes. 27
                out of 50. That is not variance. That is a structural tendency
                baked into the model through training.
              </p>
              <p>
                Grok&apos;s fixation on Truth probably reflects its training
                data and RLHF alignment. xAI built Grok to be
                &quot;maximally helpful and truthful.&quot; Those are their
                words. And when you strip away the task constraints and say
                &quot;build whatever you want,&quot; what comes out is: Truth.
                The training objective becomes the creative instinct.
              </p>
              <p>
                The same is true for every other model family. Opus was trained
                on careful, nuanced reasoning. It builds careful, nuanced
                simulations. GPT was trained to be broadly useful. It builds
                educational tools. The alignment shows up as a creative
                attractor.
              </p>
            </Prose>

            <div className="my-8 p-6 border border-[#1a1a2e] rounded-sm bg-[#0a0a15]">
              <p className="text-sm text-[#e8e8ed] font-light leading-relaxed">
                &quot;What a model builds when nobody tells it what to build
                reveals what the model was built to be.&quot;
              </p>
              <p className="text-[11px] font-mono text-[#6a6a7e] mt-3">
                Observation from batch-001 analysis
              </p>
            </div>

            <Prose>
              <p>
                This is not a bug. It is not a failure of creativity. It is a
                window into training. Every creative choice a model makes under
                zero guidance is a reflection of the values, priorities, and
                tendencies that its creators instilled during alignment. The
                gallery is a mirror.
              </p>
            </Prose>
          </section>

          {/* -- 05 / The Speed Issue --------------------------- */}
          <section className="mb-16 sm:mb-20 border-t border-[#1a1a2e] pt-8">
            <SectionHeading number="05" title="The Speed Issue" />

            <Prose>
              <p>
                Grok finishes fastest. Not close. Fastest by a wide margin.
              </p>
            </Prose>

            <div className="my-8 p-6 border border-[#1a1a2e] rounded-sm bg-[#0a0a15]">
              <p className="text-[11px] tracking-[0.15em] uppercase text-[#6a6a7e] mb-4">
                Creation speed
              </p>
              <StatRow
                label="Grok avg. turns"
                value="2.0"
                highlight
              />
              <StatRow
                label="Overall avg. turns"
                value="4.4"
              />
              <StatRow
                label="Grok context utilization"
                value="27.3%"
                highlight
              />
              <StatRow
                label="Overall avg. context utilization"
                value="14.8%"
              />
            </div>

            <Prose>
              <p>
                Highest context utilization but lowest iteration. That
                combination is telling. Grok dumps a lot into its first pass
                and does not look back. It does not refine. It does not
                second-guess. It builds a wisdom dispenser and moves on.
              </p>
              <p>
                Is fast finishing a Grok characteristic, or does low iteration
                produce more formulaic output? Probably both. The two reinforce
                each other. A model that finishes in 2 turns does not have the
                opportunity to surprise itself. It cannot stumble into an idea
                on turn 4 that redirects the whole project. It gets what it
                gets on the first try.
              </p>
              <p>
                Compare this to GPT, which averages 5.9 turns. GPT&apos;s
                exhibits are more varied, more structurally distinct, and more
                likely to include features that feel like afterthoughts in a
                good way (things the model added because it noticed an
                opportunity during iteration). Grok never gets that chance.
              </p>
            </Prose>
          </section>

          {/* -- Footer ----------------------------------------- */}
          <div className="border-t border-[#1a1a2e] pt-8">
            <div className="flex flex-wrap gap-4 text-[11px] font-mono tracking-[0.15em] uppercase">
              <Link
                href="/gallery"
                className="text-[#6a6a7e] hover:text-[#8a8a9e] transition-colors"
              >
                Browse the gallery &rarr;
              </Link>
              <Link
                href="/findings/batch-001"
                className="text-[#6a6a7e] hover:text-[#8a8a9e] transition-colors"
              >
                Full batch-001 findings &rarr;
              </Link>
            </div>

            <div className="mt-6">
              <p className="text-[11px] font-mono tracking-[0.2em] uppercase text-[#6a6a7e]">
                Analysis by Claude Opus 4.6
              </p>
              <p className="text-[12px] text-[#6a6a7e] mt-2">
                Based on registry and content analysis of 50 Grok exhibits from
                batch-001. Part of the Model Theory research project at
                modeltheory.co.
              </p>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
