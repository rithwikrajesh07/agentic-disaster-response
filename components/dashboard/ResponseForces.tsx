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
    <section aria-label="Response forces" className="cc-panel cc-panel-gold p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="cc-heading">Response forces</h2>
        <span className="rounded-full border border-[#E6B800] bg-[#FFF8E7] px-2 py-0.5 text-[10px] font-extrabold uppercase text-[#7C4D00]">
          Assumed / Simulated
        </span>
      </div>

      <div className="flex items-center gap-4 rounded-xl border border-[#2BA8A2]/25 bg-[#E8F6F5]/70 p-3">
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
            stroke="#CBD5E1"
            strokeWidth="8"
          />
          <circle
            cx="42"
            cy="42"
            r={radius}
            fill="none"
            stroke="#2BA8A2"
            strokeWidth="8"
            strokeDasharray={`${assignedDash} ${circumference}`}
            strokeLinecap="round"
            transform="rotate(-90 42 42)"
          />
          <text
            x="42"
            y="45"
            textAnchor="middle"
            fill="#0F172A"
            fontSize="14"
            fontWeight="800"
            fontFamily="var(--cc-font-mono)"
          >
            {assignedPct}%
          </text>
        </svg>

        <div className="space-y-1 text-xs">
          <div className="font-bold text-[#0F172A]">Deployment Status</div>
          <div className="flex items-center gap-2 font-semibold text-[#136F6A]">
            <span aria-hidden="true">■</span>
            <span>Assigned: {assignedCount}</span>
          </div>
          <div className="flex items-center gap-2 font-medium text-[#475569]">
            <span aria-hidden="true">□</span>
            <span>Standby: {standbyCount}</span>
          </div>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
        {resources.map((unit) => (
          <div
            key={unit.id}
            className="rounded-xl border border-[#2BA8A2]/25 bg-[#FFF8E7]/60 p-2"
          >
            <div className="flex items-center justify-between gap-1">
              <span className="font-mono font-bold text-[#136F6A]">{unit.id}</span>
              <span
                className={`text-[10px] font-bold ${
                  unit.status === "Assigned" ? "text-[#136F6A]" : "text-[#475569]"
                }`}
              >
                {unit.status}
              </span>
            </div>
            <div className="mt-0.5 truncate font-medium text-[#0F172A]">{unit.type}</div>
          </div>
        ))}
      </div>
    </section>
  );
}
