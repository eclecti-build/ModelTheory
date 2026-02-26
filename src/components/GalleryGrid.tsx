'use client';

import { useState, useMemo } from 'react';
import ExhibitCard from './ExhibitCard';
import type { Exhibit } from '@/lib/exhibits';

type ToolFilter = 'all' | Exhibit['tool'];

function FilterPill({
  label,
  active,
  onClick,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={`text-[11px] tracking-[0.1em] uppercase font-mono px-3 py-2 min-h-[44px] sm:min-h-0 sm:py-1.5 rounded-sm border transition-colors duration-200 flex items-center ${
        active
          ? 'border-[#7a7a8e] text-[#e8e8ed] bg-[#0a0a15]'
          : 'border-[#1a1a2e] text-[#4a4a5e] hover:text-[#7a7a8e] hover:border-[#2a2a3e]'
      }`}
    >
      {label}
    </button>
  );
}

const toolLabels: Record<string, string> = {
  'claude-code': 'Claude Code',
  cursor: 'Cursor',
  chatgpt: 'ChatGPT',
  api: 'API',
  other: 'Other',
};

export default function GalleryGrid({ exhibits }: { exhibits: Exhibit[] }) {
  const [modelFilter, setModelFilter] = useState<string>('all');
  const [toolFilter, setToolFilter] = useState<ToolFilter>('all');
  const [metricsOnly, setMetricsOnly] = useState(false);

  // Derive unique model families and tools from data
  const modelOptions = useMemo(() => {
    const models = [...new Set(exhibits.map((e) => e.model))];
    // Normalize: group GPT variants under "GPT"
    const normalized = [...new Set(models.map((m) => (m.startsWith('GPT') ? 'GPT' : m)))];
    return normalized.sort();
  }, [exhibits]);

  const toolOptions = useMemo(() => {
    return [...new Set(exhibits.map((e) => e.tool))].sort();
  }, [exhibits]);

  const filtered = useMemo(() => {
    return exhibits.filter((e) => {
      if (modelFilter !== 'all') {
        const normalizedModel = e.model.startsWith('GPT') ? 'GPT' : e.model;
        if (normalizedModel !== modelFilter) return false;
      }
      if (toolFilter !== 'all' && e.tool !== toolFilter) return false;
      if (metricsOnly && !e.creation) return false;
      return true;
    });
  }, [exhibits, modelFilter, toolFilter, metricsOnly]);

  const hasActiveFilters = modelFilter !== 'all' || toolFilter !== 'all' || metricsOnly;

  return (
    <div>
      {/* Filter bar */}
      <div className="mb-8 sm:mb-10 space-y-4">
        <div className="space-y-3 sm:space-y-4">
          {/* Model filter — horizontally scrollable on mobile */}
          <div className="overflow-x-auto -mx-4 px-4 sm:mx-0 sm:px-0 scrollbar-none">
            <div className="flex items-center gap-2 min-w-max sm:min-w-0 sm:flex-wrap">
              <span className="text-[10px] tracking-[0.2em] uppercase text-[#4a4a5e] font-mono mr-1 shrink-0">
                Model
              </span>
              <FilterPill
                label="All"
                active={modelFilter === 'all'}
                onClick={() => setModelFilter('all')}
              />
              {modelOptions.map((model) => (
                <FilterPill
                  key={model}
                  label={model}
                  active={modelFilter === model}
                  onClick={() => setModelFilter(model)}
                />
              ))}
            </div>
          </div>

          {/* Tool filter — horizontally scrollable on mobile */}
          <div className="overflow-x-auto -mx-4 px-4 sm:mx-0 sm:px-0 scrollbar-none">
            <div className="flex items-center gap-2 min-w-max sm:min-w-0 sm:flex-wrap">
              <span className="text-[10px] tracking-[0.2em] uppercase text-[#4a4a5e] font-mono mr-1 shrink-0">
                Tool
              </span>
              <FilterPill
                label="All"
                active={toolFilter === 'all'}
                onClick={() => setToolFilter('all')}
              />
              {toolOptions.map((tool) => (
                <FilterPill
                  key={tool}
                  label={toolLabels[tool] ?? tool}
                  active={toolFilter === tool}
                  onClick={() => setToolFilter(tool as ToolFilter)}
                />
              ))}

              {/* Metrics toggle — inline with tool row */}
              <span className="w-px h-4 bg-[#1a1a2e] mx-1 shrink-0" />
              <FilterPill
                label="Has Metrics"
                active={metricsOnly}
                onClick={() => setMetricsOnly((v) => !v)}
              />
            </div>
          </div>
        </div>

        {/* Result count */}
        {hasActiveFilters && (
          <p className="text-[11px] font-mono text-[#4a4a5e] tracking-wider">
            {filtered.length} of {exhibits.length} exhibit{exhibits.length !== 1 ? 's' : ''}
          </p>
        )}
      </div>

      {/* Grid */}
      {filtered.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
          {filtered.map((exhibit) => (
            <ExhibitCard
              key={exhibit.slug}
              exhibit={exhibit}
            />
          ))}
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <p className="text-[#4a4a5e] text-sm tracking-wider">
            No exhibits match the current filters.
          </p>
        </div>
      )}
    </div>
  );
}
