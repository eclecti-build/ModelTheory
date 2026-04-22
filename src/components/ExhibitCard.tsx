'use client';

import { useState, useEffect, useRef, useCallback, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { type Exhibit, getBatchGroup, getBatchLabel } from '@/lib/exhibits';
import { formatDate } from '@/lib/formatDate';

/* ── Iframe concurrency pool (external store) ──
   Limits live iframes across all ExhibitCard instances.
   Cards register on hover; unregister on mouseleave or scroll-out.
   The pool promotes waiting cards in FIFO order as slots free up.
   Render state is derived via useSyncExternalStore, not local setState.
   Tab visibility: all iframes are cleared when tab is hidden. */
import { getIframeLimit } from '@/lib/performance';

let maxIframes = 3; // updated from performance module on client init
let activeSlots = new Set<string>();
const waitingQueue: string[] = [];
const poolListeners = new Set<() => void>();

function notifyPool() {
  for (const listener of poolListeners) listener();
}

function subscribePool(listener: () => void) {
  poolListeners.add(listener);
  return () => { poolListeners.delete(listener); };
}

function getPoolSnapshot(): ReadonlySet<string> {
  return activeSlots;
}

const emptySet = new Set<string>();
function getPoolServerSnapshot(): ReadonlySet<string> {
  return emptySet;
}

function registerIframeCard(slug: string) {
  if (activeSlots.has(slug)) return;
  if (activeSlots.size < maxIframes) {
    activeSlots = new Set(activeSlots);
    activeSlots.add(slug);
    notifyPool();
    return;
  }
  if (!waitingQueue.includes(slug)) {
    waitingQueue.push(slug);
  }
}

function unregisterIframeCard(slug: string) {
  const wasActive = activeSlots.has(slug);
  const waitIdx = waitingQueue.indexOf(slug);
  if (waitIdx >= 0) waitingQueue.splice(waitIdx, 1);
  if (!wasActive) return;

  activeSlots = new Set(activeSlots);
  activeSlots.delete(slug);
  // Promote from waiting queue
  while (waitingQueue.length > 0 && activeSlots.size < maxIframes) {
    const next = waitingQueue.shift()!;
    activeSlots.add(next);
  }
  notifyPool();
}

function clearAllIframes() {
  if (activeSlots.size === 0 && waitingQueue.length === 0) return;
  activeSlots = new Set<string>();
  waitingQueue.length = 0;
  notifyPool();
}

// Tab-visibility: clear all iframes when tab goes hidden (singleton guard for HMR)
let visListenerAttached = false;
if (typeof document !== 'undefined' && !visListenerAttached) {
  visListenerAttached = true;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      clearAllIframes();
    }
  });
  // Initialize iframe limit from performance module
  maxIframes = getIframeLimit();
}

/* ── Mobile detection (external store) ── */
const MOBILE_QUERY = '(max-width: 767px)';

function subscribeMobileQuery(callback: () => void) {
  const mq = window.matchMedia(MOBILE_QUERY);
  mq.addEventListener('change', callback);
  return () => mq.removeEventListener('change', callback);
}

function getMobileSnapshot() {
  return window.matchMedia(MOBILE_QUERY).matches;
}

function getMobileServerSnapshot() {
  return false;
}

/* ── Component ── */
interface ExhibitCardProps {
  exhibit: Exhibit;
}

