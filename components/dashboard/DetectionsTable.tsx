"use client";

import React from "react";
import type { GeoreferencedDetection } from "@/lib/georef";
import type { DamageLevel } from "@/lib/types";

const DAMAGE_BADGE: Record<DamageLevel, string> = {
  none: "border-emerald-500/40 bg-emerald-500/20 text-emerald-200",
  minor: "border-yellow-500/40 bg-yellow-500/20 text-yellow-200",
  major: "border-orange-500/40 bg-orange-500/20 text-orange-200",
  destroyed: "border-red-500/40 bg-red-500/20 text-red-200",
};

interface DetectionsTableProps {
  detections: GeoreferencedDetection[];
  selectedId: string | null;
  onSelectDetection: (id: string | null) => void;
  onExportGeoJson: () => void;
  onExportCsv: () => void;
}

export default function DetectionsTable({
  detections,
  selectedId,
  onSelectDetection,
  onExportGeoJson,
  onExportCsv,
}: DetectionsTableProps) {
  return (
    <section aria-label="Detections table" className="cc-panel p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="cc-heading">Georeferenced detections table</h2>
          <p className="mt-0.5 text-xs text-slate-300">
            Non-visual coordinate and damage log ({detections.length} items)
          </p>
        </div>
        {detections.length > 0 && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onExportGeoJson}
              className="rounded border border-emerald-400/50 bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25"
            >
              Export GeoJSON
            </button>
            <button
              type="button"
              onClick={onExportCsv}
              className="rounded border border-cyan-400/50 bg-cyan-500/15 px-3 py-1 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25"
            >
              Export CSV
            </button>
          </div>
        )}
      </div>

      {detections.length === 0 ? (
        <p className="rounded border border-slate-700 bg-slate-950/60 p-3 text-xs text-slate-300">
          No detections yet. Load sample or upload imagery and run analysis.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-cyan-500/30 text-[11px] uppercase tracking-wider text-cyan-300">
                <th scope="col" className="px-2 py-2">ID</th>
                <th scope="col" className="px-2 py-2">Class</th>
                <th scope="col" className="px-2 py-2">Damage</th>
                <th scope="col" className="px-2 py-2">Conf</th>
                <th scope="col" className="px-2 py-2">Lat / Lon</th>
                <th scope="col" className="px-2 py-2">Notes</th>
              </tr>
            </thead>
            <tbody>
              {detections.map((det) => {
                const selected = selectedId === det.id;
                return (
                  <tr
                    key={det.id}
                    className={`border-b border-slate-800 ${
                      selected ? "bg-cyan-500/15" : "hover:bg-slate-900/70"
                    }`}
                  >
                    <td className="whitespace-nowrap px-2 py-2 font-mono">
                      <button
                        type="button"
                        onClick={() => onSelectDetection(selected ? null : det.id)}
                        className="font-semibold text-cyan-300 underline"
                      >
                        {det.id}
                      </button>
                    </td>
                    <td className="px-2 py-2 font-medium text-slate-100">
                      {det.class}
                    </td>
                    <td className="px-2 py-2">
                      <span
                        className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                          DAMAGE_BADGE[det.damage_level]
                        }`}
                      >
                        {det.damage_level}
                      </span>
                    </td>
                    <td className="px-2 py-2 font-mono text-slate-200">
                      {Math.round(det.confidence * 100)}%
                    </td>
                    <td className="px-2 py-2 font-mono text-cyan-200">
                      {det.lat.toFixed(6)}, {det.lon.toFixed(6)}
                    </td>
                    <td className="px-2 py-2 text-slate-300">
                      {det.description || "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
