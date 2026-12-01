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
            className={`rounded-full border px-2.5 py-0.5 font-extrabold ${
              syntheticEval.passesTarget
                ? "border-[#27AE60]/40 bg-[#E8F8EF] text-[#145A32]"
                : "border-[#EF6C4A]/50 bg-[#FFF0EC] text-[#9A2B12]"
            }`}
          >
            {syntheticEval.passesTarget ? "PASS ≤ 10m" : "FAIL > 10m"}
          </span>
        </div>
        <p className="mt-2 text-[#475569]">
          Pinhole camera model ({syntheticEval.numPoints} synthetic points, GNSS σ=
          {syntheticEval.gnssNoiseM}m, attitude σ={syntheticEval.attitudeNoiseDeg}°).
        </p>
        <p className="mt-1 font-mono text-sm font-bold text-[#136F6A]">
          Mean error: {syntheticEval.meanErrorM} m (max {syntheticEval.maxErrorM} m)
        </p>
      </section>

      <section className="cc-panel cc-panel-gold p-4 text-xs">
        <div className="flex items-center justify-between gap-2">
          <h3 className="cc-heading">{realValidation.label}</h3>
          <button
            type="button"
            onClick={onTogglePickMode}
            disabled={!hasImage}
            className={`rounded-full px-3 py-1 font-bold transition disabled:opacity-40 ${
              pickPointMode ? "flip-btn-coral" : "flip-btn-teal"
            }`}
          >
            {pickPointMode ? "Picking..." : "Pick point on image"}
          </button>
        </div>

        {pendingPixel && (
          <div className="mt-2 flex flex-wrap items-end gap-2 rounded-xl border border-[#2BA8A2]/35 bg-[#E8F6F5] p-2">
            <span className="font-mono font-bold text-[#136F6A]">
              ({pendingPixel.px}, {pendingPixel.py})
            </span>
            <label className="flex flex-col gap-0.5">
              <span className="sr-only">OSM True Latitude</span>
              <input
                type="text"
                value={trueLatInput}
                onChange={(e) => onTrueLatChange(e.target.value)}
                placeholder="OSM True Lat"
                className="flip-input w-28 px-2 py-1"
              />
            </label>
            <label className="flex flex-col gap-0.5">
              <span className="sr-only">OSM True Longitude</span>
              <input
                type="text"
                value={trueLonInput}
                onChange={(e) => onTrueLonChange(e.target.value)}
                placeholder="OSM True Lon"
                className="flip-input w-28 px-2 py-1"
              />
            </label>
            <button
              type="button"
              onClick={onAddPoint}
              className="flip-btn-gold px-3 py-1 text-xs"
            >
              Add
            </button>
          </div>
        )}

        {realValidation.count > 0 ? (
          <div className="mt-2 space-y-1">
            <p className="font-mono text-sm font-bold text-[#136F6A]">
              Mean error: {realValidation.meanErrorM} m (target ≤ {realValidation.targetM} m —{" "}
              {realValidation.passesTarget ? "PASS" : "ABOVE TARGET"})
            </p>
            <button
              type="button"
              onClick={onClearPoints}
              className="font-bold text-[#136F6A] underline hover:text-[#2BA8A2]"
            >
              Clear points
            </button>
          </div>
        ) : (
          <p className="mt-2 text-[#475569]">
            Click &ldquo;Pick point on image&rdquo;, click landmarks, and enter true OSM coordinates.
          </p>
        )}
      </section>
    </div>
  );
}
