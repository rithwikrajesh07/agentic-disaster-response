"use client";

import React from "react";
import type { RealValidationSummary, SyntheticEvalResult } from "@/lib/georef";

interface ValidationPanelsProps {
  syntheticEval: SyntheticEvalResult;
  realValidation: RealValidationSummary;
  hasImage: boolean;
  pickPointMode: boolean;
  onTogglePickMode: () => void;
  pendingPixel: { px: number; py: number } | null;
  trueLatInput: string;
  onTrueLatChange: (val: string) => void;
  trueLonInput: string;
  onTrueLonChange: (val: string) => void;
  onAddPoint: () => void;
  onClearPoints: () => void;
}

export default function ValidationPanels({
  syntheticEval,
  realValidation,
  hasImage,
  pickPointMode,
  onTogglePickMode,
  pendingPixel,
  trueLatInput,
  onTrueLatChange,
  trueLonInput,
  onTrueLonChange,
  onAddPoint,
  onClearPoints,
}: ValidationPanelsProps) {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <section className="cc-panel p-4 text-xs">
        <div className="flex items-center justify-between gap-2">
          <h3 className="cc-heading">{syntheticEval.label}</h3>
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
          <h3 className="cc-heading">{realValidation.label}</h3>
          <button
            type="button"
            onClick={onTogglePickMode}
            disabled={!hasImage}
            className={`rounded border px-2.5 py-1 font-semibold transition ${
              pickPointMode
                ? "border-cyan-400 bg-cyan-500/25 text-cyan-100"
                : "border-slate-700 bg-slate-950 text-slate-200 hover:border-cyan-400"
            } disabled:opacity-40`}
          >
            {pickPointMode ? "Picking..." : "Pick point on image"}
          </button>
        </div>

        {pendingPixel && (
          <div className="mt-2 flex flex-wrap items-end gap-2 rounded border border-cyan-500/35 bg-cyan-500/10 p-2">
            <span className="font-mono text-cyan-200">
              ({pendingPixel.px}, {pendingPixel.py})
            </span>
            <label className="flex flex-col gap-0.5">
              <span className="sr-only">OSM True Latitude</span>
              <input
                type="text"
                value={trueLatInput}
                onChange={(e) => onTrueLatChange(e.target.value)}
                placeholder="OSM True Lat"
                className="w-28 rounded border border-slate-700 bg-slate-950 px-2 py-1 text-slate-100 placeholder:text-slate-400 placeholder:opacity-100"
              />
            </label>
            <label className="flex flex-col gap-0.5">
              <span className="sr-only">OSM True Longitude</span>
              <input
                type="text"
                value={trueLonInput}
                onChange={(e) => onTrueLonChange(e.target.value)}
                placeholder="OSM True Lon"
                className="w-28 rounded border border-slate-700 bg-slate-950 px-2 py-1 text-slate-100 placeholder:text-slate-400 placeholder:opacity-100"
              />
            </label>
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
              Mean error: {realValidation.meanErrorM} m (target ≤ {realValidation.targetM} m —{" "}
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
            Click &ldquo;Pick point on image&rdquo;, click landmarks, and enter true OSM coordinates.
          </p>
        )}
      </section>
    </div>
  );
}
