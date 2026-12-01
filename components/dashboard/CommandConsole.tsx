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
        <span className="rounded-full border border-[#E6B800] bg-[#FFF8E7] px-2.5 py-0.5 text-[10px] font-extrabold uppercase text-[#7C4D00]">
          Simulated
        </span>
      </div>
      <p className="mb-3 text-xs text-[#475569]">
        Dispatch updates local UI state only (assumed/simulated units).
      </p>

      <div className="space-y-3">
        {GROUP_ORDER.map((groupType) => {
          const items = resources.filter((r) => r.type === groupType);
          if (!items.length) return null;
          return (
            <div key={groupType} className="space-y-1.5">
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#136F6A]">
                {groupType}
              </h3>
              <ul className="space-y-1.5">
                {items.map((unit) => {
                  const assigned = unit.status === "Assigned";
                  return (
                    <li
                      key={unit.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-[#2BA8A2]/25 bg-[#FFF8E7]/70 px-2.5 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="shrink-0 whitespace-nowrap font-mono font-bold text-[#136F6A]">
                            {unit.id}
                          </span>
                          <span className="truncate font-medium text-[#0F172A]">
                            {unit.name}
                          </span>
                        </div>
                        <span className="text-[11px] text-[#475569]">
                          Cap: {unit.capacity}
                        </span>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[11px] font-bold ${
                            assigned
                              ? "border-[#2BA8A2] bg-[#E8F6F5] text-[#136F6A]"
                              : "border-slate-300 bg-white text-[#334155]"
                          }`}
                        >
                          {unit.status}
                        </span>
                        <button
                          type="button"
                          onClick={() => onToggleDispatch(unit.id)}
                          aria-pressed={assigned}
                          className={`px-3 py-1 text-[11px] ${
                            assigned ? "flip-btn-coral" : "flip-btn-teal"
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
