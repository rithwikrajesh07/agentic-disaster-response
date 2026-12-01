"use client";

import React, { useRef } from "react";

export interface TabDefinition {
  id: string;
  label: string;
  keepMounted?: boolean;
  render: () => React.ReactNode;
}

export function getNextTabIndex(
  currentIndex: number,
  key: string,
  total: number
): number | null {
  if (total <= 0) return null;
  if (key === "ArrowRight") return (currentIndex + 1) % total;
  if (key === "ArrowLeft") return (currentIndex - 1 + total) % total;
  if (key === "Home") return 0;
  if (key === "End") return total - 1;
  return null;
}

interface TabsProps {
  tabs: TabDefinition[];
  activeId: string;
  onChange: (id: string) => void;
  ariaLabel?: string;
}

export default function Tabs({
  tabs,
  activeId,
  onChange,
  ariaLabel = "Dashboard sections",
}: TabsProps) {
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const handleKeyDown = (e: React.KeyboardEvent, idx: number) => {
    const nextIdx = getNextTabIndex(idx, e.key, tabs.length);
    if (nextIdx === null) return;
    e.preventDefault();
    onChange(tabs[nextIdx].id);
    tabRefs.current[nextIdx]?.focus();
  };

  return (
    <div className="min-w-0 space-y-4">
      <div
        role="tablist"
        aria-label={ariaLabel}
        className="flex max-w-full gap-1 overflow-x-auto border-b border-cyan-500/30 bg-[#061224] px-2 pt-2"
      >
        {tabs.map((tab, idx) => {
          const isActive = tab.id === activeId;
          return (
            <button
              key={tab.id}
              ref={(el) => {
                tabRefs.current[idx] = el;
              }}
              id={`tab-${tab.id}`}
              role="tab"
              type="button"
              aria-selected={isActive}
              aria-controls={`panel-${tab.id}`}
              tabIndex={isActive ? 0 : -1}
              onClick={() => onChange(tab.id)}
              onKeyDown={(e) => handleKeyDown(e, idx)}
              className={`shrink-0 whitespace-nowrap rounded-t border-b-2 px-3.5 py-2 text-xs font-semibold transition ${
                isActive
                  ? "border-cyan-400 bg-cyan-500/15 font-bold text-white"
                  : "border-transparent text-slate-300 hover:bg-slate-800/60 hover:text-white"
              }`}
            >
              {isActive && (
                <span aria-hidden="true" className="mr-1.5 text-cyan-300">
                  ◆
                </span>
              )}
              {tab.label}
            </button>
          );
        })}
      </div>

      {tabs.map((tab) => {
        const isActive = tab.id === activeId;
        if (!isActive && !tab.keepMounted) return null;
        return (
          <div
            key={tab.id}
            id={`panel-${tab.id}`}
            role="tabpanel"
            aria-labelledby={`tab-${tab.id}`}
            hidden={!isActive}
            className="min-w-0"
          >
            {tab.render()}
          </div>
        );
      })}
    </div>
  );
}
