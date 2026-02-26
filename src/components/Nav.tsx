'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';

export default function Nav() {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 50);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <nav
      className={`fixed top-0 left-0 right-0 z-50 transition-all duration-500 ${
        scrolled
          ? 'bg-[#050510]/80 backdrop-blur-md border-b border-[#1a1a2e]'
          : ''
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
        <Link
          href="/"
          className="font-mono text-[13px] font-normal tracking-[0.3em] uppercase text-[#7a7a8e] hover:text-[#e8e8ed] transition-colors duration-300 py-3"
        >
          Model Theory
        </Link>

        <div className="flex items-center gap-6 sm:gap-8">
          <Link
            href="/gallery"
            className="text-[13px] font-normal tracking-[0.2em] uppercase text-[#7a7a8e] hover:text-[#e8e8ed] transition-colors duration-300 py-3"
          >
            Gallery
          </Link>
          <Link
            href="/log"
            className="text-[13px] font-normal tracking-[0.2em] uppercase text-[#7a7a8e] hover:text-[#e8e8ed] transition-colors duration-300 py-3"
          >
            Log
          </Link>
          <Link
            href="/blog"
            className="text-[13px] font-normal tracking-[0.2em] uppercase text-[#7a7a8e] hover:text-[#e8e8ed] transition-colors duration-300 py-3"
          >
            Blog
          </Link>
          <Link
            href="/findings"
            className="text-[13px] font-normal tracking-[0.2em] uppercase text-[#7a7a8e] hover:text-[#e8e8ed] transition-colors duration-300 py-3"
          >
            Findings
          </Link>
          <Link
            href="/about"
            className="text-[13px] font-normal tracking-[0.2em] uppercase text-[#7a7a8e] hover:text-[#e8e8ed] transition-colors duration-300 py-3"
          >
            About
          </Link>
        </div>
      </div>
    </nav>
  );
}
