import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';

const ROOT = resolve(__dirname, '../..');

function readSrc(relPath: string): string {
  return readFileSync(resolve(ROOT, relPath), 'utf-8');
}

describe('mobile rendering invariants', () => {
  describe('globals.css zoom', () => {
    const css = readSrc('src/app/globals.css');

    it('must not apply zoom unconditionally on html', () => {
      // Split CSS into top-level blocks vs blocks inside @media queries.
      // A bare `html { ... zoom: ... }` outside a media query breaks mobile
      // by scaling the layout beyond the physical viewport.

      // Strategy: find all `html {` blocks NOT preceded by @media on the same
      // logical scope and check none of them set zoom.
      const lines = css.split('\n');
      let inMedia = 0;
      let inHtmlBlock = false;
      let braceDepth = 0;
      let unconditionalZoom = false;

      for (const line of lines) {
        const trimmed = line.trim();

        if (trimmed.startsWith('@media')) {
          inMedia++;
        }

        for (const ch of trimmed) {
          if (ch === '{') {
            braceDepth++;
            if (inMedia === 0 && /^html\s*\{/.test(trimmed)) {
              inHtmlBlock = true;
            }
          }
          if (ch === '}') {
            braceDepth--;
            if (braceDepth === 0) {
              inHtmlBlock = false;
              if (inMedia > 0) inMedia--;
            }
          }
        }

        if (inHtmlBlock && inMedia === 0 && /zoom\s*:/.test(trimmed)) {
          unconditionalZoom = true;
        }
      }

      expect(unconditionalZoom).toBe(false);
    });

    it('zoom should be inside a min-width media query for desktop only', () => {
      // Verify that if zoom exists anywhere, it's gated behind a min-width query
      const hasZoom = /zoom\s*:/.test(css);
      if (hasZoom) {
        // Must be inside @media (min-width: ...)
        const mediaZoomPattern = /@media\s*\(\s*min-width\s*:[^)]+\)\s*\{[^}]*html\s*\{[^}]*zoom\s*:/s;
        expect(css).toMatch(mediaZoomPattern);
      }
    });
  });

  describe('Nav mobile overlay positioning', () => {
    const navSource = readSrc('src/components/Nav.tsx');

    it('mobile overlay must use fixed positioning with explicit bounds', () => {
      // The mobile menu overlay must have fixed positioning with all four
      // edges pinned so it stays within the viewport on all devices
      expect(navSource).toContain('fixed');
      expect(navSource).toContain('left-0');
      expect(navSource).toContain('right-0');
      expect(navSource).toContain('top-16');
      expect(navSource).toContain('bottom-0');
    });

    it('mobile overlay must not use inset-0 (breaks with nav offset)', () => {
      // inset-0 sets top:0 which puts the overlay behind the nav bar.
      // The overlay should start below the nav (top-16).
      const overlaySection = navSource.slice(
        navSource.indexOf('Mobile menu overlay'),
      );
      expect(overlaySection).not.toMatch(/\binset-0\b/);
    });

    it('mobile overlay must have overflow-y-auto for scroll safety', () => {
      expect(navSource).toContain('overflow-y-auto');
    });

    it('mobile overlay content must not use negative margin hacks', () => {
      // A previous bug used -mt-16 to offset the overlay content, which
      // pushed it below the viewport on small screens
      const overlaySection = navSource.slice(
        navSource.indexOf('Mobile menu overlay'),
      );
      expect(overlaySection).not.toMatch(/-mt-\d+/);
    });
  });

  describe('floating paginator positioning', () => {
    const gridSource = readSrc('src/components/GalleryGrid.tsx');

    it('paginator must be fixed at bottom center', () => {
      // The floating paginator needs fixed + bottom + horizontal centering
      // to stay visible and accessible on all viewports
      expect(gridSource).toContain('fixed');
      expect(gridSource).toMatch(/bottom-\d+/);
      expect(gridSource).toContain('left-1/2');
      expect(gridSource).toContain('-translate-x-1/2');
    });
  });
});
