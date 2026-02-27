'use client';

import { useState } from 'react';
import type { BatchGroup } from '@/lib/exhibits';
import { getSourceProfile, type ConstraintCard } from '@/lib/sources';

function ConstraintCardItem({
  card,
  isOpen,
  onToggle,
}: {
  card: ConstraintCard;
  isOpen: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="border border-[#1a1a2e] bg-[#0a0a15] rounded-sm overflow-hidden">
      <button
        onClick={onToggle}
        className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-[#0f0f1a] transition-colors duration-200"
        aria-expanded={isOpen}
      >
        <span className="text-[12px] text-[#e8e8ed] tracking-wide flex-shrink-0">
          {card.name}
        </span>
        <span className="text-[11px] text-[#6a6a7e] hidden sm:block truncate ml-1">
          {card.summary}
        </span>
        <span
          className={`ml-auto text-[#6a6a7e] text-[11px] flex-shrink-0 transition-transform duration-300 ${
            isOpen ? 'rotate-45' : ''
          }`}
        >
          +
        </span>
      </button>

      <div
        className="grid transition-[grid-template-rows] duration-300 ease-in-out"
        style={{ gridTemplateRows: isOpen ? '1fr' : '0fr' }}
      >
        <div className="overflow-hidden">
          <div className="px-4 pb-4">
            <p className="text-[11px] text-[#8a8a9e] mb-3 sm:hidden">
              {card.summary}
            </p>
            <ul className="space-y-1.5">
              {card.details.map((detail, i) => (
                <li
                  key={i}
                  className="text-[11px] text-[#8a8a9e] leading-relaxed flex gap-2"
                >
                  <span className="text-[#6a6a7e] flex-shrink-0 mt-px">&bull;</span>
                  <span>{detail}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}

function ProfileContent({
  group,
}: {
  group: BatchGroup;
}) {
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const profile = getSourceProfile(group);
  if (!profile) return null;

  return (
    <div className="pt-1 pb-4">
      <div className="mb-3">
        <span className="text-[10px] tracking-[0.2em] uppercase text-[#6a6a7e] font-mono">
          {profile.label}
        </span>
        <p className="text-[11px] text-[#8a8a9e] mt-1 leading-relaxed max-w-2xl">
          {profile.description}
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {profile.constraints.map((card, i) => (
          <ConstraintCardItem
            key={card.name}
            card={card}
            isOpen={openIndex === i}
            onToggle={() => setOpenIndex(openIndex === i ? null : i)}
          />
        ))}
      </div>
    </div>
  );
}

export default function SourceProfilePanel({
  group,
}: {
  group: BatchGroup | null;
}) {
  return (
    <div
      className="grid transition-[grid-template-rows] duration-300 ease-in-out"
      style={{ gridTemplateRows: group ? '1fr' : '0fr' }}
    >
      <div className="overflow-hidden">
        {group && <ProfileContent key={group} group={group} />}
      </div>
    </div>
  );
}
