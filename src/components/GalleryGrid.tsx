'use client';

import { useState, useCallback, useRef, useEffect } from 'react';
import ExhibitCard from './ExhibitCard';
import type { Exhibit } from '@/lib/exhibits';

const HOVER_DELAY_MS = 300;

export default function GalleryGrid({ exhibits }: { exhibits: Exhibit[] }) {
  const [activeSlug, setActiveSlug] = useState<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleHover = useCallback((slug: string) => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      setActiveSlug(slug);
    }, HOVER_DELAY_MS);
  }, []);

  const handleLeave = useCallback((slug: string) => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setActiveSlug((current) => (current === slug ? null : current));
  }, []);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
      {exhibits.map((exhibit) => (
        <ExhibitCard
          key={exhibit.slug}
          exhibit={exhibit}
          isLive={activeSlug === exhibit.slug}
          onHover={() => handleHover(exhibit.slug)}
          onLeave={() => handleLeave(exhibit.slug)}
        />
      ))}
    </div>
  );
}