export default function ExhibitCard({ exhibit }: ExhibitCardProps) {
  const [iframeLoaded, setIframeLoaded] = useState(false);
  const [iframeErrored, setIframeErrored] = useState(false);
  const [imgErrored, setImgErrored] = useState(false);
  const isMobile = useSyncExternalStore(subscribeMobileQuery, getMobileSnapshot, getMobileServerSnapshot);
  const pool = useSyncExternalStore(subscribePool, getPoolSnapshot, getPoolServerSnapshot);
  const cardRef = useRef<HTMLAnchorElement>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const hoverTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isInViewport = useRef(false);
  const [prevHasSlot, setPrevHasSlot] = useState(false);

  const hasSlot = pool.has(exhibit.slug);

  // Render-phase derived-state reset (React 19 recommended pattern). On slot
  // acquisition (false -> true), clear any prior error so a fresh load runs.
  if (hasSlot !== prevHasSlot) {
    if (hasSlot && iframeErrored) {
      setIframeErrored(false);
    }
    setPrevHasSlot(hasSlot);
  }

  // Proactively blank iframe src when slot is lost (true -> false), before
  // React unmounts the iframe, so the exhibit's JS / WebGL / audio heap is
  // released promptly rather than lingering during transition.
  useEffect(() => {
    if (!hasSlot && iframeRef.current) {
      try { iframeRef.current.src = 'about:blank'; } catch { /* detached */ }
    }
  }, [hasSlot]);

  // IntersectionObserver — cleanup only (unregister when scrolled out)
  useEffect(() => {
    const el = cardRef.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        isInViewport.current = entry.isIntersecting;
        if (!entry.isIntersecting) {
          // Card scrolled out — cancel pending hover, unregister
          if (hoverTimeout.current) {
            clearTimeout(hoverTimeout.current);
            hoverTimeout.current = null;
          }
          unregisterIframeCard(exhibit.slug);
          setIframeLoaded(false);
        }
      },
      { threshold: 0 }
    );

    observer.observe(el);
    // Capture ref objects locally so cleanup reads the same refs the effect did.
    const hoverTimeoutRef = hoverTimeout;
    const iframeRefLocal = iframeRef;
    return () => {
      observer.disconnect();
      // Unmount cleanup: cancel pending hover, blank iframe, release iframe slot
      if (hoverTimeoutRef.current) {
        clearTimeout(hoverTimeoutRef.current);
        hoverTimeoutRef.current = null;
      }
      const iframeEl = iframeRefLocal.current;
      if (iframeEl) {
        try { iframeEl.src = 'about:blank'; } catch { /* detached */ }
      }
      unregisterIframeCard(exhibit.slug);
    };
  }, [exhibit.slug]);

  // Hover handlers — 300ms debounce before registering iframe
  const onMouseEnter = useCallback(() => {
    if (isMobile || !isInViewport.current) return;
    hoverTimeout.current = setTimeout(() => {
      registerIframeCard(exhibit.slug);
    }, 300);
  }, [isMobile, exhibit.slug]);

  const onMouseLeave = useCallback(() => {
    if (hoverTimeout.current) {
      clearTimeout(hoverTimeout.current);
      hoverTimeout.current = null;
    }
    unregisterIframeCard(exhibit.slug);
    setIframeLoaded(false);
  }, [exhibit.slug]);

  return (
    <Link
      ref={cardRef}
      href={`/gallery/${exhibit.slug}`}
      className="group block"
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
    >
      <article className="border border-[#1a1a2e] rounded-lg overflow-hidden transition-all duration-300 hover:border-[#3a3a4e] hover:bg-[#0c0c1a] hover:scale-[1.01] hover:shadow-lg hover:shadow-black/20">
        {/* Preview */}
        <div className="aspect-[16/10] bg-[#08081a] relative overflow-hidden">
          {/* Static layer: thumbnail or placeholder */}
          {exhibit.thumbnail && !imgErrored ? (
            <img
              src={exhibit.thumbnail}
              alt={exhibit.title}
              onError={() => setImgErrored(true)}
              className="w-full h-full object-cover opacity-80 group-hover:opacity-100 transition-opacity duration-500"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center">
              <div className="text-[#1a1a2e] text-[10px] tracking-[0.3em] uppercase">
                Preview
              </div>
            </div>
          )}

          {/* Live iframe layer — renders when card has an iframe slot and has not errored */}
          {hasSlot && !iframeErrored && (
            <iframe
              ref={iframeRef}
              src={exhibit.entryPoint}
              className={`absolute inset-0 w-full h-full border-0 pointer-events-none transition-opacity duration-700 ${
                iframeLoaded ? 'opacity-100' : 'opacity-0'
              }`}
              sandbox="allow-scripts"
              onLoad={() => setIframeLoaded(true)}
              onError={() => {
                setIframeErrored(true);
                unregisterIframeCard(exhibit.slug);
              }}
              title={`${exhibit.title} preview`}
              aria-hidden="true"
              tabIndex={-1}
            />
          )}

          {/* Hover gradient overlay */}
          <div className="absolute inset-0 bg-gradient-to-t from-[#050510]/80 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none" />
        </div>

        {/* Info */}
        <div className="p-4 sm:p-5">
          <div className="flex items-center gap-2 mb-2 sm:mb-3">
            <span className="text-[11px] tracking-[0.2em] uppercase text-[#6a6a7e] font-mono">
              {exhibit.model}
              {exhibit.modelVersion && ` · ${exhibit.modelVersion}`}
            </span>
            <span className="text-[10px] text-[#2a2a3e]">|</span>
            <span className="text-[10px] tracking-wider text-[#6a6a7e]">
              {formatDate(exhibit.date)}
            </span>
            {exhibit.batchId && (
              <>
                <span className="text-[10px] text-[#2a2a3e]">|</span>
                <span className="text-[10px] tracking-[0.15em] uppercase text-[#6a6a7e] font-mono">
                  {getBatchLabel(getBatchGroup(exhibit))}
                </span>
              </>
            )}
          </div>

          <h3 className="text-[15px] font-normal tracking-wider text-[#e8e8ed] group-hover:text-white transition-colors duration-300 mb-1.5 sm:mb-2">
            {exhibit.title}
          </h3>

          <p className="text-[13px] text-[#8a8a9e] leading-relaxed line-clamp-2">
            {exhibit.description}
          </p>

          {exhibit.tags && exhibit.tags.length > 0 && (
            <div className="flex gap-1.5 sm:gap-2 mt-2.5 sm:mt-3 flex-wrap">
              {exhibit.tags.map((tag) => (
                <span
                  key={tag}
                  className="text-[9px] tracking-wider uppercase text-[#6a6a7e] border border-[#1a1a2e] rounded-full px-2 py-0.5"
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
