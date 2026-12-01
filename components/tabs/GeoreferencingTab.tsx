"use client";

import React from "react";
import DetectionCanvas, { CanvasPin } from "@/components/DetectionCanvas";
import type { RealValidationSummary, SyntheticEvalResult } from "@/lib/georef";
import type { AnalyzeResponse } from "@/lib/types";
import EmptyAnalysisState from "./EmptyAnalysisState";

interface GeoreferencingTabProps {
  result: AnalyzeResponse | null;
  imageDataUrl: string;
  imageSize: { w: number; h: number };
  syntheticEval: SyntheticEvalResult;
  realValidation: RealValidationSummary;
  pickPointMode: boolean;
  onTogglePickMode: () => void;
  pendingPixel: { px: number; py: number } | null;
  onPickPoint: (px: number, py: number) => void;
  validationPins: CanvasPin[];
  trueLatInput: string;
  onTrueLatChange: (val: string) => void;
  trueLonInput: string;
  onTrueLonChange: (val: string) => void;
  onAddPoint: () => void;
  onClearPoints: () => void;
  onGoToInput: () => void;
}

export default function GeoreferencingTab({
  result,
  imageDataUrl,
  imageSize,
  syntheticEval,
  realValidation,
  pickPointMode,
  onTogglePickMode,
  pendingPixel,
  onPickPoint,
  validationPins,
  trueLatInput,
  onTrueLatChange,
  trueLonInput,
  onTrueLonChange,
  onAddPoint,
  onClearPoints,
  onGoToInput,
}: GeoreferencingTabProps) {
  if (!result) {
    return (
      <EmptyAnalysisState
        title="Georeferencing Validation Pending"
        description="Run imagery analysis on the Input tab to review synthetic camera error and validate reference points."
        onGoToInput={onGoToInput}
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-2">
        <section className="cc-panel p-4 text-xs">
          <div className="flex items-center justify-between gap-2">
            <h2 className="cc-heading">{syntheticEval.label}</h2>
            <span
              className={`rounded border px-2 py-0.5 font-semibold ${
                syntheticEval.passesTarget
                  ? "border-emerald-500/40 bg-emerald-500/20 text-emerald-200"
                  : "border-red-500/40 bg-red-500/20 text-red-200"
              }`}
            >
              {syntheticEval.passesTarget ? "PASS ≤ 10m" : "FAIL > 10m"}
            </span>
          </div>
          <p className="mt-2 text-slate-300">
            Pinhole camera model ({syntheticEval.numPoints} synthetic points, GNSS σ=
            {syntheticEval.gnssNoiseM}m, attitude σ={syntheticEval.attitudeNoiseDeg}°).
          </p>
          <p className="mt-1 font-mono text-sm text-cyan-300">
            Mean error: {syntheticEval.meanErrorM} m (max {syntheticEval.maxErrorM} m)
          </p>
        </section>

        <section className="cc-panel p-4 text-xs">
          <div className="flex items-center justify-between gap-2">
            <h2 className="cc-heading">{realValidation.label}</h2>
            <button
              type="button"
              onClick={onTogglePickMode}
              className={`rounded border px-2.5 py-1 font-semibold transition ${
                pickPointMode
                  ? "border-cyan-400 bg-cyan-500/25 text-cyan-100"
                  : "border-slate-700 bg-slate-950 text-slate-200 hover:border-cyan-400"
              }`}
            >
              {pickPointMode ? "Picking..." : "Pick point on image"}
            </button>
          </div>
          {pendingPixel && (
            <div className="mt-2 flex flex-wrap items-end gap-2 rounded border border-cyan-500/35 bg-cyan-500/10 p-2">
              <span className="font-mono text-cyan-200">
                ({pendingPixel.px}, {pendingPixel.py})
              </span>
              <input
                type="text"
                aria-label="OSM True Latitude"
                value={trueLatInput}
                onChange={(e) => onTrueLatChange(e.target.value)}
                placeholder="OSM True Lat"
                className="w-28 rounded border border-slate-700 bg-slate-950 px-2 py-1 text-slate-100 placeholder:text-slate-400 placeholder:opacity-100"
              />
              <input
                type="text"
                aria-label="OSM True Longitude"
                value={trueLonInput}
                onChange={(e) => onTrueLonChange(e.target.value)}
                placeholder="OSM True Lon"
                className="w-28 rounded border border-slate-700 bg-slate-950 px-2 py-1 text-slate-100 placeholder:text-slate-400 placeholder:opacity-100"
              />
              <button
                type="button"
                onClick={onAddPoint}
                className="rounded bg-cyan-400 px-2.5 py-1 font-bold text-slate-950"
              >
                Add
              </button>
            </div>
          )}
          {realValidation.count > 0 ? (
            <div className="mt-2 space-y-1">
              <p className="font-mono text-sm text-cyan-300">
                Mean error: {realValidation.meanErrorM} m (target ≤{" "}
                {realValidation.targetM} m —{" "}
                {realValidation.passesTarget ? "PASS" : "ABOVE TARGET"})
              </p>
              <button
                type="button"
                onClick={onClearPoints}
                className="text-slate-300 underline hover:text-white"
              >
                Clear points
              </button>
            </div>
          ) : (
            <p className="mt-2 text-slate-300">
              Toggle picking, click landmarks below, and enter true OSM coordinates.
            </p>
          )}
        </section>
      </div>

      <section className="cc-panel p-4">
        <DetectionCanvas
          imageSrc={imageDataUrl}
          imageWidth={imageSize.w}
          imageHeight={imageSize.h}
          detections={result.detections}
          pickPointMode={pickPointMode}
          onPickPoint={onPickPoint}
          validationPins={validationPins}
        />
      </section>
    </div>
  );
}
