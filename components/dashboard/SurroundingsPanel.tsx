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
            <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-[#2BA8A2]/45 bg-[#FFF8E7] px-4 py-4 text-center transition hover:border-[#2BA8A2]">
              <span className="text-xs font-bold text-[#0F172A]">
                Click to upload JPEG / PNG / WebP
              </span>
              <span className="mt-1 text-[11px] font-medium text-[#475569]">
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
              <p className="mt-2 rounded-xl border border-[#E6B800]/60 bg-[#FFF8E7] px-2.5 py-1.5 text-xs font-medium text-[#7C4D00]">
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
                className={`rounded-full border-2 px-3 py-2 font-bold transition ${
                  georefMode === "uav_oblique"
                    ? "border-[#2BA8A2] bg-[#2BA8A2] text-white shadow-[0_4px_14px_rgba(43,168,162,0.3)]"
                    : "border-[#2BA8A2]/30 bg-[#FFF8E7] text-[#334155] hover:border-[#2BA8A2]"
                }`}
              >
                UAV oblique (camera model)
              </button>
              <button
                type="button"
                onClick={() => onModeChange("georeferenced")}
                aria-pressed={georefMode === "georeferenced"}
                className={`rounded-full border-2 px-3 py-2 font-bold transition ${
                  georefMode === "georeferenced"
                    ? "border-[#2BA8A2] bg-[#2BA8A2] text-white shadow-[0_4px_14px_rgba(43,168,162,0.3)]"
                    : "border-[#2BA8A2]/30 bg-[#FFF8E7] text-[#334155] hover:border-[#2BA8A2]"
                }`}
              >
                Georeferenced imagery
              </button>
            </div>
            {(attribution.author || attribution.licence || attribution.captureDate) && (
              <div className="mt-2.5 rounded-xl border border-[#2BA8A2]/25 bg-[#E8F6F5] p-2 text-[11px] text-[#0F172A]">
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
                      className="font-bold text-[#136F6A] underline"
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
                  <span className="font-semibold text-[#334155]">{label}</span>
                  <input
                    type="text"
                    value={boundsForm[key]}
                    onChange={(e) => onUpdateBounds({ ...boundsForm, [key]: e.target.value })}
                    className="flip-input px-2.5 py-1.5 font-mono"
                  />
                </label>
              ))}
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-[#334155]">Author</span>
                <input
                  type="text"
                  value={attribution.author}
                  onChange={(e) => onUpdateAttribution({ ...attribution, author: e.target.value })}
                  placeholder="Author"
                  className="flip-input px-2.5 py-1.5"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-[#334155]">Licence</span>
                <input
                  type="text"
                  value={attribution.licence}
                  onChange={(e) => onUpdateAttribution({ ...attribution, licence: e.target.value })}
                  placeholder="CC BY 4.0"
                  className="flip-input px-2.5 py-1.5"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-[#334155]">Capture Date</span>
                <input
                  type="text"
                  value={attribution.captureDate}
                  onChange={(e) =>
                    onUpdateAttribution({ ...attribution, captureDate: e.target.value })
                  }
                  placeholder="YYYY-MM-DD"
                  className="flip-input px-2.5 py-1.5"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-[#334155]">Source URL</span>
                <input
                  type="text"
                  value={attribution.sourceUrl}
                  onChange={(e) =>
                    onUpdateAttribution({ ...attribution, sourceUrl: e.target.value })
                  }
                  placeholder="https://openaerialmap.org/..."
                  className="flip-input px-2.5 py-1.5"
                />
              </label>
            </div>
          </>
        ) : (
          <>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="cc-heading">3. UAV Telemetry Metadata</h2>
              <span className="text-[11px] font-medium text-[#475569]">
                Empty fields use labeled defaults
              </span>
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
                  <span className="font-semibold text-[#334155]">{label}</span>
                  <input
                    type="text"
                    value={form[key]}
                    onChange={(e) => onUpdateField(key, e.target.value)}
                    placeholder={placeholder}
                    className="flip-input px-2.5 py-1.5 font-mono"
                  />
                </label>
              ))}
              <label className="col-span-2 flex flex-col gap-1">
                <span className="font-semibold text-[#334155]">Timestamp (ISO)</span>
                <input
                  type="text"
                  value={form.timestamp}
                  onChange={(e) => onUpdateField("timestamp", e.target.value)}
                  placeholder={DEFAULT_UAV_METADATA.timestamp}
                  className="flip-input px-2.5 py-1.5 font-mono"
                />
              </label>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
