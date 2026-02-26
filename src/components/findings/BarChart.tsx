interface BarDatum {
  label: string;
  value: number;
  detail?: string;
}

interface BarChartProps {
  data: BarDatum[];
  /** Maximum value for the bar scale. If omitted, uses the largest value in data. */
  max?: number;
  /** Unit suffix shown after the value (e.g. "%", " turns") */
  unit?: string;
}

export default function BarChart({ data, max, unit = '' }: BarChartProps) {
  const maxValue = max ?? Math.max(...data.map((d) => d.value));

  return (
    <div className="space-y-3">
      {data.map((d) => {
        const pct = maxValue > 0 ? (d.value / maxValue) * 100 : 0;
        return (
          <div key={d.label} className="group">
            <div className="flex items-baseline justify-between mb-1.5">
              <span className="text-[13px] text-[#e8e8ed] tracking-wide">
                {d.label}
              </span>
              <span className="font-mono text-[12px] text-[#7a7a8e] tabular-nums">
                {d.value}{unit}
              </span>
            </div>
            <div className="h-[3px] bg-[#1a1a2e] rounded-full overflow-hidden">
              <div
                className="h-full bg-[#4a4a5e] rounded-full transition-all"
                style={{ width: `${pct}%` }}
              />
            </div>
            {d.detail && (
              <p className="mt-1 text-[11px] text-[#4a4a5e] font-mono tracking-wide">
                {d.detail}
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}
