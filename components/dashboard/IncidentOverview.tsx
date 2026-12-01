"use client";

import React from "react";
import DetectionCanvas, { CanvasPin } from "@/components/DetectionCanvas";
import type { GeoreferencedDetection } from "@/lib/georef";
import type { DamageLevel } from "@/lib/types";
import { PriorityZone } from "./types";

interface IncidentOverviewProps {
  imageDataUrl: string;
  imageWidth: number;
  imageHeight: number;
  detections: GeoreferencedDetection[];
  selectedDetId: string | null;
  onSelectDetection: (id: string | null) => void;
  topZone?: PriorityZone;
  onOpenDetectionsTable: () => void;
  pickPointMode?: boolean;
  onPickPoint?: (px: number, py: number) => void;
  validationPins?: CanvasPin[];
}

const LEVELS: DamageLevel[] = ["destroyed", "major", "minor", "none"];

export default function IncidentOverview({
  imageDataUrl,
  imageWidth,
  imageHeight,
  detections,
  selectedDetId,
  onSelectDetection,
  topZone,
  onOpenDetectionsTable,
  pickPointMode,
  onPickPoint,
  validationPins,
}: IncidentOverviewProps) {
  const counts = LEVELS.reduce<Record<DamageLevel, number>>(
    (acc, lvl) => {
      acc[lvl] = detections.filter((d) => d.damage_level === lvl).length;
      return acc;
    },
    { destroyed: 0, major: 0, minor: 0, none: 0 }
  );

  return (
    <section aria-label="Incident overview" className="cc-panel p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="cc-heading">Incident overview</h2>
        <button
          type="button"
          onClick={onOpenDetectionsTable}
          className="text-xs font-semibold text-cyan-300 underline hover:text-cyan-200"
        >
          Detections table ({detections.length})
        </button>
      </div>

      {imageDataUrl ? (
        <DetectionCanvas
          imageSrc={imageDataUrl}
          imageWidth={imageWidth}
          imageHeight={imageHeight}
          detections={detections}
          selectedId={selectedDetId}
          onSelectDetection={onSelectDetection}
          pickPointMode={pickPointMode}
          onPickPoint={onPickPoint}
          validationPins={validationPins}
        />
      ) : (
        <div className="flex h-44 items-center justify-center rounded border border-slate-700 bg-slate-950/70 px-4 text-center text-xs text-slate-300">
          Upload a UAV image or click &ldquo;Load sample&rdquo; to preview.
        </div>
      )}

      <div className="mt-3 grid grid-cols-4 gap-1.5 text-center text-[11px]">
        <div className="rounded border border-red-500/40 bg-red-500/15 px-1.5 py-1.5 text-red-200">
          <div className="font-mono text-sm font-bold">{counts.destroyed}</div>
          <div>Destroyed</div>
        </div>
        <div className="rounded border border-orange-500/40 bg-orange-500/15 px-1.5 py-1.5 text-orange-200">
          <div className="font-mono text-sm font-bold">{counts.major}</div>
          <div>Major</div>
        </div>
        <div className="rounded border border-yellow-500/40 bg-yellow-500/15 px-1.5 py-1.5 text-yellow-200">
          <div className="font-mono text-sm font-bold">{counts.minor}</div>
          <div>Minor</div>
        </div>
        <div className="rounded border border-emerald-500/40 bg-emerald-500/15 px-1.5 py-1.5 text-emerald-200">
          <div className="font-mono text-sm font-bold">{counts.none}</div>
          <div>None</div>
        </div>
      </div>

      {topZone && (
        <div className="mt-3 rounded border border-cyan-500/30 bg-slate-950/70 p-2.5 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-cyan-200">
              Top Priority #{topZone.rank}
            </span>
            <span className="font-mono text-cyan-300">Score {topZone.score}</span>
          </div>
          <p className="mt-1 text-slate-200">{topZone.title}</p>
        </div>
      )}
    </section>
  );
}
