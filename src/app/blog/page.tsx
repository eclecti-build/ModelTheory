import type { Metadata } from 'next';
import Link from 'next/link';
import { posts } from '@/lib/posts';

export const metadata: Metadata = {
  title: 'Blog',
  description:
    'Research notes and observations from Model Theory. What AI models build when given creative freedom.',
};

export default function BlogPage() {
  const published = posts.filter((p) => p.published);

  return (
    <main className="min-h-screen bg-[#050510] pt-24 pb-24 sm:pb-32">
      <div className="max-w-2xl mx-auto px-4 sm:px-6">
        <div className="mb-10 sm:mb-16">
          <h1 className="text-2xl md:text-3xl font-light tracking-[0.15em] uppercase text-[#e8e8ed] mb-4">
            Blog
          </h1>
          <p className="text-[15px] text-[#7a7a8e] tracking-wider max-w-lg leading-relaxed">
            Research notes and observations. What we learn from watching AI
            models create.
          </p>
        </div>

        <div className="space-y-8">
          {published.map((post) => (
            <Link
              key={post.slug}
              href={`/blog/${post.slug}`}
              className="block group p-6 border border-[#1a1a2e] rounded-sm hover:border-[#4a4a5e] transition-colors duration-300"
            >
              <div className="flex flex-wrap items-center gap-3 mb-3">
                <time className="font-mono text-[11px] text-[#4a4a5e] tracking-wider">
                  {post.date}
                </time>
                {post.tags?.map((tag) => (
                  <span
                    key={tag}
                    className="font-mono text-[10px] tracking-[0.15em] uppercase text-[#7a7a8e] px-2 py-0.5 border border-[#1a1a2e] rounded-sm"
                  >
                    {tag}
                  </span>
                ))}
              </div>

              <h2 className="text-base font-normal text-[#e8e8ed] tracking-wide mb-1 group-hover:text-white transition-colors">
                {post.title}
              </h2>

              <p className="text-[13px] text-[#4a4a5e] mb-3">
                {post.subtitle}
              </p>

              <p className="text-sm text-[#7a7a8e] leading-relaxed">
                {post.summary}
              </p>
            </Link>
          ))}
        </div>
      </div>
    </main>
  );
}
