'use client';

import { useState, useCallback, useRef, useEffect, useMemo } from 'react';
import ExhibitCard from './ExhibitCard';
import type { Exhibit } from '@/lib/exhibits';

const HOVER_DELAY_MS = 300;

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
      className={`text-[11px] tracking-[0.1em] uppercase font-mono px-3 py-1.5 rounded-sm border transition-colors duration-200 ${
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
  const [activeSlug, setActiveSlug] = useState<string | null>(null);
  const [modelFilter, setModelFilter] = useState<string>('all');
  const [toolFilter, setToolFilter] = useState<ToolFilter>('all');
  const [metricsOnly, setMetricsOnly] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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

  const handleHover = useCallback((slug: string) => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      setActiveSlug(slug);
    }, HOVER_DELAY_MS);
  }, []);

  const handleLeave = useCallback((slug: string) => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setActiveSlug((current) => (current === slug ? null : current));
  }, []);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const hasActiveFilters = modelFilter !== 'all' || toolFilter !== 'all' || metricsOnly;

  return (
    <div>
      {/* Filter bar */}
      <div className="mb-8 sm:mb-10 space-y-4">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
          {/* Model filter */}
          <div className="flex items-center gap-2">
            <span className="text-[10px] tracking-[0.2em] uppercase text-[#4a4a5e] font-mono mr-1">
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

          {/* Tool filter */}
          <div className="flex items-center gap-2">
            <span className="text-[10px] tracking-[0.2em] uppercase text-[#4a4a5e] font-mono mr-1">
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
          </div>

          {/* Metrics toggle */}
          <div className="flex items-center gap-2">
            <FilterPill
              label="Has Metrics"
              active={metricsOnly}
              onClick={() => setMetricsOnly((v) => !v)}
            />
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
              isLive={activeSlug === exhibit.slug}
              onHover={() => handleHover(exhibit.slug)}
              onLeave={() => handleLeave(exhibit.slug)}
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
