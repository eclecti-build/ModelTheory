import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="min-h-screen bg-[#050510] flex flex-col items-center justify-center px-4 sm:px-6 text-center">
      <p className="font-mono text-5xl sm:text-6xl font-extralight text-[#6a6a7e] mb-8">
        404
      </p>
      <p className="text-sm text-[#8a8a9e] tracking-wider mb-8">
        This exhibit does not exist.
      </p>
      <Link
        href="/"
        className="text-xs sm:text-[10px] tracking-[0.3em] uppercase text-[#6a6a7e] hover:text-[#8a8a9e] transition-colors duration-300 border border-[#1a1a2e] rounded-full px-6 py-3 min-h-[44px] flex items-center"
      >
        Return to gallery
      </Link>
    </main>
  );
}
