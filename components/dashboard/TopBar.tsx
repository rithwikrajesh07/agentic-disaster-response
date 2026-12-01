"use client";

import React, { useRef } from "react";
import { DashboardTab } from "./types";

const TABS: Array<{ id: DashboardTab; label: string }> = [
  { id: "forces", label: "Forces" },
  { id: "surroundings", label: "Surroundings" },
  { id: "response", label: "Response plan" },
  { id: "imagery", label: "Imagery" },
];

interface TopBarProps {
  activeTab: DashboardTab;
  onTabChange: (tab: DashboardTab) => void;
  statusText: string;
  loading: boolean;
  hasImage: boolean;
  onLoadSample: () => void;
  onAnalyze: () => void;
  onSimulate: () => void;
}

export default function TopBar({
  activeTab,
  onTabChange,
  statusText,
  loading,
  hasImage,
  onLoadSample,
  onAnalyze,
  onSimulate,
}: TopBarProps) {
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const handleKeyDown = (e: React.KeyboardEvent, idx: number) => {
    let nextIdx = idx;
    if (e.key === "ArrowRight") nextIdx = (idx + 1) % TABS.length;
    else if (e.key === "ArrowLeft") nextIdx = (idx - 1 + TABS.length) % TABS.length;
    else if (e.key === "Home") nextIdx = 0;
    else if (e.key === "End") nextIdx = TABS.length - 1;
    else return;

    e.preventDefault();
    const nextTab = TABS[nextIdx];
    onTabChange(nextTab.id);
    tabRefs.current[nextIdx]?.focus();
  };

  return (
    <header className="border-b border-cyan-500/30 bg-[#061224]/95 px-4 py-3 backdrop-blur">
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <div className="min-w-0">
            <h1 className="truncate text-base font-bold tracking-wide text-white sm:text-lg">
              AEGIS<span className="text-cyan-400">UAV</span> COMMAND
            </h1>
            <p className="truncate text-[11px] text-slate-300">
              Disaster Assessment &amp; Emergency Coordination
            </p>
          </div>
          <span
            role="status"
            aria-live="polite"
            className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1 text-xs font-semibold ${
              loading
                ? "border-sky-400/60 bg-sky-500/20 text-sky-200"
                : "border-emerald-400/50 bg-emerald-500/15 text-emerald-200"
            }`}
          >
            <span aria-hidden="true">{loading ? "●" : "◆"}</span>
            {statusText}
          </span>
        </div>

        <nav aria-label="Dashboard sections" className="order-3 w-full lg:order-2 lg:w-auto">
          <div
            role="tablist"
            aria-label="Command dashboard views"
            className="flex flex-wrap gap-1 rounded-md border border-cyan-500/30 bg-slate-950/70 p-1"
          >
            {TABS.map((tab, idx) => {
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  ref={(el) => {
                    tabRefs.current[idx] = el;
                  }}
                  id={`tab-${tab.id}`}
                  role="tab"
                  type="button"
                  aria-selected={selected}
                  aria-controls={`panel-${tab.id}`}
                  tabIndex={selected ? 0 : -1}
                  onClick={() => onTabChange(tab.id)}
                  onKeyDown={(e) => handleKeyDown(e, idx)}
                  className={`rounded px-3 py-1.5 text-xs font-semibold transition ${
                    selected
                      ? "bg-cyan-400 text-slate-950"
                      : "text-slate-200 hover:bg-cyan-500/15 hover:text-cyan-200"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </nav>

        <div className="order-2 flex flex-wrap items-center gap-2 lg:order-3">
          <button
            type="button"
            onClick={onLoadSample}
            className="rounded border border-cyan-400/50 bg-cyan-500/15 px-3 py-1.5 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-500/25"
          >
            Load sample
          </button>
          <button
            type="button"
            onClick={onSimulate}
            disabled={loading || !hasImage}
            className="rounded border border-amber-400/50 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-200 transition hover:bg-amber-500/25 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Simulate Demo
          </button>
          <button
            type="button"
            onClick={onAnalyze}
            disabled={loading || !hasImage}
            className="rounded bg-cyan-400 px-3.5 py-1.5 text-xs font-bold text-slate-950 transition hover:bg-cyan-300 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading ? "Analyzing..." : "Analyze Imagery"}
          </button>
        </div>
      </div>
    </header>
  );
}
