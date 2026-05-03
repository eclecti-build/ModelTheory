// Adaptive performance detection for gallery rendering

export type PerformanceTier = 'high' | 'medium' | 'low';

/** Detect device capability and classify into a performance tier. */
export function getPerformanceTier(): PerformanceTier {
  if (typeof navigator === 'undefined') return 'medium';

  const cores = navigator.hardwareConcurrency ?? 4;
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 4;

  if (cores >= 8 && memory >= 8) return 'high';
  if (cores >= 4) return 'medium';
  return 'low';
}

/** Max concurrent iframe previews based on device tier. */
export function getIframeLimit(): number {
  switch (getPerformanceTier()) {
    case 'high': return 2;
    case 'medium': return 1;
    case 'low': return 1;
  }
}

/** Particle count for the Void canvas based on device tier. */
export function getParticleCount(isMobile: boolean): number {
  if (isMobile) return 40;
  switch (getPerformanceTier()) {
    case 'high': return 90;
    case 'medium': return 65;
    case 'low': return 40;
  }
}

/** Canvas backing-store scale. Capping DPR prevents huge fill-rate spikes. */
export function getCanvasPixelRatio(): number {
  if (typeof window === 'undefined') return 1;

  const dpr = window.devicePixelRatio || 1;
  switch (getPerformanceTier()) {
    case 'high': return Math.min(dpr, 1.5);
    case 'medium': return Math.min(dpr, 1.25);
    case 'low': return 1;
  }
}

/** Frame interval for non-essential ambient animation. */
export function getVoidFrameInterval(): number {
  switch (getPerformanceTier()) {
    case 'high': return 1000 / 24;
    case 'medium': return 1000 / 20;
    case 'low': return 1000 / 15;
  }
}

/** Low-tier and reduced-motion users should get static showcase previews. */
export function shouldUseLiveShowcasePreview(): boolean {
  if (typeof window === 'undefined') return false;

  const prefersReducedMotion = window.matchMedia(
    '(prefers-reduced-motion: reduce)',
  ).matches;

  return getPerformanceTier() !== 'low' && !prefersReducedMotion;
}
