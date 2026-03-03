export default function EclectiBuildLogo({
  height = 24,
  className,
}: {
  height?: number;
  className?: string;
}) {
  return (
    <svg
      height={height}
      viewBox="0 0 360 186"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Left piece (inherits text color) */}
      <rect x="0" y="18" width="156" height="150" rx="10" fill="currentColor" />
      <circle cx="156" cy="93" r="22" fill="currentColor" />
      <circle cx="78" cy="18" r="18" fill="var(--void-bg)" />

      {/* Right piece (accent) */}
      <rect x="204" y="18" width="156" height="150" rx="10" fill="var(--eb-accent)" />
      <circle cx="204" cy="93" r="22" fill="var(--void-bg)" />
      <circle cx="282" cy="168" r="18" fill="var(--eb-accent)" />
    </svg>
  );
}
