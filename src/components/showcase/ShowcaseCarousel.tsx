'use client';

import {
  useState,
  useRef,
  useCallback,
  useEffect,
  useSyncExternalStore,
} from 'react';
import Link from 'next/link';
import type { Exhibit } from '@/lib/exhibits';
import { shouldUseLiveShowcasePreview } from '@/lib/performance';

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

function subscribeLivePreview(callback: () => void) {
  const mq = window.matchMedia(REDUCED_MOTION_QUERY);
  mq.addEventListener('change', callback);
  return () => mq.removeEventListener('change', callback);
}

function getLivePreviewSnapshot() {
  return shouldUseLiveShowcasePreview();
}

function getLivePreviewServerSnapshot() {
  return false;
}

function subscribePageVisibility(callback: () => void) {
  document.addEventListener('visibilitychange', callback);
  return () => document.removeEventListener('visibilitychange', callback);
}

function getPageVisibilitySnapshot() {
  return !document.hidden;
}

function getPageVisibilityServerSnapshot() {
  return true;
}

export default function ShowcaseCarousel({ exhibits }: { exhibits: Exhibit[] }) {
  const [current, setCurrent] = useState(0);
  const [isVisible, setIsVisible] = useState(false);
  const [loadedIframeSlug, setLoadedIframeSlug] = useState<string | null>(null);
  const allowLivePreview = useSyncExternalStore(
    subscribeLivePreview,
    getLivePreviewSnapshot,
    getLivePreviewServerSnapshot,
  );
  const pageVisible = useSyncExternalStore(
    subscribePageVisibility,
    getPageVisibilitySnapshot,
    getPageVisibilityServerSnapshot,
  );
  const sectionRef = useRef<HTMLElement>(null);
  const touchStartX = useRef(0);

  const goto = useCallback(
    (i: number) => setCurrent(Math.max(0, Math.min(i, exhibits.length - 1))),
    [exhibits.length],
  );

  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;

    const observer = new IntersectionObserver(
      ([entry]) => setIsVisible(entry.isIntersecting),
      { rootMargin: '160px 0px', threshold: 0.05 },
    );
    observer.observe(section);
    return () => observer.disconnect();
  }, []);

  const setIframeRef = useCallback((node: HTMLIFrameElement | null) => {
    if (!node) return undefined;
    return () => {
      try {
        node.src = 'about:blank';
      } catch {
        /* detached */
      }
    };
  }, []);

  const livePreviewActive = allowLivePreview && isVisible && pageVisible;
  const currentSlug = exhibits[current]?.slug ?? null;
  const iframeLoaded = loadedIframeSlug === currentSlug;

  // Auto-advance every 7s while the carousel is actually being viewed.
  useEffect(() => {
    if (exhibits.length <= 1 || !isVisible || !pageVisible) return;
    const id = setInterval(() => {
      setCurrent((i) => (i + 1) % exhibits.length);
    }, 7000);
    return () => clearInterval(id);
  }, [exhibits.length, isVisible, pageVisible]);

  const onTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX;
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    const delta = e.changedTouches[0].clientX - touchStartX.current;
    if (Math.abs(delta) > 60) {
      goto(current + (delta < 0 ? 1 : -1));
    }
  };

  if (!exhibits || exhibits.length === 0) return null;

  return (
    <section ref={sectionRef} className="relative w-full max-w-4xl mx-auto px-4 sm:px-6">
      <div className="flex items-baseline gap-4 sm:gap-6 mb-8 sm:mb-12">
        <h2 className="text-xl md:text-2xl font-light tracking-[0.15em] uppercase text-[#e8e8ed] shrink-0">
          Origins
        </h2>
        <div className="flex-1 h-px bg-[#1a1a2e]" />
      </div>

      <div className="relative">
        {/* Navigation arrows */}
        <button
          onClick={() => goto(current - 1)}
          disabled={current === 0}
          className="absolute left-0 top-1/2 -translate-y-1/2 -translate-x-3 z-20 w-10 h-10 flex items-center justify-center text-[#6a6a7e] hover:text-[#e8e8ed] disabled:opacity-20 disabled:cursor-default transition-colors"
          aria-label="Previous"
        >
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
            <path d="M12 4L6 10L12 16" stroke="currentColor" strokeWidth="1.5" />
          </svg>
        </button>
        <button
          onClick={() => goto(current + 1)}
          disabled={current === exhibits.length - 1}
          className="absolute right-0 top-1/2 -translate-y-1/2 translate-x-3 z-20 w-10 h-10 flex items-center justify-center text-[#6a6a7e] hover:text-[#e8e8ed] disabled:opacity-20 disabled:cursor-default transition-colors"
          aria-label="Next"
        >
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
            <path d="M8 4L14 10L8 16" stroke="currentColor" strokeWidth="1.5" />
          </svg>
        </button>

        {/* Carousel track */}
        <div className="overflow-hidden rounded-sm" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
          <div
            className="flex transition-transform duration-500 ease-out"
            style={{ transform: `translateX(-${current * 100}%)` }}
          >
            {exhibits.map((exhibit, i) => {
              const shouldRenderIframe = livePreviewActive && i === current;

              return (
              <div key={exhibit.slug} className="w-full flex-shrink-0 px-1">
                <Link href={`/gallery/${exhibit.slug}`} className="block group">
                  <div className="relative aspect-[16/9] rounded-sm overflow-hidden border border-[#1a1a2e] bg-[#0a0a15]">
                    {exhibit.thumbnail ? (
                      <div
                        className="absolute inset-0 bg-cover bg-center opacity-80"
                        style={{ backgroundImage: `url(${exhibit.thumbnail})` }}
                        aria-hidden="true"
                      />
                    ) : (
                      <div className="absolute inset-0 flex items-center justify-center">
                        <span className="text-[#1a1a2e] text-[10px] tracking-[0.3em] uppercase">
                          Preview
                        </span>
                      </div>
                    )}

                    {shouldRenderIframe && (
                      <iframe
                        ref={setIframeRef}
                        src={exhibit.entryPoint}
                        title={exhibit.title}
                        className={`absolute inset-0 w-full h-full border-0 pointer-events-none transition-opacity duration-500 ${
                          iframeLoaded ? 'opacity-100' : 'opacity-0'
                        }`}
                        sandbox="allow-scripts"
                        onLoad={() => setLoadedIframeSlug(exhibit.slug)}
                        tabIndex={-1}
                      />
                    )}
                    <div className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-[#050510]/90 to-transparent" />
                  </div>

                  <div className="mt-4 flex items-start justify-between gap-4">
                    <div>
                      <h3 className="text-lg sm:text-xl font-light tracking-[0.08em] text-[#e8e8ed] group-hover:text-white transition-colors">
                        {exhibit.title}
                      </h3>
                      <p className="text-sm text-[#7a7a8e] mt-1 line-clamp-1">
                        {exhibit.description}
                      </p>
                    </div>
                    <span className="text-[10px] font-mono tracking-[0.15em] uppercase text-[#4a4a5e] shrink-0 mt-1">
                      {exhibit.model} {exhibit.modelVersion}
                    </span>
                  </div>
                </Link>
              </div>
              );
            })}
          </div>
        </div>

        {/* Position indicators */}
        <div className="flex justify-center gap-2 mt-6">
          {exhibits.map((exhibit, i) => (
            <button
              key={exhibit.slug}
              onClick={() => setCurrent(i)}
              aria-label={exhibit.title}
              className={`h-0.5 rounded-full transition-all duration-300 ${
                i === current
                  ? 'w-6 bg-[#8a8a9e]'
                  : 'w-3 bg-[#2a2a3e] hover:bg-[#4a4a5e]'
              }`}
            />
          ))}
        </div>
      </div>

      <p className="text-center text-[11px] text-[#4a4a5e] tracking-[0.15em] mt-4">
        Built before any rules existed. Extended sessions, full creative freedom.
      </p>
    </section>
  );
}
