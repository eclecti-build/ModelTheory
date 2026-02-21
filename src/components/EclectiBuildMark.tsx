export default function EclectiBuildMark({
  height = 16,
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
      {/* Left piece */}
      <rect x="0" y="18" width="156" height="150" rx="10" fill="#7a7a8e" />
      <circle cx="156" cy="93" r="22" fill="#7a7a8e" />
      <circle cx="78" cy="18" r="18" fill="#050510" />

      {/* Right piece */}
      <rect x="204" y="18" width="156" height="150" rx="10" fill="#4a4a5e" />
      <circle cx="204" cy="93" r="22" fill="#050510" />
      <circle cx="282" cy="168" r="18" fill="#4a4a5e" />
    </svg>
  );
}
