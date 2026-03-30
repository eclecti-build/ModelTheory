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
    case 'high': return 3;
    case 'medium': return 2;
    case 'low': return 1;
  }
}

/** Particle count for the Void canvas based on device tier. */
export function getParticleCount(isMobile: boolean): number {
  if (isMobile) return 60;
  switch (getPerformanceTier()) {
    case 'high': return 140;
    case 'medium': return 100;
    case 'low': return 60;
  }
}
