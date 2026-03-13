import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'fs';
import { resolve } from 'path';

const ROOT = resolve(__dirname, '../..');

function readSrc(relPath: string): string {
  return readFileSync(resolve(ROOT, relPath), 'utf-8');
}

describe('eclecti-build branding', () => {
  describe('component structure', () => {
    it('EclectiBuildLogo component exists', () => {
      expect(existsSync(resolve(ROOT, 'src/components/eclecti-build/EclectiBuildLogo.tsx'))).toBe(true);
    });

    it('EclectiBuildWordmark component exists', () => {
      expect(existsSync(resolve(ROOT, 'src/components/eclecti-build/EclectiBuildWordmark.tsx'))).toBe(true);
    });

    it('barrel export exists', () => {
      const barrel = readSrc('src/components/eclecti-build/index.ts');
      expect(barrel).toContain('EclectiBuildLogo');
      expect(barrel).toContain('EclectiBuildWordmark');
    });

    it('old EclectiBuildMark component is removed', () => {
      expect(existsSync(resolve(ROOT, 'src/components/EclectiBuildMark.tsx'))).toBe(false);
    });
  });

  describe('EclectiBuildLogo', () => {
    const logo = readSrc('src/components/eclecti-build/EclectiBuildLogo.tsx');

    it('uses currentColor for theme-adaptive left piece', () => {
      expect(logo).toContain('fill="currentColor"');
    });

    it('uses --eb-accent CSS variable for right piece', () => {
      expect(logo).toContain('var(--eb-accent)');
    });

    it('uses --void-bg for background cutouts', () => {
      expect(logo).toContain('var(--void-bg)');
    });

    it('has aria-hidden for accessibility', () => {
      expect(logo).toContain('aria-hidden="true"');
    });
  });

  describe('EclectiBuildWordmark', () => {
    const wordmark = readSrc('src/components/eclecti-build/EclectiBuildWordmark.tsx');

    it('renders the eclecti-build text', () => {
      expect(wordmark).toContain('eclecti-build');
    });

    it('renders the accent-colored period', () => {
      expect(wordmark).toContain('var(--eb-accent)');
    });

    it('supports sm, md, lg size variants', () => {
      expect(wordmark).toContain('sm:');
      expect(wordmark).toMatch(/sm.*text-base/s);
      expect(wordmark).toMatch(/md.*text-lg/s);
      expect(wordmark).toMatch(/lg.*text-xl/s);
    });

    it('imports EclectiBuildLogo', () => {
      expect(wordmark).toContain('EclectiBuildLogo');
    });
  });

  describe('CSS variable', () => {
    const css = readSrc('src/app/globals.css');

    it('defines --eb-accent in :root', () => {
      expect(css).toMatch(/--eb-accent\s*:/);
    });
  });

  describe('Footer component', () => {
    const footer = readSrc('src/components/Footer.tsx');

    it('exists and imports EclectiBuildWordmark', () => {
      expect(footer).toContain('EclectiBuildWordmark');
    });

    it('links to eclecti-build.com', () => {
      expect(footer).toContain('https://eclecti-build.com');
    });

    it('does not include "Built by" prefix', () => {
      expect(footer).not.toContain('Built by');
    });

    it('opens link in new tab safely', () => {
      expect(footer).toContain('target="_blank"');
      expect(footer).toContain('rel="noopener noreferrer"');
    });

    it('includes site identifier', () => {
      expect(footer).toContain('modeltheory.co');
    });
  });

  describe('layout integration', () => {
    const layout = readSrc('src/app/layout.tsx');

    it('imports Footer component', () => {
      expect(layout).toContain("import Footer from");
    });

    it('renders Footer in the body', () => {
      expect(layout).toContain('<Footer');
    });
  });

  describe('no duplicate inline branding', () => {
    it('landing page does not import old EclectiBuildMark', () => {
      const page = readSrc('src/app/page.tsx');
      expect(page).not.toContain('EclectiBuildMark');
    });

    it('about page does not import old EclectiBuildMark', () => {
      const about = readSrc('src/app/about/page.tsx');
      expect(about).not.toContain('EclectiBuildMark');
    });
  });
});
