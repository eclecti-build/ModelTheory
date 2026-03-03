import EclectiBuildLogo from "./EclectiBuildLogo";

const sizes = {
  sm: { text: "text-base", icon: 16 },
  md: { text: "text-lg", icon: 18 },
  lg: { text: "text-xl", icon: 24 },
} as const;

export default function EclectiBuildWordmark({
  size = "md",
  className,
}: {
  size?: keyof typeof sizes;
  className?: string;
}) {
  const { text, icon } = sizes[size];

  return (
    <span
      className={`inline-flex items-center gap-1.5 font-bold tracking-tight ${text}${className ? ` ${className}` : ""}`}
    >
      <EclectiBuildLogo height={icon} />
      <span>eclecti-build<span className="ml-[0.05em]" style={{ color: 'var(--eb-accent)' }}>.</span></span>
    </span>
  );
}
