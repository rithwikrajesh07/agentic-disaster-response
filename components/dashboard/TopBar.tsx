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
    <header className="border-b-2 border-[#2BA8A2]/30 bg-white/95 px-4 py-3 shadow-[0_4px_16px_rgba(43,168,162,0.1)] backdrop-blur">
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <div className="min-w-0">
            <h1 className="truncate text-base font-extrabold tracking-wide text-[#0F172A] sm:text-lg">
              AEGIS<span className="text-[#136F6A]">UAV</span>{" "}
              <span className="inline-block -skew-x-6 rounded border-2 border-[#0F172A] bg-[#FFD23F] px-2 py-0.5 text-xs font-extrabold text-[#0F172A]">
                COMMAND
              </span>
            </h1>
            <p className="truncate text-[11px] font-medium text-[#475569]">
              Disaster Assessment &amp; Emergency Coordination
            </p>
          </div>
          <span
            role="status"
            aria-live="polite"
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold ${
              loading
                ? "border-[#2BA8A2] bg-[#E8F6F5] text-[#136F6A]"
                : "border-[#27AE60]/50 bg-[#E8F6F5] text-[#136F6A]"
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
            className="flex flex-wrap gap-1.5 rounded-full border border-[#2BA8A2]/30 bg-[#EFF8F7] p-1"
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
                  className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                    selected
                      ? "bg-[#2BA8A2] text-white shadow-[0_4px_12px_rgba(43,168,162,0.3)]"
                      : "text-[#334155] hover:bg-white hover:text-[#136F6A]"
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
            className="rounded-full border-2 border-[#2BA8A2] bg-[#FFF8E7] px-3.5 py-1.5 text-xs font-bold text-[#136F6A] transition hover:bg-[#E8F6F5]"
          >
            Load sample
          </button>
          <button
            type="button"
            onClick={onSimulate}
            disabled={loading || !hasImage}
            className="flip-btn-coral px-3.5 py-1.5 text-xs disabled:cursor-not-allowed disabled:opacity-50"
          >
            Simulate Demo
          </button>
          <button
            type="button"
            onClick={onAnalyze}
            disabled={loading || !hasImage}
            className="flip-btn-gold px-4 py-1.5 text-xs disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading ? "Analyzing..." : "Analyze Imagery"}
          </button>
        </div>
      </div>
    </header>
  );
}
