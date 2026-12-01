"use client";

import React from "react";
import type { GeorefMode } from "@/lib/georef";
import { DEFAULT_UAV_METADATA } from "@/lib/types";
import type {
  AttributionState,
  BoundsFormState,
  MetadataFormState,
} from "@/hooks/useDisasterAnalysis";

interface MetadataFieldsProps {
  georefMode: GeorefMode;
  form: MetadataFormState;
  imageSize: { w: number; h: number };
  onUpdateField: (key: keyof MetadataFormState, value: string) => void;
  boundsForm: BoundsFormState;
  onUpdateBounds: (next: BoundsFormState) => void;
  attribution: AttributionState;
  onUpdateAttribution: (next: AttributionState) => void;
}

export default function MetadataFields({
  georefMode,
  form,
  imageSize,
  onUpdateField,
  boundsForm,
  onUpdateBounds,
  attribution,
  onUpdateAttribution,
}: MetadataFieldsProps) {
  if (georefMode === "georeferenced") {
    return (
      <section aria-label="Imagery bounds and attribution" className="cc-panel p-4">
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
              onChange={(e) =>
                onUpdateAttribution({ ...attribution, author: e.target.value })
              }
              placeholder="Author"
              className="rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-slate-100 placeholder:text-slate-400 placeholder:opacity-100"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-slate-300">Licence</span>
            <input
              type="text"
              value={attribution.licence}
              onChange={(e) =>
                onUpdateAttribution({ ...attribution, licence: e.target.value })
              }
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
      </section>
    );
  }

  return (
    <section aria-label="UAV telemetry metadata" className="cc-panel p-4">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="cc-heading">3. UAV Telemetry Metadata</h2>
        <span className="text-[11px] text-slate-300">Empty fields use defaults</span>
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
    </section>
  );
}
