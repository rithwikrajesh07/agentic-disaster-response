"use client";

import React from "react";
import DetectionCanvas from "@/components/DetectionCanvas";
import DetectionsTable from "@/components/dashboard/DetectionsTable";
import type { AnalyzeResponse } from "@/lib/types";
import EmptyAnalysisState from "./EmptyAnalysisState";

interface DetectionsTabProps {
  headingRef: React.RefObject<HTMLHeadingElement | null>;
  imageDataUrl: string;
  imageSize: { w: number; h: number };
  result: AnalyzeResponse | null;
  selectedDetId: string | null;
  onSelectDetection: (id: string | null) => void;
  onExportGeoJson: () => void;
  onExportCsv: () => void;
  onGoToInput: () => void;
}

export default function DetectionsTab({
  headingRef,
  imageDataUrl,
  imageSize,
  result,
  selectedDetId,
  onSelectDetection,
  onExportGeoJson,
  onExportCsv,
  onGoToInput,
}: DetectionsTabProps) {
  if (!result) {
    return (
      <EmptyAnalysisState
        title="No Detections Yet"
        description="Upload a UAV image or load the sample on the Input tab, then run Analyze Imagery."
        onGoToInput={onGoToInput}
      />
    );
  }

  return (
    <div className="space-y-4">
      <section className="cc-panel p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 ref={headingRef} tabIndex={-1} className="cc-heading">
            Detections ({result.detections.length})
          </h2>
          <div className="flex gap-3 text-[11px] text-slate-200">
            <span>● none</span>
            <span>● minor</span>
            <span>● major</span>
            <span>● destroyed</span>
          </div>
        </div>
        <p className="mb-3 text-xs text-slate-200">{result.scene_summary}</p>
        <DetectionCanvas
          imageSrc={imageDataUrl}
          imageWidth={imageSize.w}
          imageHeight={imageSize.h}
          detections={result.detections}
          selectedId={selectedDetId}
          onSelectDetection={onSelectDetection}
        />
      </section>

      <DetectionsTable
        detections={result.detections}
        selectedId={selectedDetId}
        onSelectDetection={onSelectDetection}
        onExportGeoJson={onExportGeoJson}
        onExportCsv={onExportCsv}
      />
    </div>
  );
}
