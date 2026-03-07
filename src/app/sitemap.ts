import type { MetadataRoute } from 'next';
import { posts } from '@/lib/posts';
import { findings } from '@/lib/findings';
import { exhibits } from '@/lib/exhibits';

const BASE = 'https://modeltheory.co';

export default function sitemap(): MetadataRoute.Sitemap {
  const staticPages: MetadataRoute.Sitemap = [
    { url: BASE, changeFrequency: 'weekly', priority: 1.0 },
    { url: `${BASE}/gallery`, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${BASE}/blog`, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${BASE}/findings`, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${BASE}/log`, changeFrequency: 'monthly', priority: 0.5 },
    { url: `${BASE}/about`, changeFrequency: 'monthly', priority: 0.5 },
  ];

  const today = new Date().toISOString().split('T')[0];

  const blogPages: MetadataRoute.Sitemap = posts
    .filter((p) => p.published && p.date <= today)
    .map((p) => ({
      url: `${BASE}/blog/${p.slug}`,
      lastModified: p.date,
      changeFrequency: 'monthly' as const,
      priority: 0.7,
    }));

  const findingsPages: MetadataRoute.Sitemap = findings
    .filter((f) => f.published)
    .map((f) => ({
      url: `${BASE}/findings/${f.slug}`,
      lastModified: f.date,
      changeFrequency: 'monthly' as const,
      priority: 0.8,
    }));

  const exhibitPages: MetadataRoute.Sitemap = exhibits
    .filter((e) => e.published)
    .map((e) => ({
      url: `${BASE}/gallery/${e.slug}`,
      lastModified: e.date,
      changeFrequency: 'yearly' as const,
      priority: 0.4,
    }));

  return [...staticPages, ...blogPages, ...findingsPages, ...exhibitPages];
}
