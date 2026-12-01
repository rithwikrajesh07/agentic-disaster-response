"use client";

import React from "react";
import { DamageLevel } from "@/lib/types";
import { PriorityZone } from "./types";

const DAMAGE_BADGE: Record<DamageLevel, string> = {
  none: "border-emerald-500/40 bg-emerald-500/20 text-emerald-200",
  minor: "border-yellow-500/40 bg-yellow-500/20 text-yellow-200",
  major: "border-orange-500/40 bg-orange-500/20 text-orange-200",
  destroyed: "border-red-500/40 bg-red-500/20 text-red-200",
};

interface PriorityZonesProps {
  zones: PriorityZone[];
  onSelectEvidence?: (detectionId: string) => void;
}

export default function PriorityZones({
  zones,
  onSelectEvidence,
}: PriorityZonesProps) {
  return (
    <section aria-label="Priority zones" className="cc-panel p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="cc-heading">Priority zones</h2>
        <span className="font-mono text-[11px] text-slate-300">
          {zones.length} ranked
        </span>
      </div>

      {zones.length === 0 ? (
        <p className="rounded border border-slate-700 bg-slate-950/60 p-3 text-xs text-slate-300">
          Run &ldquo;Analyze Imagery&rdquo; to rank affected areas by damage severity and
          life-safety evidence.
        </p>
      ) : (
        <ol className="space-y-2.5">
          {zones.map((zone) => (
            <li
              key={zone.id}
              className="rounded border border-cyan-500/25 bg-slate-950/70 p-3 text-xs"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-cyan-400 font-mono text-[11px] font-bold text-slate-950">
                    {zone.rank}
                  </span>
                  <span className="font-semibold text-white">{zone.title}</span>
                </div>
                <span
                  className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                    zone.id.includes("LIFE-SAFETY")
                      ? "border-red-500/40 bg-red-500/20 text-red-200"
                      : DAMAGE_BADGE[zone.topDamage]
                  }`}
                >
                  {zone.id.includes("LIFE-SAFETY") ? "RESCUE" : zone.topDamage}
                </span>
              </div>

              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-slate-300">
                <span>
                  {zone.lat.toFixed(5)}, {zone.lon.toFixed(5)}
                </span>
                <span className="text-cyan-300">Score: {zone.score}</span>
              </div>

              <div className="mt-2 flex flex-wrap items-center gap-1">
                <span className="text-[11px] text-slate-300">Evidence:</span>
                {zone.evidenceIds.slice(0, 6).map((id) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onSelectEvidence?.(id)}
                    className="rounded border border-cyan-500/30 bg-cyan-500/10 px-1.5 py-0.5 font-mono text-[10px] text-cyan-200 hover:bg-cyan-500/25"
                  >
                    {id}
                  </button>
                ))}
                {zone.evidenceIds.length > 6 && (
                  <span className="font-mono text-[10px] text-slate-300">
                    +{zone.evidenceIds.length - 6} more
                  </span>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
