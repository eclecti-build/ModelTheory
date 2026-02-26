interface ComparisonRow {
  dimension: string;
  preBatch: string;
  batch: string;
}

interface ComparisonTableProps {
  rows: ComparisonRow[];
}

export default function ComparisonTable({ rows }: ComparisonTableProps) {
  return (
    <div className="overflow-x-auto -mx-4 px-4">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-[#1a1a2e]">
            <th className="text-left py-3 pr-4 text-[11px] tracking-[0.15em] uppercase text-[#4a4a5e] font-normal">
              Dimension
            </th>
            <th className="text-left py-3 pr-4 text-[11px] tracking-[0.15em] uppercase text-[#4a4a5e] font-normal">
              Pre-Batch (4)
            </th>
            <th className="text-left py-3 text-[11px] tracking-[0.15em] uppercase text-[#4a4a5e] font-normal">
              Batch (403)
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.dimension} className="border-b border-[#1a1a2e]/50">
              <td className="py-3 pr-4 text-[#7a7a8e] tracking-wide">
                {row.dimension}
              </td>
              <td className="py-3 pr-4 text-[#e8e8ed]">
                {row.preBatch}
              </td>
              <td className="py-3 text-[#7a7a8e]">
                {row.batch}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
