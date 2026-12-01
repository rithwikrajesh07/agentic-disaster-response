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
          className="text-xs font-bold text-[#136F6A] underline hover:text-[#2BA8A2]"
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
        <div className="flex h-44 items-center justify-center rounded-xl border-2 border-dashed border-[#2BA8A2]/35 bg-[#FFF8E7] px-4 text-center text-xs font-medium text-[#475569]">
          Upload a UAV image or click &ldquo;Load sample&rdquo; to preview.
        </div>
      )}

      <div className="mt-3 grid grid-cols-4 gap-1.5 text-center text-[11px]">
        <div className="rounded-xl border border-[#EF6C4A]/40 bg-[#FFF0EC] px-1.5 py-1.5 text-[#9A2B12]">
          <div className="font-mono text-sm font-extrabold">{counts.destroyed}</div>
          <div className="font-semibold">Destroyed</div>
        </div>
        <div className="rounded-xl border border-orange-400/50 bg-orange-50 px-1.5 py-1.5 text-orange-900">
          <div className="font-mono text-sm font-extrabold">{counts.major}</div>
          <div className="font-semibold">Major</div>
        </div>
        <div className="rounded-xl border border-[#E6B800]/60 bg-[#FFF8E7] px-1.5 py-1.5 text-[#7C4D00]">
          <div className="font-mono text-sm font-extrabold">{counts.minor}</div>
          <div className="font-semibold">Minor</div>
        </div>
        <div className="rounded-xl border border-[#27AE60]/40 bg-[#E8F8EF] px-1.5 py-1.5 text-[#145A32]">
          <div className="font-mono text-sm font-extrabold">{counts.none}</div>
          <div className="font-semibold">None</div>
        </div>
      </div>

      {topZone && (
        <div className="mt-3 rounded-xl border border-[#E6B800]/60 bg-[#FFF8E7] p-2.5 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-extrabold text-[#7C4D00]">
              Top Priority #{topZone.rank}
            </span>
            <span className="font-mono font-bold text-[#136F6A]">
              Score {topZone.score}
            </span>
          </div>
          <p className="mt-1 font-medium text-[#0F172A]">{topZone.title}</p>
        </div>
      )}
    </section>
  );
}
