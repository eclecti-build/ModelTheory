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
      <rect x="0" y="18" width="156" height="150" rx="10" fill="#8a8a9e" />
      <circle cx="156" cy="93" r="22" fill="#8a8a9e" />
      <circle cx="78" cy="18" r="18" fill="#050510" />

      {/* Right piece */}
      <rect x="204" y="18" width="156" height="150" rx="10" fill="#6a6a7e" />
      <circle cx="204" cy="93" r="22" fill="#050510" />
      <circle cx="282" cy="168" r="18" fill="#6a6a7e" />
    </svg>
  );
}
