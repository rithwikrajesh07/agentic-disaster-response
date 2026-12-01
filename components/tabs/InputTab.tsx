"use client";

import React from "react";
import type { GeorefMode } from "@/lib/georef";
import type {
  AttributionState,
  BoundsFormState,
  MetadataFormState,
} from "@/hooks/useDisasterAnalysis";
import MetadataFields from "./MetadataFields";

interface InputTabProps {
  imageDataUrl: string;
  imageSize: { w: number; h: number };
  sampleLabel: string | null;
  georefMode: GeorefMode;
  onModeChange: (mode: GeorefMode) => void;
  form: MetadataFormState;
  onUpdateField: (key: keyof MetadataFormState, value: string) => void;
  boundsForm: BoundsFormState;
  onUpdateBounds: (next: BoundsFormState) => void;
  attribution: AttributionState;
  onUpdateAttribution: (next: AttributionState) => void;
  loading: boolean;
  onFileSelected: (file: File) => void;
  onLoadSample: () => void;
  onAnalyze: () => void;
}

export default function InputTab({
  imageDataUrl,
  imageSize,
  sampleLabel,
  georefMode,
  onModeChange,
  form,
  onUpdateField,
  boundsForm,
  onUpdateBounds,
  attribution,
  onUpdateAttribution,
  loading,
  onFileSelected,
  onLoadSample,
  onAnalyze,
}: InputTabProps) {
  return (
    <div className="space-y-4">
      <section aria-label="Image upload and mode" className="cc-panel p-4">
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <h2 className="cc-heading mb-2">1. UAV / Satellite Image</h2>
            <label className="flex cursor-pointer flex-col items-center justify-center rounded border border-dashed border-cyan-500/40 bg-slate-950/70 px-4 py-4 text-center transition hover:border-cyan-400">
              <span className="text-xs font-semibold text-slate-100">
                Click to upload JPEG / PNG / WebP
              </span>
              <span className="mt-1 text-[11px] text-slate-300">
                Auto-resized client-side to max 1600px JPEG
              </span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file) onFileSelected(file);
                }}
                className="hidden"
              />
            </label>
            {sampleLabel && (
              <p className="mt-2 rounded border border-amber-400/40 bg-amber-500/15 px-2.5 py-1.5 text-xs text-amber-200">
                ⚠ AI-generated / simulated sample image, not real disaster footage.
                <br />
                {sampleLabel}
              </p>
            )}
          </div>

          <div className="flex flex-col justify-between gap-3">
            <div>
              <h2 className="cc-heading mb-2">2. Georeferencing Mode</h2>
              <div className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => onModeChange("uav_oblique")}
                  aria-pressed={georefMode === "uav_oblique"}
                  className={`rounded border px-3 py-2 font-semibold transition ${
                    georefMode === "uav_oblique"
                      ? "border-cyan-400 bg-cyan-500/25 text-cyan-100"
                      : "border-slate-700 bg-slate-950 text-slate-300 hover:border-cyan-500/40"
                  }`}
                >
                  UAV oblique (camera model)
                </button>
                <button
                  type="button"
                  onClick={() => onModeChange("georeferenced")}
                  aria-pressed={georefMode === "georeferenced"}
                  className={`rounded border px-3 py-2 font-semibold transition ${
                    georefMode === "georeferenced"
                      ? "border-cyan-400 bg-cyan-500/25 text-cyan-100"
                      : "border-slate-700 bg-slate-950 text-slate-300 hover:border-cyan-500/40"
                  }`}
                >
                  Georeferenced imagery
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={onLoadSample}
                className="rounded border border-cyan-400/50 bg-cyan-500/15 px-3.5 py-2 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25"
              >
                Load sample
              </button>
              <button
                type="button"
                onClick={onAnalyze}
                disabled={loading || !imageDataUrl}
                className="rounded bg-cyan-400 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-cyan-300 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {loading ? "Analyzing imagery..." : "Analyze Imagery"}
              </button>
            </div>
          </div>
        </div>
      </section>

      <MetadataFields
        georefMode={georefMode}
        form={form}
        imageSize={imageSize}
        onUpdateField={onUpdateField}
        boundsForm={boundsForm}
        onUpdateBounds={onUpdateBounds}
        attribution={attribution}
        onUpdateAttribution={onUpdateAttribution}
      />
    </div>
  );
}
