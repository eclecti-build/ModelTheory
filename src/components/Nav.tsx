'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

const NAV_LINKS = [
  { href: '/gallery', label: 'Gallery' },
  { href: '/log', label: 'Log' },
  { href: '/blog', label: 'Blog' },
  { href: '/findings', label: 'Findings' },
  { href: '/about', label: 'About' },
] as const;

export default function Nav() {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 50);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Lock body scroll when menu is open
  useEffect(() => {
    if (menuOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [menuOpen]);

  const toggleMenu = useCallback(() => setMenuOpen((v) => !v), []);
  const closeMenu = useCallback(() => setMenuOpen(false), []);

  return (
    <nav className="fixed top-0 left-0 right-0 z-50">
      {/* Top bar - blur/bg on full-width wrapper, content in max-width child */}
      <div
        className={`transition-all duration-500 ${
          scrolled || menuOpen
            ? 'bg-[#050510]/80 backdrop-blur-md border-b border-[#1a1a2e]'
            : ''
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <Link
            href="/"
            className="font-mono text-[13px] font-normal tracking-[0.3em] uppercase text-[#8a8a9e] hover:text-[#e8e8ed] transition-colors duration-300 py-3"
          >
            Model Theory
          </Link>

          {/* Desktop links */}
          <div className="hidden sm:flex items-center gap-8">
            {NAV_LINKS.map(({ href, label }) => (
              <Link
                key={href}
                href={href}
                className="text-[13px] font-normal tracking-[0.2em] uppercase text-[#8a8a9e] hover:text-[#e8e8ed] transition-colors duration-300 py-3"
              >
                {label}
              </Link>
            ))}
          </div>

          {/* Mobile hamburger button */}
          <button
            onClick={toggleMenu}
            className="sm:hidden flex flex-col justify-center items-center w-11 h-11 -mr-2"
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={menuOpen}
          >
            <span
              className={`block w-5 h-px bg-[#8a8a9e] transition-all duration-300 ${
                menuOpen ? 'rotate-45 translate-y-[3px]' : ''
              }`}
            />
            <span
              className={`block w-5 h-px bg-[#8a8a9e] mt-[5px] transition-all duration-300 ${
                menuOpen ? '-rotate-45 -translate-y-[2px]' : ''
              }`}
            />
          </button>
        </div>
      </div>

      {/* Mobile menu overlay - MUST be a sibling of the blurred div, not a
          descendant, because backdrop-filter creates a containing block that
          traps position:fixed children (making bottom:0 relative to the
          parent instead of the viewport). */}
      <div
        className={`sm:hidden fixed left-0 right-0 top-16 bottom-0 overflow-y-auto bg-[#050510]/95 backdrop-blur-md transition-opacity duration-300 ${
          menuOpen ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        <div className="flex flex-col items-center justify-center min-h-full gap-2 py-8">
          {NAV_LINKS.map(({ href, label }) => (
            <Link
              key={href}
              href={href}
              onClick={closeMenu}
              className={`text-lg tracking-[0.2em] uppercase transition-colors duration-300 py-4 px-8 ${
                pathname.startsWith(href)
                  ? 'text-[#e8e8ed]'
                  : 'text-[#8a8a9e] active:text-[#e8e8ed]'
              }`}
            >
              {label}
            </Link>
          ))}
        </div>
      </div>
    </nav>
  );
}
