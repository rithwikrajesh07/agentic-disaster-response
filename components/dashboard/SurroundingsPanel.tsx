"use client";

import React from "react";
import type { GeorefMode } from "@/lib/georef";
import { DEFAULT_UAV_METADATA } from "@/lib/types";
import type {
  AttributionState,
  BoundsFormState,
  MetadataFormState,
} from "@/hooks/useCommandState";

interface SurroundingsPanelProps {
  sampleLabel: string | null;
  georefMode: GeorefMode;
  onModeChange: (mode: GeorefMode) => void;
  form: MetadataFormState;
  imageSize: { w: number; h: number };
  onUpdateField: (key: keyof MetadataFormState, value: string) => void;
  boundsForm: BoundsFormState;
  onUpdateBounds: (next: BoundsFormState) => void;
  attribution: AttributionState;
  onUpdateAttribution: (next: AttributionState) => void;
  onFileSelected: (file: File) => void;
}

export default function SurroundingsPanel({
  sampleLabel,
  georefMode,
  onModeChange,
  form,
  imageSize,
  onUpdateField,
  boundsForm,
  onUpdateBounds,
  attribution,
  onUpdateAttribution,
  onFileSelected,
}: SurroundingsPanelProps) {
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
            {(attribution.author || attribution.licence || attribution.captureDate) && (
              <div className="mt-2.5 rounded border border-cyan-500/25 bg-slate-950/70 p-2 text-[11px] text-slate-200">
                <strong>Attribution:</strong> {attribution.author || "Unknown"} ·{" "}
                {attribution.licence || "Unspecified"}
                {attribution.captureDate ? ` · ${attribution.captureDate}` : ""}
                {/^https?:\/\//i.test(attribution.sourceUrl) && (
                  <>
                    {" · "}
                    <a
                      href={attribution.sourceUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-cyan-300 underline"
                    >
                      Source
                    </a>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </section>

      <section aria-label="Telemetry or bounds inputs" className="cc-panel p-4">
        {georefMode === "georeferenced" ? (
          <>
            <h2 className="cc-heading mb-3">3. Imagery Bounds (WGS84) &amp; Attribution</h2>
            <div className="grid grid-cols-2 gap-2.5 text-xs sm:grid-cols-4">
              {(
                [
                  ["west", "West (min lon)"],
                  ["south", "South (min lat)"],
                  ["east", "East (max lon)"],
                  ["north", "North (max lat)"],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className="flex flex-col gap-1">
                  <span className="text-slate-300">{label}</span>
                  <input
                    type="text"
                    value={boundsForm[key]}
                    onChange={(e) => onUpdateBounds({ ...boundsForm, [key]: e.target.value })}
                    className="rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-slate-100 placeholder:text-slate-400 placeholder:opacity-100"
                  />
                </label>
              ))}
              <label className="flex flex-col gap-1">
                <span className="text-slate-300">Author</span>
                <input
                  type="text"
                  value={attribution.author}
                  onChange={(e) => onUpdateAttribution({ ...attribution, author: e.target.value })}
                  placeholder="Author"
                  className="rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-slate-100 placeholder:text-slate-400 placeholder:opacity-100"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-slate-300">Licence</span>
                <input
                  type="text"
                  value={attribution.licence}
                  onChange={(e) => onUpdateAttribution({ ...attribution, licence: e.target.value })}
                  placeholder="CC BY 4.0"
                  className="rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-slate-100 placeholder:text-slate-400 placeholder:opacity-100"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-slate-300">Capture Date</span>
                <input
                  type="text"
                  value={attribution.captureDate}
                  onChange={(e) =>
                    onUpdateAttribution({ ...attribution, captureDate: e.target.value })
                  }
                  placeholder="YYYY-MM-DD"
                  className="rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-slate-100 placeholder:text-slate-400 placeholder:opacity-100"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-slate-300">Source URL</span>
                <input
                  type="text"
                  value={attribution.sourceUrl}
                  onChange={(e) =>
                    onUpdateAttribution({ ...attribution, sourceUrl: e.target.value })
                  }
                  placeholder="https://openaerialmap.org/..."
                  className="rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-slate-100 placeholder:text-slate-400 placeholder:opacity-100"
                />
              </label>
            </div>
          </>
        ) : (
          <>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="cc-heading">3. UAV Telemetry Metadata</h2>
              <span className="text-[11px] text-slate-300">Empty fields use labeled defaults</span>
            </div>
            <div className="grid grid-cols-2 gap-2.5 text-xs sm:grid-cols-4">
              {(
                [
                  ["lat", "Latitude", String(DEFAULT_UAV_METADATA.lat)],
                  ["lon", "Longitude", String(DEFAULT_UAV_METADATA.lon)],
                  ["altitude_m", "Altitude (m)", String(DEFAULT_UAV_METADATA.altitude_m)],
                  ["yaw_deg", "Yaw (deg)", String(DEFAULT_UAV_METADATA.yaw_deg)],
                  ["pitch_deg", "Pitch (deg)", String(DEFAULT_UAV_METADATA.pitch_deg)],
                  ["roll_deg", "Roll (deg)", String(DEFAULT_UAV_METADATA.roll_deg)],
                  ["fov_deg", "FOV (deg)", String(DEFAULT_UAV_METADATA.fov_deg)],
                  ["focal_length_px", "Focal (px, opt)", "auto from FOV"],
                  ["image_w", "Width (px)", String(imageSize.w)],
                  ["image_h", "Height (px)", String(imageSize.h)],
                ] as const
              ).map(([key, label, placeholder]) => (
                <label key={key} className="flex flex-col gap-1">
                  <span className="text-slate-300">{label}</span>
                  <input
                    type="text"
                    value={form[key]}
                    onChange={(e) => onUpdateField(key, e.target.value)}
                    placeholder={placeholder}
                    className="rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-slate-100 placeholder:text-slate-400 placeholder:opacity-100"
                  />
                </label>
              ))}
              <label className="col-span-2 flex flex-col gap-1">
                <span className="text-slate-300">Timestamp (ISO)</span>
                <input
                  type="text"
                  value={form.timestamp}
                  onChange={(e) => onUpdateField("timestamp", e.target.value)}
                  placeholder={DEFAULT_UAV_METADATA.timestamp}
                  className="rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-slate-100 placeholder:text-slate-400 placeholder:opacity-100"
                />
              </label>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
