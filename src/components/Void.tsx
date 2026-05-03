'use client';

import { useEffect, useRef, useCallback } from 'react';
import {
  getCanvasPixelRatio,
  getParticleCount,
  getVoidFrameInterval,
} from '@/lib/performance';

// ─── Types ───────────────────────────────────────────────

interface Particle {
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  vx: number;
  vy: number;
  size: number;
  baseHue: number;
  alpha: number;
  pulsePhase: number;
  pulseSpeed: number;
}

// ─── Constants ───────────────────────────────────────────

const CONNECTION_DIST_DESKTOP = 130;
const CONNECTION_DIST_MOBILE = 100;
const FRAME_INTERVAL = 1000 / 20; // default cap; adjusted by device tier on mount
const FORMATION_INTERVAL = 9000;
const MOBILE_BREAKPOINT = 768;
const SPRING = 0.015;
const DAMPING = 0.96;
const DRIFT = 0.12;
const MOUSE_RADIUS = 200;
const MOUSE_RADIUS_SQ = MOUSE_RADIUS * MOUSE_RADIUS;
const MOUSE_FORCE = 0.25;
const TRAIL_FADE = 0.07;
const BG = '#05050a';
const HERO_ACTIVE_SCROLL_RATIO = 1.15;

const FORMATIONS = [
  'scatter',
  'ring',
  'grid',
  'spiral',
  'wave',
  'convergence',
] as const;
type Formation = (typeof FORMATIONS)[number];

// ─── Formation Generators ────────────────────────────────

function targets(
  f: Formation,
  n: number,
  w: number,
  h: number
): { x: number; y: number }[] {
  const cx = w / 2;
  const cy = h / 2;
  const pad = Math.min(100, w * 0.1);
  const pts: { x: number; y: number }[] = [];

  switch (f) {
    case 'scatter':
      for (let i = 0; i < n; i++)
        pts.push({
          x: pad + Math.random() * (w - pad * 2),
          y: pad + Math.random() * (h - pad * 2),
        });
      break;

    case 'ring': {
      const rings = 3;
      for (let i = 0; i < n; i++) {
        const ring = i % rings;
        const r = (ring + 1) * Math.min(w, h) * 0.12;
        const perRing = Math.floor(n / rings);
        const a = ring * 0.3 + (i / perRing) * Math.PI * 2;
        pts.push({
          x: cx + Math.cos(a) * r + (Math.random() - 0.5) * 8,
          y: cy + Math.sin(a) * r + (Math.random() - 0.5) * 8,
        });
      }
      break;
    }

    case 'grid': {
      const cols = Math.ceil(Math.sqrt(n * (w / h)));
      const rows = Math.ceil(n / cols);
      const cw = (w - pad * 2) / (cols - 1 || 1);
      const ch = (h - pad * 2) / (rows - 1 || 1);
      for (let i = 0; i < n; i++) {
        pts.push({
          x:
            pad +
            (i % cols) * cw +
            (Math.random() - 0.5) * cw * 0.15,
          y:
            pad +
            Math.floor(i / cols) * ch +
            (Math.random() - 0.5) * ch * 0.15,
        });
      }
      break;
    }

    case 'spiral': {
      const maxR = Math.min(w, h) * 0.38;
      for (let i = 0; i < n; i++) {
        const t = i / n;
        const a = t * Math.PI * 8;
        pts.push({
          x: cx + Math.cos(a) * t * maxR,
          y: cy + Math.sin(a) * t * maxR,
        });
      }
      break;
    }

    case 'wave':
      for (let i = 0; i < n; i++) {
        const t = i / n;
        pts.push({
          x: pad + t * (w - pad * 2),
          y:
            cy +
            Math.sin(t * Math.PI * 3) * h * 0.22 +
            Math.cos(t * Math.PI * 7) * h * 0.06,
        });
      }
      break;

    case 'convergence':
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const r = 20 + Math.random() * 30;
        pts.push({
          x: cx + Math.cos(a) * r,
          y: cy + Math.sin(a) * r,
        });
      }
      break;
  }

  return pts;
}

// ─── Component ───────────────────────────────────────────

