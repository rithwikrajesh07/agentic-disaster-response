"use client";

import React from "react";
import { SimulatedResource } from "./types";

interface ResponseForcesProps {
  resources: SimulatedResource[];
}

export default function ResponseForces({ resources }: ResponseForcesProps) {
  const total = resources.length || 1;
  const assignedCount = resources.filter((r) => r.status === "Assigned").length;
  const standbyCount = total - assignedCount;
  const assignedPct = Math.round((assignedCount / total) * 100);

  const radius = 34;
  const circumference = 2 * Math.PI * radius;
  const assignedDash = (assignedCount / total) * circumference;

  return (
    <section aria-label="Response forces" className="cc-panel p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="cc-heading">Response forces</h2>
        <span className="rounded border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold uppercase text-amber-200">
          Assumed / Simulated
        </span>
      </div>

      <div className="flex items-center gap-4 rounded border border-cyan-500/20 bg-slate-950/60 p-3">
        <svg
          width="84"
          height="84"
          viewBox="0 0 84 84"
          role="img"
          aria-label={`Force readiness: ${assignedCount} assigned, ${standbyCount} standby`}
          className="shrink-0"
        >
          <circle
            cx="42"
            cy="42"
            r={radius}
            fill="none"
            stroke="#1e293b"
            strokeWidth="8"
          />
          <circle
            cx="42"
            cy="42"
            r={radius}
            fill="none"
            stroke="#22d3ee"
            strokeWidth="8"
            strokeDasharray={`${assignedDash} ${circumference}`}
            strokeLinecap="round"
            transform="rotate(-90 42 42)"
          />
          <text
            x="42"
            y="45"
            textAnchor="middle"
            fill="#e2e8f0"
            fontSize="14"
            fontWeight="700"
            fontFamily="var(--cc-font-mono)"
          >
            {assignedPct}%
          </text>
        </svg>

        <div className="space-y-1 text-xs">
          <div className="font-semibold text-white">Deployment Status</div>
          <div className="flex items-center gap-2 text-cyan-200">
            <span aria-hidden="true">■</span>
            <span>Assigned: {assignedCount}</span>
          </div>
          <div className="flex items-center gap-2 text-slate-300">
            <span aria-hidden="true">□</span>
            <span>Standby: {standbyCount}</span>
          </div>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
        {resources.map((unit) => (
          <div
            key={unit.id}
            className="rounded border border-cyan-500/20 bg-slate-950/50 p-2"
          >
            <div className="flex items-center justify-between gap-1">
              <span className="font-mono font-bold text-cyan-300">{unit.id}</span>
              <span
                className={`text-[10px] font-semibold ${
                  unit.status === "Assigned" ? "text-cyan-200" : "text-slate-300"
                }`}
              >
                {unit.status}
              </span>
            </div>
            <div className="mt-0.5 truncate text-slate-200">{unit.type}</div>
          </div>
        ))}
      </div>
    </section>
  );
}
