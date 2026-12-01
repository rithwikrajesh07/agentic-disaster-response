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
            <p className="mt-1 text-[#475569]">
              AI-assisted assignments respecting simulated unit capacity &amp; route hazards
            </p>
          </div>
          <span className="rounded-full border border-[#E6B800] bg-[#FFF8E7] px-2.5 py-0.5 text-[10px] font-extrabold uppercase text-[#7C4D00]">
            Assumed / Simulated Resources
          </span>
        </div>

        {resourcePlan.length === 0 ? (
          <p className="rounded-xl border border-[#2BA8A2]/25 bg-[#FFF8E7] p-3 text-[#475569]">
            Run &ldquo;Analyze Imagery&rdquo; or &ldquo;Simulate Demo&rdquo; to generate explainable resource assignments and routes.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b-2 border-dashed border-[#2BA8A2]/35 text-[11px] font-extrabold uppercase tracking-wider text-[#136F6A]">
                  <th scope="col" className="px-2 py-2">Unit</th>
                  <th scope="col" className="px-2 py-2">Target Zone</th>
                  <th scope="col" className="px-2 py-2">Route</th>
                  <th scope="col" className="px-2 py-2">Why (Explainable)</th>
                </tr>
              </thead>
              <tbody>
                {resourcePlan.map((item) => (
                  <tr key={item.resource_id} className="border-b border-slate-200">
                    <td className="px-2 py-2 align-top">
                      <div className="font-mono font-bold text-[#136F6A]">
                        {item.resource_id}
                      </div>
                      <div className="font-medium text-[#0F172A]">{item.resource_type}</div>
                      <div className="text-[11px] text-[#475569]">{item.capacity}</div>
                    </td>
                    <td className="px-2 py-2 align-top">
                      <div className="font-bold text-[#0F172A]">
                        #{item.zone_rank} {item.zone_title}
                      </div>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {item.evidence_ids.map((id) => (
                          <button
                            key={id}
                            type="button"
                            onClick={() => onSelectEvidence?.(id)}
                            className="rounded-full border border-[#2BA8A2]/40 bg-[#E8F6F5] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#136F6A] hover:bg-white"
                          >
                            {id}
                          </button>
                        ))}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-2 py-2 align-top font-mono text-[11px]">
                      <div className="font-bold text-[#0F172A]">{item.route.distance_m} m</div>
                      <div className="text-[#475569]">
                        {item.route.source === "osrm_live" ? "OSRM live" : "Straight-line"}
                      </div>
                      {item.route.route_blocked && (
                        <span className="mt-1 inline-block rounded-full border border-[#EF6C4A]/50 bg-[#FFF0EC] px-2 py-0.5 text-[10px] font-bold text-[#9A2B12]">
                          Hazard on route
                        </span>
                      )}
                    </td>
                    <td className="px-2 py-2 align-top text-[#0F172A]">{item.why}</td>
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
              <div className="rounded-xl border border-[#2BA8A2]/25 bg-[#E8F6F5]/60 p-2.5">
                <div className="font-bold text-[#0F172A]">
                  OSM Facilities ({osmContext.facilities.length}) &amp; Roads ({osmContext.roads.length})
                </div>
                <div className="mt-1 text-[#334155]">
                  Source:{" "}
                  <span className="font-mono font-bold text-[#136F6A]">
                    {osmContext.source === "overpass_live"
                      ? "Overpass Live"
                      : "Cached OSM Fallback"}
                  </span>{" "}
                  · {osmContext.attribution}
                </div>
              </div>
            )}
            {population && (
              <div className="rounded-xl border border-[#E6B800]/50 bg-[#FFF8E7] p-2.5">
                <div className="font-bold text-[#7C4D00]">
                  Exposed Population ({population.label})
                </div>
                <div className="mt-1 font-medium text-[#0F172A]">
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
          <summary className="cursor-pointer font-extrabold uppercase tracking-wider text-[#136F6A]">
            Agent Execution Trace &amp; Analysis Log ({agentTrace.length} agents
            {durationMs ? ` · ${(durationMs / 1000).toFixed(1)}s` : ""}
            {analysisIncomplete ? " · Incomplete Fallback" : ""})
          </summary>
          <div className="mt-3 space-y-2">
            <div className="font-mono text-[11px] text-[#475569]">
              Model: {model ?? "gemini-2.5-flash"} · Dropped invalid boxes: {droppedCount}
            </div>
            {agentTrace.map((entry) => (
              <div
                key={entry.agent}
                className="rounded-xl border border-[#2BA8A2]/25 bg-[#FFF8E7]/70 p-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono font-bold text-[#136F6A]">
                    {entry.agent}
                  </span>
                  <span className="rounded-full border border-[#2BA8A2]/40 bg-white px-2 py-0.5 text-[10px] font-bold text-[#334155]">
                    {entry.status}
                  </span>
                </div>
                <div className="mt-1 text-[11px] text-[#475569]">
                  Input: {entry.input_summary}
                </div>
                <p className="mt-1 font-medium text-[#0F172A]">{entry.rationale}</p>
                {entry.evidence_ids.length > 0 && (
                  <div className="mt-1 font-mono text-[10px] font-bold text-[#136F6A]">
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
