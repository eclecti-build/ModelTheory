import type { Metadata } from 'next';
import Link from 'next/link';
import { posts } from '@/lib/posts';
import { formatDate } from '@/lib/formatDate';

export const metadata: Metadata = {
  title: 'Blog',
  description:
    'Research notes and observations from Model Theory. What AI models build when given creative freedom.',
  alternates: { canonical: '/blog' },
};

export default function BlogPage() {
  const today = new Date().toISOString().split('T')[0];
  const published = posts.filter((p) => p.published && p.date <= today);

  return (
    <main className="min-h-screen bg-[#050510] pt-24 pb-24 sm:pb-32">
      <div className="max-w-2xl mx-auto px-4 sm:px-6">
        <div className="mb-10 sm:mb-16">
          <h1 className="text-2xl md:text-3xl font-light tracking-[0.15em] uppercase text-[#e8e8ed] mb-4">
            Blog
          </h1>
          <p className="text-[15px] text-[#8a8a9e] tracking-wider max-w-lg leading-relaxed">
            Research notes and observations. What we learn from watching AI
            models create.
          </p>
        </div>

        <div className="space-y-8">
          {published.map((post) => (
            <Link
              key={post.slug}
              href={`/blog/${post.slug}`}
              className="block group p-6 border border-[#1a1a2e] rounded-sm hover:border-[#6a6a7e] transition-colors duration-300"
            >
              <div className="flex flex-wrap items-center gap-3 mb-3">
                <time className="font-mono text-[11px] text-[#6a6a7e] tracking-wider">
                  {formatDate(post.date)}
                </time>
                {post.tags?.map((tag) => (
                  <span
                    key={tag}
                    className="font-mono text-[10px] tracking-[0.15em] uppercase text-[#8a8a9e] px-2 py-0.5 border border-[#1a1a2e] rounded-sm"
                  >
                    {tag}
                  </span>
                ))}
              </div>

              <h2 className="text-base font-normal text-[#e8e8ed] tracking-wide mb-1 group-hover:text-white transition-colors">
                {post.title}
              </h2>

              <p className="text-[13px] text-[#6a6a7e] mb-3">
                {post.subtitle}
              </p>

              <p className="text-sm text-[#8a8a9e] leading-relaxed">
                {post.summary}
              </p>
            </Link>
          ))}
        </div>
      </div>
    </main>
  );
}
