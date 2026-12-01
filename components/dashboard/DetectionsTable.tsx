"use client";

import React from "react";
import type { GeoreferencedDetection } from "@/lib/georef";
import type { DamageLevel } from "@/lib/types";

const DAMAGE_BADGE: Record<DamageLevel, string> = {
  none: "border-[#27AE60]/40 bg-[#E8F8EF] text-[#145A32]",
  minor: "border-[#E6B800]/60 bg-[#FFF8E7] text-[#7C4D00]",
  major: "border-orange-400/60 bg-orange-50 text-orange-900",
  destroyed: "border-[#EF6C4A]/50 bg-[#FFF0EC] text-[#9A2B12]",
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
          <p className="mt-1 text-xs text-[#475569]">
            Non-visual coordinate and damage log ({detections.length} items)
          </p>
        </div>
        {detections.length > 0 && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onExportGeoJson}
              className="flip-btn-teal px-3.5 py-1.5 text-xs"
            >
              Export GeoJSON
            </button>
            <button
              type="button"
              onClick={onExportCsv}
              className="flip-btn-gold px-3.5 py-1.5 text-xs"
            >
              Export CSV
            </button>
          </div>
        )}
      </div>

      {detections.length === 0 ? (
        <p className="rounded-xl border border-[#2BA8A2]/25 bg-[#FFF8E7] p-3 text-xs text-[#475569]">
          No detections yet. Load sample or upload imagery and run analysis.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b-2 border-dashed border-[#2BA8A2]/35 text-[11px] font-extrabold uppercase tracking-wider text-[#136F6A]">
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
                    className={`border-b border-slate-200 ${
                      selected ? "bg-[#FFF8E7]" : "hover:bg-[#E8F6F5]/50"
                    }`}
                  >
                    <td className="whitespace-nowrap px-2 py-2 font-mono">
                      <button
                        type="button"
                        onClick={() => onSelectDetection(selected ? null : det.id)}
                        className="font-bold text-[#136F6A] underline"
                      >
                        {det.id}
                      </button>
                    </td>
                    <td className="px-2 py-2 font-semibold text-[#0F172A]">
                      {det.class}
                    </td>
                    <td className="px-2 py-2">
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                          DAMAGE_BADGE[det.damage_level]
                        }`}
                      >
                        {det.damage_level}
                      </span>
                    </td>
                    <td className="px-2 py-2 font-mono text-[#334155]">
                      {Math.round(det.confidence * 100)}%
                    </td>
                    <td className="px-2 py-2 font-mono text-[#136F6A]">
                      {det.lat.toFixed(6)}, {det.lon.toFixed(6)}
                    </td>
                    <td className="px-2 py-2 text-[#475569]">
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
