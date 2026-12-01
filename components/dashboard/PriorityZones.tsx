"use client";

import React from "react";
import { DamageLevel } from "@/lib/types";
import { PriorityZone } from "./types";

const DAMAGE_BADGE: Record<DamageLevel, string> = {
  none: "border-[#27AE60]/40 bg-[#E8F8EF] text-[#145A32]",
  minor: "border-[#E6B800]/60 bg-[#FFF8E7] text-[#7C4D00]",
  major: "border-orange-400/60 bg-orange-50 text-orange-900",
  destroyed: "border-[#EF6C4A]/50 bg-[#FFF0EC] text-[#9A2B12]",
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
    <section aria-label="Priority zones" className="cc-panel cc-panel-coral p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="cc-heading">Priority zones</h2>
        <span className="font-mono text-[11px] font-bold text-[#475569]">
          {zones.length} ranked
        </span>
      </div>

      {zones.length === 0 ? (
        <p className="rounded-xl border border-[#2BA8A2]/25 bg-[#FFF8E7] p-3 text-xs text-[#475569]">
          Run &ldquo;Analyze Imagery&rdquo; or &ldquo;Simulate Demo&rdquo; to rank affected areas.
        </p>
      ) : (
        <ol className="space-y-2.5">
          {zones.map((zone) => (
            <li
              key={zone.id}
              className="rounded-xl border border-[#2BA8A2]/25 bg-[#FFF8E7]/70 p-3 text-xs"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-mono text-[11px] font-extrabold ${
                      zone.rank === 1
                        ? "bg-[#FFD23F] text-[#0F172A]"
                        : "bg-[#2BA8A2] text-white"
                    }`}
                  >
                    {zone.rank}
                  </span>
                  <span className="font-bold text-[#0F172A]">{zone.title}</span>
                </div>
                <span
                  className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                    zone.id.includes("LIFE-SAFETY")
                      ? "border-[#EF6C4A]/50 bg-[#FFF0EC] text-[#9A2B12]"
                      : DAMAGE_BADGE[zone.topDamage]
                  }`}
                >
                  {zone.id.includes("LIFE-SAFETY") ? "RESCUE" : zone.topDamage}
                </span>
              </div>

              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-[#334155]">
                <span>
                  {zone.lat.toFixed(5)}, {zone.lon.toFixed(5)}
                </span>
                <span className="font-bold text-[#136F6A]">Score: {zone.score}</span>
              </div>

              <div className="mt-2 flex flex-wrap items-center gap-1">
                <span className="text-[11px] font-medium text-[#475569]">Evidence:</span>
                {zone.evidenceIds.slice(0, 6).map((id) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onSelectEvidence?.(id)}
                    className="rounded-full border border-[#2BA8A2]/40 bg-white px-2 py-0.5 font-mono text-[10px] font-bold text-[#136F6A] hover:bg-[#E8F6F5]"
                  >
                    {id}
                  </button>
                ))}
                {zone.evidenceIds.length > 6 && (
                  <span className="font-mono text-[10px] text-[#475569]">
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
