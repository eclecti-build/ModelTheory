'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';

interface ExhibitReferenceProps {
  slug: string;
  title: string;
  model: string;
  modelVersion?: string;
  entryPoint: string;
  thumbnail?: string;
  side: 'left' | 'right';
}

export default function ExhibitReference({
  slug,
  title,
  model,
  modelVersion,
  thumbnail,
  side,
}: ExhibitReferenceProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.2 }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <>
      {/* Desktop: positioned in margin */}
      <div
        ref={ref}
        className={`hidden xl:block absolute top-0 w-[220px] transition-all duration-700 ${
          visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'
        } ${side === 'left' ? 'right-[calc(100%+2rem)]' : 'left-[calc(100%+2rem)]'}`}
      >
        <Link href={`/gallery/${slug}`} className="group block">
          <div className="border border-[#1a1a2e] rounded-sm overflow-hidden bg-[#0a0a15] hover:border-[#2a2a3e] transition-colors duration-300">
            <div className="aspect-[16/10] bg-[#08081a] relative overflow-hidden">
              {thumbnail ? (
                <img
                  src={thumbnail}
                  alt={title}
                  className="w-full h-full object-cover opacity-70 group-hover:opacity-100 transition-opacity duration-500"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center">
                  <div className="text-[#1a1a2e] text-[9px] tracking-[0.3em] uppercase">
                    Exhibit
                  </div>
                </div>
              )}
            </div>
            <div className="p-3">
              <p className="text-[11px] font-mono tracking-wider text-[#4a4a5e] mb-1">
                {model}
                {modelVersion && ` · ${modelVersion}`}
              </p>
              <p className="text-[12px] text-[#e8e8ed] tracking-wide group-hover:text-white transition-colors duration-300">
                {title}
              </p>
            </div>
          </div>
        </Link>
      </div>

      {/* Mobile: inline compact card */}
      <div
        className={`xl:hidden my-6 transition-all duration-700 ${
          visible ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <Link href={`/gallery/${slug}`} className="group block">
          <div className="flex gap-3 border border-[#1a1a2e] rounded-sm overflow-hidden bg-[#0a0a15] hover:border-[#2a2a3e] transition-colors duration-300">
            <div className="w-24 flex-shrink-0 bg-[#08081a] relative overflow-hidden">
              {thumbnail ? (
                <img
                  src={thumbnail}
                  alt={title}
                  className="w-full h-full object-cover opacity-70 group-hover:opacity-100 transition-opacity duration-500"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center aspect-[16/10]">
                  <div className="text-[#1a1a2e] text-[9px] tracking-[0.3em] uppercase">
                    Exhibit
                  </div>
                </div>
              )}
            </div>
            <div className="py-2.5 pr-3 min-w-0">
              <p className="text-[10px] font-mono tracking-wider text-[#4a4a5e] mb-0.5">
                {model}
                {modelVersion && ` · ${modelVersion}`}
              </p>
              <p className="text-[12px] text-[#e8e8ed] tracking-wide group-hover:text-white transition-colors duration-300 truncate">
                {title}
              </p>
            </div>
          </div>
        </Link>
      </div>
    </>
  );
}