export default function Void() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const mouse = useRef({ x: -9999, y: -9999 });
  const particles = useRef<Particle[]>([]);
  const formIdx = useRef(0);
  const lastTransition = useRef(0);
  const dims = useRef({ w: 0, h: 0 });
  const frame = useRef(0);
  const initialized = useRef(false);
  const particleCount = useRef(140);
  const connectionDist = useRef(CONNECTION_DIST_DESKTOP);
  const isVisible = useRef(true);
  const rafRef = useRef<number>(0);
  const frameInterval = useRef(FRAME_INTERVAL);

  const init = useCallback((w: number, h: number) => {
    const isMobile = w < MOBILE_BREAKPOINT;
    particleCount.current = getParticleCount(isMobile);
    connectionDist.current = isMobile ? CONNECTION_DIST_MOBILE : CONNECTION_DIST_DESKTOP;
    const ps: Particle[] = [];
    for (let i = 0; i < particleCount.current; i++) {
      const x = Math.random() * w;
      const y = Math.random() * h;
      ps.push({
        x,
        y,
        targetX: x,
        targetY: y,
        vx: (Math.random() - 0.5) * 0.3,
        vy: (Math.random() - 0.5) * 0.3,
        size: 1 + Math.random() * 1.8,
        baseHue: 200 + Math.random() * 70, // blue → violet
        alpha: 0.3 + Math.random() * 0.5,
        pulsePhase: Math.random() * Math.PI * 2,
        pulseSpeed: 0.008 + Math.random() * 0.02,
      });
    }
    particles.current = ps;
  }, []);

  const nextFormation = useCallback((w: number, h: number) => {
    const f = FORMATIONS[formIdx.current % FORMATIONS.length];
    const t = targets(f, particleCount.current, w, h);
    const ps = particles.current;
    for (let i = 0; i < ps.length && i < t.length; i++) {
      ps[i].targetX = t[i].x;
      ps[i].targetY = t[i].y;
    }
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    frameInterval.current = getVoidFrameInterval();

    // ── Visibility — pause when scrolled out of the hero or tab hidden ──
    let isIntersecting = true;
    let restartAnimation: (() => void) | null = null;
    const updateVisibility = () => {
      const viewportHeight = dims.current.h || window.innerHeight;
      const heroIsActive = window.scrollY < viewportHeight * HERO_ACTIVE_SCROLL_RATIO;
      isVisible.current = isIntersecting && heroIsActive && !document.hidden;
      if (isVisible.current) restartAnimation?.();
    };

    const visObserver = new IntersectionObserver(
      ([entry]) => {
        isIntersecting = entry.isIntersecting;
        updateVisibility();
      },
      { threshold: 0 }
    );
    visObserver.observe(canvas);

    // ── Resize ──
    const resize = () => {
      const dpr = getCanvasPixelRatio();
      const w = window.innerWidth;
      const h = window.innerHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      canvas.style.width = w + 'px';
      canvas.style.height = h + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      dims.current = { w, h };

      if (!initialized.current) {
        init(w, h);
        nextFormation(w, h);
        initialized.current = true;
      }

      updateVisibility();
    };
    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('scroll', updateVisibility, { passive: true });

    // ── Input ──
    const onMove = (e: MouseEvent) => {
      mouse.current = { x: e.clientX, y: e.clientY };
    };
    const onLeave = () => {
      mouse.current = { x: -9999, y: -9999 };
    };
    const onTouch = (e: TouchEvent) => {
      if (e.touches[0]) {
        mouse.current = {
          x: e.touches[0].clientX,
          y: e.touches[0].clientY,
        };
      }
    };
    const onTouchEnd = () => {
      mouse.current = { x: -9999, y: -9999 };
    };
    window.addEventListener('mousemove', onMove, { passive: true });
    window.addEventListener('mouseleave', onLeave, { passive: true });
    window.addEventListener('touchmove', onTouch, { passive: true });
    window.addEventListener('touchend', onTouchEnd, { passive: true });
    window.addEventListener('touchcancel', onTouchEnd, { passive: true });

    // ── Reduced motion ──
    const prefersReduced = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;

    // ── Spatial hash for connection lookups ──
    // Grid cell size = connection distance. Each cell stores particle indices.
    // Only checks neighboring cells instead of all-pairs O(n^2).
    const grid = new Map<number, number[]>();

    function gridKey(col: number, row: number): number {
      return row * 10000 + col;
    }

    function buildSpatialGrid(ps: Particle[], cellSize: number) {
      grid.clear();
      // Guard against NaN / zero / negative cellSize — Math.floor(x / 0) = ±Infinity,
      // which would poison gridKey() and bucket lookups.
      if (!Number.isFinite(cellSize) || cellSize <= 0) return;
      for (let i = 0; i < ps.length; i++) {
        const col = Math.floor(ps[i].x / cellSize);
        const row = Math.floor(ps[i].y / cellSize);
        const key = gridKey(col, row);
        const bucket = grid.get(key);
        if (bucket) bucket.push(i);
        else grid.set(key, [i]);
      }
    }

    // ── Render Loop (30fps capped) ──
    // RAF handle lives on a component-scoped ref so cleanup, the visibilitychange
    // handler, and draw() all observe the same value without closure-var pitfalls.
    let prev = 0;
    let accumulator = 0;

    const draw = (ts: number) => {
      // Defensive null-guard: if the canvas or context is gone (unmount race),
      // bail without rescheduling. Cleanup should already have cancelled the RAF.
      if (!canvasRef.current || !ctx) {
        rafRef.current = 0;
        return;
      }

      // If the tab is hidden, do not reschedule. The visibilitychange handler
      // will kick a fresh RAF when visibility returns.
      if (document.hidden) {
        prev = 0;
        accumulator = 0;
        rafRef.current = 0;
        return;
      }

      if (!isVisible.current) {
        prev = 0;
        accumulator = 0;
        rafRef.current = 0;
        return;
      }

      rafRef.current = requestAnimationFrame(draw);

      const interval = frameInterval.current;
      const elapsed = prev ? Math.min(ts - prev, 100) : interval;
      prev = ts;
      accumulator += elapsed;

      // Skip frame if not enough time has passed for the device-tier cap.
      if (accumulator < interval) return;
      accumulator -= interval;
      // Clamp to avoid spiral of death if tab was briefly unfocused
      if (accumulator > interval) accumulator = 0;

      const dt = interval;
      frame.current++;

      const { w, h } = dims.current;
      const ps = particles.current;
      const m = mouse.current;
      const connDist = connectionDist.current;
      const connDistSq = connDist * connDist;

      // Trail fade
      ctx.fillStyle = `rgba(5, 5, 10, ${TRAIL_FADE})`;
      ctx.fillRect(0, 0, w, h);

      // Formation cycling
      if (ts - lastTransition.current > FORMATION_INTERVAL) {
        formIdx.current++;
        nextFormation(w, h);
        lastTransition.current = ts;
      }

      // Global hue drift
      const hueShift = prefersReduced ? 0 : Math.sin(ts * 0.00008) * 30;

      // ── Update & draw particles ──
      for (let i = 0; i < ps.length; i++) {
        const p = ps[i];

        // Spring toward target
        p.vx += (p.targetX - p.x) * SPRING;
        p.vy += (p.targetY - p.y) * SPRING;

        // Drift
        if (!prefersReduced) {
          p.vx += (Math.random() - 0.5) * DRIFT * (dt / 16);
          p.vy += (Math.random() - 0.5) * DRIFT * (dt / 16);
        }

        // Mouse gravity
        const mx = m.x - p.x;
        const my = m.y - p.y;
        const md2 = mx * mx + my * my;
        if (md2 < MOUSE_RADIUS_SQ && md2 > 1) {
          const md = Math.sqrt(md2);
          const f = (1 - md / MOUSE_RADIUS) * MOUSE_FORCE * (dt / 16);
          p.vx += (mx / md) * f * 50;
          p.vy += (my / md) * f * 50;
        }

        p.vx *= DAMPING;
        p.vy *= DAMPING;
        p.x += p.vx * (dt / 16);
        p.y += p.vy * (dt / 16);

        // Pulse
        p.pulsePhase += p.pulseSpeed * (dt / 16);
        const pulse = 0.5 + 0.5 * Math.sin(p.pulsePhase);

        const hue = ((p.baseHue + hueShift) % 360 + 360) % 360;
        const sz = p.size * (0.8 + pulse * 0.4);
        const al = p.alpha * (0.5 + pulse * 0.5);

        // Glow
        ctx.beginPath();
        ctx.arc(p.x, p.y, sz * 4, 0, Math.PI * 2);
        ctx.fillStyle = `hsla(${hue}, 55%, 65%, ${al * 0.06})`;
        ctx.fill();

        // Core
        ctx.beginPath();
        ctx.arc(p.x, p.y, sz, 0, Math.PI * 2);
        ctx.fillStyle = `hsla(${hue}, 60%, 75%, ${al})`;
        ctx.fill();
      }

      // ── Connections (spatial hash) ──
      buildSpatialGrid(ps, connDist);
      ctx.lineWidth = 0.4;

      for (let i = 0; i < ps.length; i++) {
        const pi = ps[i];
        const col = Math.floor(pi.x / connDist);
        const row = Math.floor(pi.y / connDist);

        // Check this cell and 4 neighbors (right, below, below-left, below-right)
        // to avoid double-checking pairs
        for (let dc = 0; dc <= 1; dc++) {
          for (let dr = (dc === 0 ? 0 : -1); dr <= 1; dr++) {
            const neighborKey = gridKey(col + dc, row + dr);
            const bucket = grid.get(neighborKey);
            if (!bucket) continue;

            for (let bi = 0; bi < bucket.length; bi++) {
              const j = bucket[bi];
              if (j <= i) continue; // only check each pair once

              const dx = pi.x - ps[j].x;
              const dy = pi.y - ps[j].y;
              const d2 = dx * dx + dy * dy;
              if (d2 < connDistSq) {
                const d = Math.sqrt(d2);
                const al = (1 - d / connDist) * 0.12;
                const hue =
                  ((pi.baseHue + ps[j].baseHue) / 2 + hueShift + 360) % 360;
                ctx.beginPath();
                ctx.moveTo(pi.x, pi.y);
                ctx.lineTo(ps[j].x, ps[j].y);
                ctx.strokeStyle = `hsla(${hue}, 45%, 60%, ${al})`;
                ctx.stroke();
              }
            }
          }
        }
      }

      // ── Warm pulse — periodic amber flash ──
      if (frame.current % 300 < 20) {
        // Guard: avoid NaN index from (ts / 180) % 0 if particles were never initialized.
        if (ps.length === 0) return;
        const idx = Math.floor((ts / 180) % ps.length);
        const p = ps[idx];
        if (p) {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * 6, 0, Math.PI * 2);
          ctx.fillStyle = 'hsla(35, 80%, 65%, 0.12)';
          ctx.fill();
        }
      }
    };

    restartAnimation = () => {
      if (rafRef.current) return;
      prev = performance.now();
      accumulator = 0;
      rafRef.current = requestAnimationFrame(draw);
    };

    // ── Visibility change — pause RAF scheduling while tab is hidden ──
    // Declared here (after `draw`) to avoid block-scoped TDZ references.
    const onVisChange = () => {
      updateVisibility();
      if (document.hidden) {
        // Stop scheduling frames entirely while the tab is hidden.
        if (rafRef.current) {
          cancelAnimationFrame(rafRef.current);
          rafRef.current = 0;
        }
      } else if (isVisible.current && !rafRef.current) {
        // Resume: reset timing so dt does not spike after a long hidden period.
        prev = performance.now();
        accumulator = 0;
        rafRef.current = requestAnimationFrame(draw);
      }
    };
    document.addEventListener('visibilitychange', onVisChange);

    rafRef.current = requestAnimationFrame(draw);

    return () => {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = 0;
      }
      visObserver.disconnect();
      document.removeEventListener('visibilitychange', onVisChange);
      window.removeEventListener('resize', resize);
      window.removeEventListener('scroll', updateVisibility);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseleave', onLeave);
      window.removeEventListener('touchmove', onTouch);
      window.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('touchcancel', onTouchEnd);
    };
  }, [init, nextFormation]);

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 w-full h-full pointer-events-none"
      style={{ background: BG, zIndex: 0 }}
      aria-hidden="true"
    />
  );
}
