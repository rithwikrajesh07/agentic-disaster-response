"use client";

import React from "react";
import type { PriorityZone } from "@/components/dashboard/types";
import type { AnalyzeResponse } from "@/lib/types";
import EmptyAnalysisState from "./EmptyAnalysisState";

interface AgentsTabProps {
  result: AnalyzeResponse | null;
  zones: PriorityZone[];
  onInspectDetection: (id: string) => void;
  onGoToInput: () => void;
}

export default function AgentsTab({
  result,
  zones,
  onInspectDetection,
  onGoToInput,
}: AgentsTabProps) {
  if (!result) {
    return (
      <EmptyAnalysisState
        title="Agent Reasoning Pending"
        description="Run imagery analysis on the Input tab to inspect scene synthesis and evidence-linked priority reasoning."
        onGoToInput={onGoToInput}
      />
    );
  }

  return (
    <div className="space-y-4">
      <section className="cc-panel p-4 text-xs">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h2 className="cc-heading">Vision Interpreter ({result.model})</h2>
          <span className="rounded border border-cyan-500/40 bg-cyan-500/15 px-2 py-0.5 text-[10px] font-semibold text-cyan-200">
            Live Gemini Output
          </span>
        </div>
        <p className="text-slate-200">{result.scene_summary}</p>
        {result.used_defaults.length > 0 && (
          <p className="mt-2 text-amber-200">
            Default telemetry used for: {result.used_defaults.join(", ")}
          </p>
        )}
      </section>

      <section className="cc-panel p-4 text-xs">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="cc-heading">Client-Derived Zone Reasoning</h2>
          <span className="rounded border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-200">
            Heuristic (UI-only)
          </span>
        </div>
        <ol className="space-y-2.5">
          {zones.map((zone) => (
            <li
              key={zone.id}
              className="rounded border border-cyan-500/25 bg-slate-950/70 p-3"
            >
              <div className="flex items-center justify-between">
                <span className="font-semibold text-white">
                  #{zone.rank} {zone.title}
                </span>
                <span className="font-mono text-cyan-300">Score: {zone.score}</span>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-1">
                <span className="text-slate-300">Evidence IDs:</span>
                {zone.evidenceIds.map((id) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onInspectDetection(id)}
                    className="rounded border border-cyan-500/30 bg-cyan-500/10 px-1.5 py-0.5 font-mono text-[10px] text-cyan-200 hover:bg-cyan-500/25"
                  >
                    {id}
                  </button>
                ))}
              </div>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
