"use client";

import React from "react";
import type { AttributionState } from "@/hooks/useDisasterAnalysis";
import type { AnalyzeResponse } from "@/lib/types";

interface ExportAboutTabProps {
  result: AnalyzeResponse | null;
  attribution: AttributionState;
  onExportGeoJson: () => void;
  onExportCsv: () => void;
}

export default function ExportAboutTab({
  result,
  attribution,
  onExportGeoJson,
  onExportCsv,
}: ExportAboutTabProps) {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <section className="cc-panel p-4 text-xs">
        <h2 className="cc-heading mb-2">Export Georeferenced Detections</h2>
        <p className="mb-3 text-slate-300">
          Files are generated in memory as client-side Blobs (zero server disk writes).
        </p>
        {result ? (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onExportGeoJson}
              className="rounded border border-emerald-400/50 bg-emerald-500/15 px-3.5 py-2 font-semibold text-emerald-200 hover:bg-emerald-500/25"
            >
              Download GeoJSON ({result.detections.length})
            </button>
            <button
              type="button"
              onClick={onExportCsv}
              className="rounded border border-cyan-400/50 bg-cyan-500/15 px-3.5 py-2 font-semibold text-cyan-200 hover:bg-cyan-500/25"
            >
              Download CSV ({result.detections.length})
            </button>
          </div>
        ) : (
          <p className="text-slate-300">Run analysis on the Input tab to enable exports.</p>
        )}
      </section>

      <section className="cc-panel space-y-2 p-4 text-xs text-slate-300">
        <h2 className="cc-heading">About &amp; Data Notices</h2>
        <p>
          <strong className="text-white">Simulated items:</strong> Sample UAV imagery,
          telemetry defaults, response units, facilities, and route lines are
          assumed/simulated for demonstration.
        </p>
        <p>
          <strong className="text-white">Map &amp; Theme:</strong> Map tiles &copy;
          OpenStreetMap contributors. Dashboard uses a dark-navy command theme only.
        </p>
        {(attribution.author || attribution.licence || attribution.captureDate) && (
          <p>
            <strong className="text-white">Imagery attribution:</strong>{" "}
            {attribution.author || "Unknown"} · {attribution.licence || "Unspecified"}
            {attribution.captureDate ? ` · ${attribution.captureDate}` : ""}
          </p>
        )}
      </section>
    </div>
  );
}
