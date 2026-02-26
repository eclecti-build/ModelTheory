interface Stat {
  readonly value: string;
  readonly label: string;
}

interface StatCardProps {
  stats: readonly Stat[];
}

export default function StatCard({ stats }: StatCardProps) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 sm:gap-8">
      {stats.map((s) => (
        <div key={s.label} className="text-center sm:text-left">
          <div className="font-mono text-2xl sm:text-3xl font-light text-[#e8e8ed] tracking-tight">
            {s.value}
          </div>
          <div className="text-[11px] text-[#4a4a5e] tracking-[0.15em] uppercase mt-1">
            {s.label}
          </div>
        </div>
      ))}
    </div>
  );
}
