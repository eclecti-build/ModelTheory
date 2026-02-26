interface ProportionSegment {
  label: string;
  value: number;
  color: string;
}

interface ProportionBarProps {
  segments: ProportionSegment[];
}

export default function ProportionBar({ segments }: ProportionBarProps) {
  return (
    <div>
      {/* Bar */}
      <div className="h-[6px] rounded-full overflow-hidden flex">
        {segments.map((s) => (
          <div
            key={s.label}
            style={{ width: `${s.value}%`, backgroundColor: s.color }}
            className="first:rounded-l-full last:rounded-r-full"
          />
        ))}
      </div>

      {/* Legend */}
      <div className="flex flex-wrap gap-x-6 gap-y-1 mt-3">
        {segments.map((s) => (
          <div key={s.label} className="flex items-center gap-2">
            <div
              className="w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: s.color }}
            />
            <span className="text-[12px] text-[#7a7a8e] tracking-wide">
              {s.label}
            </span>
            <span className="font-mono text-[11px] text-[#4a4a5e]">
              {s.value}%
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
