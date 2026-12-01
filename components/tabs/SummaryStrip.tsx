"use client";

import React from "react";
import type { PriorityZone } from "@/components/dashboard/types";
import type { DamageLevel } from "@/lib/types";

interface SummaryStripProps {
  totalDetections: number;
  damageCounts: Record<DamageLevel, number>;
  topZone?: PriorityZone;
  statusText: string;
  loading: boolean;
}

export default function SummaryStrip({
  totalDetections,
  damageCounts,
  topZone,
  statusText,
  loading,
}: SummaryStripProps) {
  return (
    <section
      aria-label="Analysis summary"
      className="cc-panel grid grid-cols-2 gap-3 p-3 text-xs sm:grid-cols-4"
    >
      <div>
        <div className="text-[11px] uppercase tracking-wider text-slate-300">
          Detections
        </div>
        <div className="mt-0.5 font-mono text-base font-bold text-white">
          {totalDetections}
        </div>
      </div>

      <div>
        <div className="text-[11px] uppercase tracking-wider text-slate-300">
          By Damage Level
        </div>
        <div className="mt-1 flex flex-wrap gap-1.5 font-mono text-[11px]">
          <span className="rounded bg-red-500/20 px-1.5 py-0.5 text-red-200">
            D:{damageCounts.destroyed}
          </span>
          <span className="rounded bg-orange-500/20 px-1.5 py-0.5 text-orange-200">
            M:{damageCounts.major}
          </span>
          <span className="rounded bg-yellow-500/20 px-1.5 py-0.5 text-yellow-200">
            m:{damageCounts.minor}
          </span>
          <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-emerald-200">
            N:{damageCounts.none}
          </span>
        </div>
      </div>

      <div>
        <div className="text-[11px] uppercase tracking-wider text-slate-300">
          Top-Priority Zone
        </div>
        <div className="mt-0.5 truncate font-semibold text-cyan-200">
          {topZone ? `#1 ${topZone.title} (${topZone.score})` : "Pending analysis"}
        </div>
      </div>

      <div>
        <div className="text-[11px] uppercase tracking-wider text-slate-300">
          Run Status
        </div>
        <div
          className={`mt-0.5 font-semibold ${
            loading ? "text-sky-300" : "text-emerald-200"
          }`}
        >
          {statusText}
        </div>
      </div>
    </section>
  );
}
