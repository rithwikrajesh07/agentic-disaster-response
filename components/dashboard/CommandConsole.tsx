"use client";

import React from "react";
import { ResourceType, SimulatedResource } from "./types";

const GROUP_ORDER: ResourceType[] = [
  "Ambulance",
  "Rescue Boat",
  "Rescue Team",
  "Supply",
];

interface CommandConsoleProps {
  resources: SimulatedResource[];
  onToggleDispatch: (resourceId: string) => void;
}

export default function CommandConsole({
  resources,
  onToggleDispatch,
}: CommandConsoleProps) {
  return (
    <section aria-label="Command console" className="cc-panel p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="cc-heading">Command console</h2>
        <span className="rounded border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold uppercase text-amber-200">
          Simulated
        </span>
      </div>
      <p className="mb-3 text-xs text-slate-300">
        Dispatch updates local UI state only (assumed/simulated units).
      </p>

      <div className="space-y-3">
        {GROUP_ORDER.map((groupType) => {
          const items = resources.filter((r) => r.type === groupType);
          if (!items.length) return null;
          return (
            <div key={groupType} className="space-y-1.5">
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                {groupType}
              </h3>
              <ul className="space-y-1.5">
                {items.map((unit) => {
                  const assigned = unit.status === "Assigned";
                  return (
                    <li
                      key={unit.id}
                      className="flex items-center justify-between gap-2 rounded border border-cyan-500/20 bg-slate-950/60 px-2.5 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="shrink-0 whitespace-nowrap font-mono font-bold text-cyan-300">
                            {unit.id}
                          </span>
                          <span className="truncate text-slate-200">{unit.name}</span>
                        </div>
                        <span className="text-[11px] text-slate-300">
                          Cap: {unit.capacity}
                        </span>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        <span
                          className={`rounded border px-1.5 py-0.5 text-[11px] font-semibold ${
                            assigned
                              ? "border-cyan-400/50 bg-cyan-500/20 text-cyan-200"
                              : "border-slate-600 bg-slate-800/80 text-slate-200"
                          }`}
                        >
                          {unit.status}
                        </span>
                        <button
                          type="button"
                          onClick={() => onToggleDispatch(unit.id)}
                          aria-pressed={assigned}
                          className={`rounded border px-2 py-1 text-[11px] font-semibold transition ${
                            assigned
                              ? "border-amber-400/50 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25"
                              : "border-cyan-400/60 bg-cyan-500/20 text-cyan-100 hover:bg-cyan-500/30"
                          }`}
                        >
                          {assigned ? "Recall" : "Dispatch"}
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </div>
    </section>
  );
}
