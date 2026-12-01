"use client";

import React from "react";
import type { AgentTraceEntry, ResourceAssignment } from "@/lib/agents";
import type { AssumedPopulation, OsmContext } from "@/lib/geodata";

interface ResourcePlanPanelProps {
  resourcePlan: ResourceAssignment[];
  agentTrace: AgentTraceEntry[];
  osmContext?: OsmContext;
  population?: AssumedPopulation;
  model?: string;
  durationMs?: number;
  droppedCount?: number;
  analysisIncomplete?: boolean;
  onSelectEvidence?: (id: string) => void;
}

export default function ResourcePlanPanel({
  resourcePlan,
  agentTrace,
  osmContext,
  population,
  model,
  durationMs,
  droppedCount = 0,
  analysisIncomplete,
  onSelectEvidence,
}: ResourcePlanPanelProps) {
  return (
    <div className="space-y-4">
      <section aria-label="Recommended resource plan" className="cc-panel p-4 text-xs">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="cc-heading">Recommended Resource Plan</h2>
            <p className="mt-0.5 text-slate-300">
              AI-assisted assignments respecting simulated unit capacity &amp; route hazards
            </p>
          </div>
          <span className="rounded border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold uppercase text-amber-200">
            Assumed / Simulated Resources
          </span>
        </div>

        {resourcePlan.length === 0 ? (
          <p className="rounded border border-slate-700 bg-slate-950/60 p-3 text-slate-300">
            Run &ldquo;Analyze Imagery&rdquo; to generate explainable resource assignments and routes.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-cyan-500/30 text-[11px] uppercase tracking-wider text-cyan-300">
                  <th scope="col" className="px-2 py-2">Unit</th>
                  <th scope="col" className="px-2 py-2">Target Zone</th>
                  <th scope="col" className="px-2 py-2">Route</th>
                  <th scope="col" className="px-2 py-2">Why (Explainable)</th>
                </tr>
              </thead>
              <tbody>
                {resourcePlan.map((item) => (
                  <tr key={item.resource_id} className="border-b border-slate-800">
                    <td className="px-2 py-2 align-top">
                      <div className="font-mono font-bold text-cyan-300">
                        {item.resource_id}
                      </div>
                      <div className="text-slate-200">{item.resource_type}</div>
                      <div className="text-[11px] text-slate-300">{item.capacity}</div>
                    </td>
                    <td className="px-2 py-2 align-top">
                      <div className="font-semibold text-white">
                        #{item.zone_rank} {item.zone_title}
                      </div>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {item.evidence_ids.map((id) => (
                          <button
                            key={id}
                            type="button"
                            onClick={() => onSelectEvidence?.(id)}
                            className="rounded border border-cyan-500/30 bg-cyan-500/10 px-1 py-0.5 font-mono text-[10px] text-cyan-200 hover:bg-cyan-500/25"
                          >
                            {id}
                          </button>
                        ))}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-2 py-2 align-top font-mono text-[11px]">
                      <div className="text-slate-200">{item.route.distance_m} m</div>
                      <div className="text-slate-300">
                        {item.route.source === "osrm_live" ? "OSRM live" : "Straight-line"}
                      </div>
                      {item.route.route_blocked && (
                        <span className="mt-1 inline-block rounded border border-amber-400/50 bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-amber-200">
                          Hazard on route
                        </span>
                      )}
                    </td>
                    <td className="px-2 py-2 align-top text-slate-200">{item.why}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {(osmContext || population) && (
        <section aria-label="Geodata context" className="cc-panel p-4 text-xs">
          <h2 className="cc-heading mb-2">Multisource Geodata Context</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {osmContext && (
              <div className="rounded border border-cyan-500/20 bg-slate-950/60 p-2.5">
                <div className="font-semibold text-white">
                  OSM Facilities ({osmContext.facilities.length}) &amp; Roads ({osmContext.roads.length})
                </div>
                <div className="mt-1 text-slate-300">
                  Source:{" "}
                  <span className="font-mono text-cyan-300">
                    {osmContext.source === "overpass_live"
                      ? "Overpass Live"
                      : "Cached OSM Fallback"}
                  </span>{" "}
                  · {osmContext.attribution}
                </div>
              </div>
            )}
            {population && (
              <div className="rounded border border-amber-500/30 bg-slate-950/60 p-2.5">
                <div className="font-semibold text-amber-200">
                  Exposed Population ({population.label})
                </div>
                <div className="mt-1 text-slate-200">
                  ~{population.estimated_exposed_population.toLocaleString()} people (
                  {population.density_per_km2.toLocaleString()}/km²)
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {agentTrace.length > 0 && (
        <details className="cc-panel p-4 text-xs">
          <summary className="cursor-pointer font-semibold uppercase tracking-wider text-cyan-300">
            Agent Execution Trace &amp; Analysis Log ({agentTrace.length} agents
            {durationMs ? ` · ${(durationMs / 1000).toFixed(1)}s` : ""}
            {analysisIncomplete ? " · Incomplete Fallback" : ""})
          </summary>
          <div className="mt-3 space-y-2">
            <div className="font-mono text-[11px] text-slate-300">
              Model: {model ?? "gemini-2.5-flash"} · Dropped invalid boxes: {droppedCount}
            </div>
            {agentTrace.map((entry) => (
              <div
                key={entry.agent}
                className="rounded border border-cyan-500/20 bg-slate-950/70 p-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono font-bold text-cyan-200">
                    {entry.agent}
                  </span>
                  <span className="rounded border border-slate-600 px-1.5 py-0.5 text-[10px] text-slate-200">
                    {entry.status}
                  </span>
                </div>
                <div className="mt-1 text-[11px] text-slate-300">
                  Input: {entry.input_summary}
                </div>
                <p className="mt-1 text-slate-100">{entry.rationale}</p>
                {entry.evidence_ids.length > 0 && (
                  <div className="mt-1 font-mono text-[10px] text-cyan-300">
                    Evidence: {entry.evidence_ids.join(", ")}
                  </div>
                )}
              </div>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}
