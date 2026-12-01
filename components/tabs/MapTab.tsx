"use client";

import React from "react";
import DisasterMap from "@/components/DisasterMap";
import type { PriorityZone, SimulatedResource } from "@/components/dashboard/types";
import type { GeoBounds, GeorefMode } from "@/lib/georef";
import type { AnalyzeResponse } from "@/lib/types";
import EmptyAnalysisState from "./EmptyAnalysisState";

interface MapTabProps {
  isActive: boolean;
  coords: { lat: number; lon: number; alt: number };
  georefMode: GeorefMode;
  bounds?: GeoBounds;
  result: AnalyzeResponse | null;
  selectedDetId: string | null;
  onSelectDetection: (id: string | null) => void;
  zones: PriorityZone[];
  resources: SimulatedResource[];
  onGoToInput: () => void;
}

export default function MapTab({
  isActive,
  coords,
  georefMode,
  bounds,
  result,
  selectedDetId,
  onSelectDetection,
  zones,
  resources,
  onGoToInput,
}: MapTabProps) {
  return (
    <div className="space-y-4">
      {!result && (
        <EmptyAnalysisState
          title="Map Ready — Awaiting Analysis"
          description="Run analysis on the Input tab to plot georeferenced detections, priority zones, and simulated routes."
          onGoToInput={onGoToInput}
        />
      )}

      <section
        aria-label="Tactical map"
        hidden={!result}
        className="cc-panel p-3"
      >
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h2 className="cc-heading">Tactical Map</h2>
          <span className="font-mono text-xs text-slate-300">
            {coords.lat.toFixed(5)}, {coords.lon.toFixed(5)}
          </span>
        </div>
        <DisasterMap
          isActive={isActive && Boolean(result)}
          lat={coords.lat}
          lon={coords.lon}
          altitudeM={coords.alt}
          detections={result?.detections ?? []}
          selectedId={selectedDetId}
          onSelectDetection={onSelectDetection}
          bounds={georefMode === "georeferenced" ? bounds : undefined}
          zones={zones}
          resources={resources}
        />
        <p className="mt-1.5 text-xs text-slate-300">
          {georefMode === "georeferenced"
            ? "Imagery bounds shown; facilities & routes are assumed/simulated."
            : "UAV coordinates, facilities & routes are assumed/simulated."}
        </p>
      </section>
    </div>
  );
}
