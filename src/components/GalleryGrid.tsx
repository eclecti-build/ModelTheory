'use client';

import { useState, useMemo, useRef, useCallback } from 'react';
import ExhibitCard from './ExhibitCard';
import SourceProfilePanel from './SourceProfilePanel';
import { type Exhibit, type BatchGroup, getBatchGroup, getBatchLabel } from '@/lib/exhibits';

const PAGE_SIZE = 24;

type ToolFilter = 'all' | Exhibit['tool'];

/** Wraps a horizontally-scrollable row with a right-edge fade on mobile. */
function ScrollFadeRow({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative">
      {children}
      {/* Right fade gradient — mobile only */}
      <div
        className="pointer-events-none absolute right-0 top-0 bottom-0 w-8 sm:hidden"
        style={{ background: 'linear-gradient(to right, transparent, #050510)' }}
      />
    </div>
  );
}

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
          ? 'border-[#8a8a9e] text-[#e8e8ed] bg-[#0a0a15]'
          : 'border-[#1a1a2e] text-[#6a6a7e] hover:text-[#8a8a9e] hover:border-[#2a2a3e]'
      }`}
    >
      {label}
    </button>
  );
}

function PaginatorButton({
  onClick,
  disabled,
  children,
}: {
  onClick: () => void;
  disabled: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`text-[11px] tracking-[0.15em] uppercase font-mono px-3 py-2 min-h-[44px] sm:min-h-0 sm:py-1.5 transition-colors duration-200 ${
        disabled
          ? 'text-[#2a2a3e] cursor-default'
          : 'text-[#8a8a9e] hover:text-[#e8e8ed]'
      }`}
    >
      {children}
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
  const [sourceFilter, setSourceFilter] = useState<'all' | BatchGroup>('all');
  const [guardrailsOnly, setGuardrailsOnly] = useState(false);
  const [metricsOnly, setMetricsOnly] = useState(false);
  const [page, setPage] = useState(1);
  const gridRef = useRef<HTMLDivElement>(null);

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

  const sourceCounts = useMemo(() => {
    const counts: Record<BatchGroup, number> = { original: 0, 'batch-001': 0, 'batch-002': 0, 'batch-003': 0, mixed: 0 };
    for (const e of exhibits) counts[getBatchGroup(e)]++;
    return counts;
  }, [exhibits]);

  const sourceOptions: BatchGroup[] = useMemo(() => {
    return (['original', 'batch-001', 'batch-002', 'batch-003', 'mixed'] as const).filter((g) => sourceCounts[g] > 0);
  }, [sourceCounts]);

  const filtered = useMemo(() => {
    return exhibits.filter((e) => {
      if (modelFilter !== 'all') {
        const normalizedModel = e.model.startsWith('GPT') ? 'GPT' : e.model;
        if (normalizedModel !== modelFilter) return false;
      }
      if (toolFilter !== 'all' && e.tool !== toolFilter) return false;
      if (sourceFilter !== 'all' && getBatchGroup(e) !== sourceFilter) return false;
      if (guardrailsOnly && !e.guardrails) return false;
      if (metricsOnly && !e.creation) return false;
      return true;
    });
  }, [exhibits, modelFilter, toolFilter, sourceFilter, guardrailsOnly, metricsOnly]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paged = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, page]);

  const setModelFilterAndReset = useCallback((v: string) => {
    setModelFilter(v);
    setPage(1);
  }, []);

  const setToolFilterAndReset = useCallback((v: ToolFilter) => {
    setToolFilter(v);
    setPage(1);
  }, []);

  const setSourceFilterAndReset = useCallback((v: 'all' | BatchGroup) => {
    setSourceFilter(v);
    setPage(1);
  }, []);

  const toggleGuardrailsAndReset = useCallback(() => {
    setGuardrailsOnly((prev) => !prev);
    setPage(1);
  }, []);

  const toggleMetricsAndReset = useCallback(() => {
    setMetricsOnly((prev) => !prev);
    setPage(1);
  }, []);

  const goToPage = useCallback((p: number) => {
    setPage(p);
    // Scroll to top of grid
    gridRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);

  const hasActiveFilters = modelFilter !== 'all' || toolFilter !== 'all' || sourceFilter !== 'all' || guardrailsOnly || metricsOnly;

  return (
    <div ref={gridRef} className="scroll-mt-24">
      {/* Filter bar */}
      <div className="mb-8 sm:mb-10 space-y-4">
        <div className="space-y-3 sm:space-y-4">
          {/* Model filter — horizontally scrollable on mobile */}
          <ScrollFadeRow>
            <div className="overflow-x-auto -mx-4 px-4 sm:mx-0 sm:px-0 scrollbar-none">
              <div className="flex items-center gap-2 min-w-max sm:min-w-0 sm:flex-wrap">
                <span className="text-[10px] tracking-[0.2em] uppercase text-[#6a6a7e] font-mono mr-1 shrink-0">
                  Model
                </span>
                <FilterPill
                  label="All"
                  active={modelFilter === 'all'}
                  onClick={() => setModelFilterAndReset('all')}
                />
                {modelOptions.map((model) => (
                  <FilterPill
                    key={model}
                    label={model}
                    active={modelFilter === model}
                    onClick={() => setModelFilterAndReset(model)}
                  />
                ))}
              </div>
            </div>
          </ScrollFadeRow>

          {/* Tool filter — horizontally scrollable on mobile */}
          <ScrollFadeRow>
            <div className="overflow-x-auto -mx-4 px-4 sm:mx-0 sm:px-0 scrollbar-none">
              <div className="flex items-center gap-2 min-w-max sm:min-w-0 sm:flex-wrap">
                <span className="text-[10px] tracking-[0.2em] uppercase text-[#6a6a7e] font-mono mr-1 shrink-0">
                  Tool
                </span>
                <FilterPill
                  label="All"
                  active={toolFilter === 'all'}
                  onClick={() => setToolFilterAndReset('all')}
                />
                {toolOptions.map((tool) => (
                  <FilterPill
                    key={tool}
                    label={toolLabels[tool] ?? tool}
                    active={toolFilter === tool}
                    onClick={() => setToolFilterAndReset(tool as ToolFilter)}
                  />
                ))}

                {/* Metrics toggle — inline with tool row */}
                <span className="w-px h-4 bg-[#1a1a2e] mx-1 shrink-0" />
                <FilterPill
                  label="Has Metrics"
                  active={metricsOnly}
                  onClick={toggleMetricsAndReset}
                />
              </div>
            </div>
          </ScrollFadeRow>

          {/* Source filter — horizontally scrollable on mobile */}
          <ScrollFadeRow>
            <div className="overflow-x-auto -mx-4 px-4 sm:mx-0 sm:px-0 scrollbar-none">
              <div className="flex items-center gap-2 min-w-max sm:min-w-0 sm:flex-wrap">
                <span className="text-[10px] tracking-[0.2em] uppercase text-[#6a6a7e] font-mono mr-1 shrink-0">
                  Source
                </span>
                <FilterPill
                  label="All"
                  active={sourceFilter === 'all'}
                  onClick={() => setSourceFilterAndReset('all')}
                />
                {sourceOptions.map((group) => (
                  <FilterPill
                    key={group}
                    label={`${getBatchLabel(group)} (${sourceCounts[group]})`}
                    active={sourceFilter === group}
                    onClick={() => setSourceFilterAndReset(group)}
                  />
                ))}

                {/* Guardrails toggle */}
                <span className="w-px h-4 bg-[#1a1a2e] mx-1 shrink-0" />
                <FilterPill
                  label="Guardrails"
                  active={guardrailsOnly}
                  onClick={toggleGuardrailsAndReset}
                />
              </div>
            </div>
          </ScrollFadeRow>
        </div>

        {/* Source profile panel */}
        <SourceProfilePanel group={sourceFilter === 'all' ? null : sourceFilter} />

        {/* Result count + page range */}
        <p className="text-[11px] font-mono text-[#6a6a7e] tracking-wider">
          {hasActiveFilters
            ? `${filtered.length} of ${exhibits.length} exhibits`
            : `${filtered.length} exhibits`}
          {totalPages > 1 && (
            <span className="text-[#2a2a3e]">
              {' '}&middot; page {page} of {totalPages}
            </span>
          )}
        </p>
      </div>

      {/* Grid */}
      {paged.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6 pb-20">
          {paged.map((exhibit) => (
            <ExhibitCard
              key={exhibit.slug}
              exhibit={exhibit}
            />
          ))}
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <p className="text-[#6a6a7e] text-sm tracking-wider">
            No exhibits match the current filters.
          </p>
        </div>
      )}

      {/* Sticky floating paginator */}
      {totalPages > 1 && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40">
          <div className="flex items-center gap-1 bg-[#0a0a15]/90 backdrop-blur-md border border-[#2a2a3e] rounded-full px-2 py-1 shadow-lg shadow-black/40" style={{ boxShadow: '0 0 20px rgba(0,0,0,0.5), 0 0 60px rgba(5,5,16,0.4)' }}>
            <PaginatorButton
              onClick={() => goToPage(page - 1)}
              disabled={page <= 1}
            >
              &larr;
            </PaginatorButton>

            <span className="text-[11px] tracking-[0.15em] font-mono text-[#8a8a9e] px-2 select-none">
              {page} / {totalPages}
            </span>

            <PaginatorButton
              onClick={() => goToPage(page + 1)}
              disabled={page >= totalPages}
            >
              &rarr;
            </PaginatorButton>
          </div>
        </div>
      )}
    </div>
  );
}
