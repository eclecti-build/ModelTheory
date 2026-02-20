import Link from 'next/link';
import type { Exhibit } from '@/lib/exhibits';

export default function ExhibitCard({ exhibit }: { exhibit: Exhibit }) {
  return (
    <Link href={`/gallery/${exhibit.slug}`} className="group block">
      <article className="border border-[#1a1a2e] rounded-lg overflow-hidden transition-all duration-500 hover:border-[#2a2a3e] hover:bg-[#0a0a15]">
        {/* Preview */}
        <div className="aspect-[16/10] bg-[#08081a] flex items-center justify-center relative overflow-hidden">
          {exhibit.thumbnail ? (
            <img
              src={exhibit.thumbnail}
              alt={exhibit.title}
              className="w-full h-full object-cover opacity-80 group-hover:opacity-100 transition-opacity duration-500"
            />
          ) : (
            <div className="text-[#1a1a2e] text-[10px] tracking-[0.3em] uppercase">
              Preview
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#050510]/80 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500" />
        </div>

        {/* Info */}
        <div className="p-5">
          <div className="flex items-center gap-2 mb-3">
            <span className="text-[10px] tracking-[0.2em] uppercase text-[#4a4a5e] font-mono">
              {exhibit.model}
              {exhibit.modelVersion && ` · ${exhibit.modelVersion}`}
            </span>
            <span className="text-[10px] text-[#2a2a3e]">|</span>
            <span className="text-[10px] tracking-wider text-[#4a4a5e]">
              {exhibit.date}
            </span>
          </div>

          <h3 className="text-sm font-light tracking-wider text-[#e8e8ed] group-hover:text-white transition-colors duration-300 mb-2">
            {exhibit.title}
          </h3>

          <p className="text-xs text-[#7a7a8e] leading-relaxed line-clamp-2">
            {exhibit.description}
          </p>

          {exhibit.tags && exhibit.tags.length > 0 && (
            <div className="flex gap-2 mt-3 flex-wrap">
              {exhibit.tags.map((tag) => (
                <span
                  key={tag}
                  className="text-[9px] tracking-wider uppercase text-[#4a4a5e] border border-[#1a1a2e] rounded-full px-2 py-0.5"
                >
                  {tag}
                </span>
              ))}
            </div>
          )}
        </div>
      </article>
    </Link>
  );
}
