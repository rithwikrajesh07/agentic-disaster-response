"use client";

import React, { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import DetectionCanvas, { CanvasPin } from "@/components/DetectionCanvas";
import {
  evaluateGeoref,
  evaluateRealPoints,
  GeoBounds,
  GeorefMode,
  RealValidationPointInput,
  toCsv,
  toGeoJson,
} from "@/lib/georef";
import { resizeImageToJpeg } from "@/lib/image-utils";
import {
  AnalyzeResponse,
  DEFAULT_UAV_METADATA,
  DamageLevel,
  UavMetadata,
} from "@/lib/types";
import sampleMetadata from "@/data/sample-metadata.json";

const DisasterMap = dynamic(() => import("@/components/DisasterMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[320px] w-full items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-sm text-slate-400 sm:h-[420px]">
      Loading Leaflet map...
    </div>
  ),
});

const DAMAGE_BADGE: Record<DamageLevel, string> = {
  none: "bg-emerald-500/20 text-emerald-300 border-emerald-500/40",
  minor: "bg-yellow-500/20 text-yellow-300 border-yellow-500/40",
  major: "bg-orange-500/20 text-orange-300 border-orange-500/40",
  destroyed: "bg-red-500/20 text-red-300 border-red-500/40",
};

interface MetadataFormState {
  lat: string;
  lon: string;
  altitude_m: string;
  yaw_deg: string;
  pitch_deg: string;
  roll_deg: string;
  fov_deg: string;
  focal_length_px: string;
  image_w: string;
  image_h: string;
  timestamp: string;
}

const EMPTY_FORM: MetadataFormState = {
  lat: "",
  lon: "",
  altitude_m: "",
  yaw_deg: "",
  pitch_deg: "",
  roll_deg: "",
  fov_deg: "",
  focal_length_px: "",
  image_w: "",
  image_h: "",
  timestamp: "",
};

interface BoundsFormState {
  west: string;
  south: string;
  east: string;
  north: string;
}

interface AttributionState {
  title: string;
  author: string;
  licence: string;
  sourceUrl: string;
  captureDate: string;
}

function formToPartialMetadata(form: MetadataFormState): Partial<UavMetadata> {
  const num = (v: string) => {
    const trimmed = v.trim();
    if (!trimmed) return undefined;
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : undefined;
  };
  return {
    lat: num(form.lat),
    lon: num(form.lon),
    altitude_m: num(form.altitude_m),
    yaw_deg: num(form.yaw_deg),
    pitch_deg: num(form.pitch_deg),
    roll_deg: num(form.roll_deg),
    fov_deg: num(form.fov_deg),
    focal_length_px: num(form.focal_length_px),
    image_w: num(form.image_w),
    image_h: num(form.image_h),
    timestamp: form.timestamp.trim() || undefined,
  };
}

function parseBoundsForm(b: BoundsFormState): GeoBounds | undefined {
  const west = Number(b.west);
  const south = Number(b.south);
  const east = Number(b.east);
  const north = Number(b.north);
  if (
    b.west.trim() &&
    b.south.trim() &&
    b.east.trim() &&
    b.north.trim() &&
    [west, south, east, north].every(Number.isFinite) &&
    east > west &&
    north > south
  ) {
    return { west, south, east, north };
  }
  return undefined;
}

function downloadBlob(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function HomePage() {
  const [imageDataUrl, setImageDataUrl] = useState<string>("");
  const [imageSize, setImageSize] = useState<{ w: number; h: number }>({
    w: DEFAULT_UAV_METADATA.image_w,
    h: DEFAULT_UAV_METADATA.image_h,
  });
  const [georefMode, setGeorefMode] = useState<GeorefMode>("uav_oblique");
  const [form, setForm] = useState<MetadataFormState>(EMPTY_FORM);
  const [boundsForm, setBoundsForm] = useState<BoundsFormState>({
    west: "80.2685",
    south: "13.0810",
    east: "80.2725",
    north: "13.0845",
  });
  const [attribution, setAttribution] = useState<AttributionState>({
    title: "",
    author: "",
    licence: "",
    sourceUrl: "",
    captureDate: "",
  });
  const [sampleLabel, setSampleLabel] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AnalyzeResponse | null>(null);
  const [selectedDetId, setSelectedDetId] = useState<string | null>(null);

  // Real-imagery validation state
  const [pickPointMode, setPickPointMode] = useState(false);
  const [pendingPixel, setPendingPixel] = useState<{ px: number; py: number } | null>(
    null
  );
  const [trueLatInput, setTrueLatInput] = useState("");
  const [trueLonInput, setTrueLonInput] = useState("");
  const [validationPoints, setValidationPoints] = useState<RealValidationPointInput[]>(
    []
  );

  const parsedBounds = useMemo(() => parseBoundsForm(boundsForm), [boundsForm]);

  const effectiveMetadata: UavMetadata = useMemo(() => {
    const partial = formToPartialMetadata(form);
    return {
      lat: partial.lat ?? result?.metadata.lat ?? DEFAULT_UAV_METADATA.lat,
      lon: partial.lon ?? result?.metadata.lon ?? DEFAULT_UAV_METADATA.lon,
      altitude_m:
        partial.altitude_m ??
        result?.metadata.altitude_m ??
        DEFAULT_UAV_METADATA.altitude_m,
      yaw_deg: partial.yaw_deg ?? DEFAULT_UAV_METADATA.yaw_deg,
      pitch_deg: partial.pitch_deg ?? DEFAULT_UAV_METADATA.pitch_deg,
      roll_deg: partial.roll_deg ?? DEFAULT_UAV_METADATA.roll_deg,
      fov_deg: partial.fov_deg ?? DEFAULT_UAV_METADATA.fov_deg,
      focal_length_px: partial.focal_length_px,
      image_w: partial.image_w ?? imageSize.w,
      image_h: partial.image_h ?? imageSize.h,
      timestamp: partial.timestamp ?? DEFAULT_UAV_METADATA.timestamp,
    };
  }, [form, result, imageSize]);

  const effectiveCoords = useMemo(() => {
    if (georefMode === "georeferenced" && parsedBounds) {
      return {
        lat: (parsedBounds.south + parsedBounds.north) / 2,
        lon: (parsedBounds.west + parsedBounds.east) / 2,
        alt: effectiveMetadata.altitude_m,
      };
    }
    return {
      lat: effectiveMetadata.lat,
      lon: effectiveMetadata.lon,
      alt: effectiveMetadata.altitude_m,
    };
  }, [georefMode, parsedBounds, effectiveMetadata]);

  const syntheticEval = useMemo(
    () => result?.synthetic_eval ?? evaluateGeoref(effectiveMetadata),
    [result, effectiveMetadata]
  );

  const realValidation = useMemo(
    () =>
      evaluateRealPoints(
        validationPoints,
        effectiveMetadata,
        georefMode,
        georefMode === "georeferenced" ? parsedBounds : undefined
      ),
    [validationPoints, effectiveMetadata, georefMode, parsedBounds]
  );

  const validationPins: CanvasPin[] = useMemo(() => {
    const pins = validationPoints.map((pt, i) => ({
      id: pt.id,
      px: pt.px,
      py: pt.py,
      label: `P${i + 1}`,
    }));
    if (pendingPixel) {
      pins.push({
        id: "pending",
        px: pendingPixel.px,
        py: pendingPixel.py,
        label: "New",
      });
    }
    return pins;
  }, [validationPoints, pendingPixel]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError(null);
    setResult(null);
    setSampleLabel(null);

    const allowed = ["image/jpeg", "image/png", "image/webp"];
    if (!allowed.includes(file.type)) {
      setError(
        `Unsupported file type "${file.type || "unknown"}". Please upload a JPEG, PNG or WebP image.`
      );
      return;
    }
    const MAX_INPUT_MB = 25;
    if (file.size > MAX_INPUT_MB * 1024 * 1024) {
      setError(
        `Image is ${(file.size / 1024 / 1024).toFixed(1)} MB; max input is ${MAX_INPUT_MB} MB.`
      );
      return;
    }

    try {
      const resized = await resizeImageToJpeg(file, 1600, 0.85);
      setImageDataUrl(resized.dataUrl);
      setImageSize({ w: resized.width, h: resized.height });
      setForm((prev) => ({
        ...prev,
        image_w: String(resized.width),
        image_h: String(resized.height),
      }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not process image.");
    }
  };

  const handleLoadSample = async () => {
    setError(null);
    setResult(null);
    try {
      const resized = await resizeImageToJpeg("/sample-uav.jpg", 1600, 0.85);
      setImageDataUrl(resized.dataUrl);
      setImageSize({ w: resized.width, h: resized.height });
      setSampleLabel(sampleMetadata.label);
      setGeorefMode("uav_oblique");
      setAttribution({
        title: sampleMetadata.label,
        author: "AI-generated (simulated)",
        licence: "Simulated sample",
        sourceUrl: "",
        captureDate: sampleMetadata.timestamp,
      });
      setForm({
        lat: String(sampleMetadata.lat),
        lon: String(sampleMetadata.lon),
        altitude_m: String(sampleMetadata.altitude_m),
        yaw_deg: String(sampleMetadata.yaw_deg),
        pitch_deg: String(sampleMetadata.pitch_deg),
        roll_deg: String(sampleMetadata.roll_deg),
        fov_deg: String(sampleMetadata.fov_deg),
        focal_length_px: "",
        image_w: String(resized.width),
        image_h: String(resized.height),
        timestamp: sampleMetadata.timestamp,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load sample UAV image.");
    }
  };

  const handleAnalyze = async () => {
    if (!imageDataUrl) {
      setError("Upload a UAV image or click 'Load sample' first.");
      return;
    }
    if (georefMode === "georeferenced" && !parsedBounds) {
      setError(
        "In Georeferenced imagery mode, enter valid bounds (east > west, north > south)."
      );
      return;
    }
    setLoading(true);
    setError(null);
    setSelectedDetId(null);

    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imageBase64: imageDataUrl,
          mimeType: "image/jpeg",
          metadata: formToPartialMetadata(form),
          georefMode,
          bounds: georefMode === "georeferenced" ? parsedBounds : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || `Analysis failed (HTTP ${res.status})`);
      }
      setResult(data as AnalyzeResponse);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Analysis request failed.");
    } finally {
      setLoading(false);
    }
  };

  const handleAddValidationPoint = () => {
    if (!pendingPixel) return;
    const lat = Number(trueLatInput);
    const lon = Number(trueLonInput);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
      setError("Enter valid numeric true lat/lon from OSM for the reference point.");
      return;
    }
    setError(null);
    setValidationPoints((prev) => [
      ...prev,
      {
        id: `pt-${Date.now()}`,
        px: pendingPixel.px,
        py: pendingPixel.py,
        trueLat: lat,
        trueLon: lon,
      },
    ]);
    setPendingPixel(null);
    setTrueLatInput("");
    setTrueLonInput("");
  };

  const updateField = (key: keyof MetadataFormState, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100">
      <header className="border-b border-slate-800 bg-slate-900/80 px-6 py-4">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-white">
              AegisUAV — Disaster Assessment &amp; Response
            </h1>
            <p className="text-xs text-slate-400">
              UAV vision damage detection, georeferencing &amp; emergency coordination
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleLoadSample}
              className="rounded-md border border-sky-500/40 bg-sky-500/10 px-3.5 py-2 text-sm font-medium text-sky-300 transition hover:bg-sky-500/20"
            >
              Load sample
            </button>
            <button
              type="button"
              onClick={handleAnalyze}
              disabled={loading || !imageDataUrl}
              className="rounded-md bg-sky-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading ? "Analyzing with Gemini..." : "Analyze Imagery"}
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto grid max-w-7xl gap-6 p-6 lg:grid-cols-12">
        {/* Left column: Upload + Mode + Metadata */}
        <section className="space-y-4 lg:col-span-4">
          <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-4">
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-slate-300">
              1. UAV / Satellite Image
            </h2>
            <label className="flex cursor-pointer flex-col items-center justify-center rounded-md border border-dashed border-slate-700 bg-slate-950/60 px-4 py-5 text-center transition hover:border-sky-500">
              <span className="text-sm font-medium text-slate-200">
                Click to upload JPEG / PNG
              </span>
              <span className="mt-1 text-xs text-slate-400">
                Auto-resized client-side to max 1600px JPEG
              </span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>
            {sampleLabel && (
              <p className="mt-2 rounded bg-amber-500/10 px-2.5 py-1.5 text-xs text-amber-300">
                ⚠ AI-generated / simulated sample image, not real disaster footage.
                <br />
                {sampleLabel}
              </p>
            )}
          </div>

          {/* Georeferencing Mode Switch */}
          <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-4">
            <h2 className="mb-2.5 text-sm font-semibold uppercase tracking-wider text-slate-300">
              2. Georeferencing Mode
            </h2>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <button
                type="button"
                onClick={() => setGeorefMode("uav_oblique")}
                className={`rounded-md border px-2.5 py-2 font-medium transition ${
                  georefMode === "uav_oblique"
                    ? "border-sky-400 bg-sky-500/20 text-sky-200"
                    : "border-slate-700 bg-slate-950 text-slate-400 hover:border-slate-600"
                }`}
              >
                UAV oblique (camera model)
              </button>
              <button
                type="button"
                onClick={() => setGeorefMode("georeferenced")}
                className={`rounded-md border px-2.5 py-2 font-medium transition ${
                  georefMode === "georeferenced"
                    ? "border-sky-400 bg-sky-500/20 text-sky-200"
                    : "border-slate-700 bg-slate-950 text-slate-400 hover:border-slate-600"
                }`}
              >
                Georeferenced imagery
              </button>
            </div>
          </div>

          {georefMode === "georeferenced" ? (
            <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-4">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">
                  3. Imagery Bounds &amp; Attribution
                </h2>
                <span className="text-[11px] text-slate-400">WGS84</span>
              </div>
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                {(
                  [
                    ["west", "West (min lon)"],
                    ["south", "South (min lat)"],
                    ["east", "East (max lon)"],
                    ["north", "North (max lat)"],
                  ] as const
                ).map(([key, label]) => (
                  <label key={key} className="flex flex-col gap-1">
                    <span className="text-slate-400">{label}</span>
                    <input
                      type="text"
                      value={boundsForm[key]}
                      onChange={(e) =>
                        setBoundsForm((prev) => ({ ...prev, [key]: e.target.value }))
                      }
                      className="rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-slate-100 placeholder:text-slate-400 placeholder:opacity-100 focus:border-sky-500 focus:outline-none"
                    />
                  </label>
                ))}
                <label className="col-span-2 flex flex-col gap-1">
                  <span className="text-slate-400">Author / Licence / Capture date</span>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={attribution.author}
                      onChange={(e) =>
                        setAttribution((p) => ({ ...p, author: e.target.value }))
                      }
                      placeholder="Author"
                      className="rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-slate-100 placeholder:text-slate-400 placeholder:opacity-100 focus:border-sky-500 focus:outline-none"
                    />
                    <input
                      type="text"
                      value={attribution.licence}
                      onChange={(e) =>
                        setAttribution((p) => ({ ...p, licence: e.target.value }))
                      }
                      placeholder="CC BY 4.0"
                      className="rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-slate-100 placeholder:text-slate-400 placeholder:opacity-100 focus:border-sky-500 focus:outline-none"
                    />
                  </div>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-slate-400">Capture Date</span>
                  <input
                    type="text"
                    value={attribution.captureDate}
                    onChange={(e) =>
                      setAttribution((p) => ({ ...p, captureDate: e.target.value }))
                    }
                    placeholder="YYYY-MM-DD"
                    className="rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-slate-100 placeholder:text-slate-400 placeholder:opacity-100 focus:border-sky-500 focus:outline-none"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-slate-400">Source URL</span>
                  <input
                    type="text"
                    value={attribution.sourceUrl}
                    onChange={(e) =>
                      setAttribution((p) => ({ ...p, sourceUrl: e.target.value }))
                    }
                    placeholder="https://openaerialmap.org/..."
                    className="rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-slate-100 placeholder:text-slate-400 placeholder:opacity-100 focus:border-sky-500 focus:outline-none"
                  />
                </label>
              </div>
            </div>
          ) : (
            <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-4">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">
                  3. Telemetry Metadata
                </h2>
                <span className="text-[11px] text-slate-400">
                  Empty fields use labeled defaults
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-xs">
                {(
                  [
                    ["lat", "Latitude", String(DEFAULT_UAV_METADATA.lat)],
                    ["lon", "Longitude", String(DEFAULT_UAV_METADATA.lon)],
                    [
                      "altitude_m",
                      "Altitude (m)",
                      String(DEFAULT_UAV_METADATA.altitude_m),
                    ],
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
                    <span className="text-slate-400">{label}</span>
                    <input
                      type="text"
                      value={form[key]}
                      onChange={(e) => updateField(key, e.target.value)}
                      placeholder={placeholder}
                      className="rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-slate-100 placeholder:text-slate-400 placeholder:opacity-100 focus:border-sky-500 focus:outline-none"
                    />
                  </label>
                ))}
                <label className="col-span-2 flex flex-col gap-1">
                  <span className="text-slate-400">Timestamp (ISO)</span>
                  <input
                    type="text"
                    value={form.timestamp}
                    onChange={(e) => updateField("timestamp", e.target.value)}
                    placeholder={DEFAULT_UAV_METADATA.timestamp}
                    className="rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-slate-100 placeholder:text-slate-400 placeholder:opacity-100 focus:border-sky-500 focus:outline-none"
                  />
                </label>
              </div>
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-300">
              <strong>Error:</strong> {error}
            </div>
          )}
        </section>

        {/* Right column: Annotated Image + Leaflet Map + Validation + Detections */}
        <section className="space-y-6 lg:col-span-8">
          {loading && (
            <div
              role="status"
              className="rounded-lg border border-sky-500/40 bg-sky-500/10 px-4 py-3 text-sm font-medium text-sky-300"
            >
              Analyzing UAV imagery with Gemini vision...
            </div>
          )}

          <div className="grid gap-6 xl:grid-cols-2">
            <div>
              <div className="mb-2 flex items-center justify-between">
                <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">
                  Imagery &amp; Detections
                </h2>
                <div className="flex gap-2 text-[11px]">
                  <span className="text-emerald-400">● none</span>
                  <span className="text-yellow-400">● minor</span>
                  <span className="text-orange-400">● major</span>
                  <span className="text-red-400">● destroyed</span>
                </div>
              </div>
              {imageDataUrl ? (
                <DetectionCanvas
                  imageSrc={imageDataUrl}
                  imageWidth={imageSize.w}
                  imageHeight={imageSize.h}
                  detections={result?.detections ?? []}
                  selectedId={selectedDetId}
                  onSelectDetection={setSelectedDetId}
                  pickPointMode={pickPointMode}
                  onPickPoint={(px, py) => setPendingPixel({ px, py })}
                  validationPins={validationPins}
                />
              ) : (
                <div className="flex h-[320px] items-center justify-center rounded-lg border border-slate-800 bg-slate-900/40 text-sm text-slate-400 sm:h-[420px]">
                  Upload an image or click &ldquo;Load sample&rdquo; to preview
                </div>
              )}

              {(attribution.author ||
                attribution.licence ||
                attribution.sourceUrl ||
                attribution.captureDate) && (
                <div className="mt-2 rounded border border-slate-800 bg-slate-900/70 px-3 py-2 text-xs text-slate-300">
                  <span className="font-semibold text-slate-200">Attribution:</span>{" "}
                  {attribution.author || "Unknown author"} ·{" "}
                  {attribution.licence || "Licence unspecified"}
                  {attribution.captureDate ? ` · Captured: ${attribution.captureDate}` : ""}
                  {attribution.sourceUrl && (
                    <>
                      {" "}
                      ·{" "}
                      <a
                        href={attribution.sourceUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-sky-400 underline"
                      >
                        Source
                      </a>
                    </>
                  )}
                </div>
              )}
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between">
                <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">
                  Operational Map (Leaflet)
                </h2>
                <span className="font-mono text-xs text-slate-400">
                  {effectiveCoords.lat.toFixed(5)}, {effectiveCoords.lon.toFixed(5)}
                </span>
              </div>
              <DisasterMap
                lat={effectiveCoords.lat}
                lon={effectiveCoords.lon}
                altitudeM={effectiveCoords.alt}
                detections={result?.detections ?? []}
                selectedId={selectedDetId}
                onSelectDetection={setSelectedDetId}
                bounds={georefMode === "georeferenced" ? parsedBounds : undefined}
              />
              <p className="mt-1.5 text-xs text-slate-400">
                {georefMode === "georeferenced"
                  ? "Imagery bounds & © OpenStreetMap contributors."
                  : "Coordinates are assumed/simulated. © OpenStreetMap contributors."}
              </p>
            </div>
          </div>

          {/* Validation Panels: Synthetic vs Real Imagery */}
          <div className="grid gap-4 md:grid-cols-2">
            {/* Synthetic validation (camera model) */}
            <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-4 text-xs">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold uppercase tracking-wider text-slate-200">
                  {syntheticEval.label}
                </h3>
                <span
                  className={`rounded px-2 py-0.5 font-semibold ${
                    syntheticEval.passesTarget
                      ? "bg-emerald-500/20 text-emerald-300"
                      : "bg-red-500/20 text-red-300"
                  }`}
                >
                  {syntheticEval.passesTarget ? "PASS ≤ 10m" : "FAIL > 10m"}
                </span>
              </div>
              <p className="mt-2 text-slate-400">
                Pinhole camera model ({syntheticEval.numPoints} synthetic points, GNSS σ=
                {syntheticEval.gnssNoiseM}m, attitude σ={syntheticEval.attitudeNoiseDeg}
                °):
              </p>
              <p className="mt-1 font-mono text-sm text-sky-300">
                Mean error: {syntheticEval.meanErrorM} m (max {syntheticEval.maxErrorM} m,
                target ≤ {syntheticEval.targetM} m)
              </p>
            </div>

            {/* Real imagery validation */}
            <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-4 text-xs">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-semibold uppercase tracking-wider text-slate-200">
                  {realValidation.label}
                </h3>
                <button
                  type="button"
                  onClick={() => setPickPointMode((v) => !v)}
                  disabled={!imageDataUrl}
                  className={`rounded border px-2.5 py-1 font-medium transition ${
                    pickPointMode
                      ? "border-cyan-400 bg-cyan-500/20 text-cyan-200"
                      : "border-slate-700 bg-slate-950 text-slate-300 hover:border-cyan-500"
                  } disabled:opacity-40`}
                >
                  {pickPointMode ? "Picking on image..." : "Pick point on image"}
                </button>
              </div>

              {pendingPixel && (
                <div className="mt-2.5 flex flex-wrap items-end gap-2 rounded border border-cyan-500/30 bg-cyan-500/10 p-2">
                  <span className="font-mono text-cyan-200">
                    ({pendingPixel.px}, {pendingPixel.py})
                  </span>
                  <input
                    type="text"
                    value={trueLatInput}
                    onChange={(e) => setTrueLatInput(e.target.value)}
                    placeholder="OSM True Lat"
                    className="w-28 rounded border border-slate-700 bg-slate-950 px-2 py-1 text-slate-100 placeholder:text-slate-400"
                  />
                  <input
                    type="text"
                    value={trueLonInput}
                    onChange={(e) => setTrueLonInput(e.target.value)}
                    placeholder="OSM True Lon"
                    className="w-28 rounded border border-slate-700 bg-slate-950 px-2 py-1 text-slate-100 placeholder:text-slate-400"
                  />
                  <button
                    type="button"
                    onClick={handleAddValidationPoint}
                    className="rounded bg-cyan-500 px-2.5 py-1 font-semibold text-slate-950"
                  >
                    Add
                  </button>
                </div>
              )}

              {realValidation.count > 0 ? (
                <div className="mt-2 space-y-1.5">
                  <p className="font-mono text-sm text-cyan-300">
                    Mean error: {realValidation.meanErrorM} m (target ≤{" "}
                    {realValidation.targetM} m —{" "}
                    {realValidation.passesTarget ? "PASS" : "ABOVE TARGET"})
                  </p>
                  <div className="max-h-24 space-y-1 overflow-y-auto font-mono text-[11px] text-slate-400">
                    {realValidation.points.map((pt, i) => (
                      <div key={pt.id} className="flex justify-between">
                        <span>
                          P{i + 1} ({pt.px},{pt.py})
                        </span>
                        <span>err: {pt.errorM} m</span>
                      </div>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setValidationPoints([])}
                    className="text-[11px] text-slate-400 underline hover:text-slate-200"
                  >
                    Clear points
                  </button>
                </div>
              ) : (
                <p className="mt-2 text-slate-400">
                  Click &ldquo;Pick point on image&rdquo;, click landmarks on the image,
                  and enter true OSM lat/lon to measure mean positional error.
                </p>
              )}
            </div>
          </div>

          {result && (
            <div className="space-y-4 rounded-lg border border-slate-800 bg-slate-900/60 p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-white">
                    Scene Summary ({result.detections.length} georeferenced detections)
                  </h3>
                  <p className="mt-1 text-sm text-slate-300">{result.scene_summary}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      downloadBlob(
                        JSON.stringify(
                          toGeoJson(
                            result.detections,
                            result.metadata,
                            result.georef_mode
                          ),
                          null,
                          2
                        ),
                        "detections.geojson",
                        "application/geo+json"
                      )
                    }
                    className="rounded border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20"
                  >
                    Export GeoJSON
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadBlob(
                        toCsv(result.detections),
                        "detections.csv",
                        "text/csv"
                      )
                    }
                    className="rounded border border-sky-500/40 bg-sky-500/10 px-3 py-1.5 text-xs font-medium text-sky-300 hover:bg-sky-500/20"
                  >
                    Export CSV
                  </button>
                  {result.used_defaults.length > 0 && (
                    <span className="rounded border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[11px] text-amber-300">
                      Defaults used: {result.used_defaults.join(", ")}
                    </span>
                  )}
                </div>
              </div>

              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {result.detections.map((det) => (
                  <button
                    key={det.id}
                    type="button"
                    onClick={() =>
                      setSelectedDetId(selectedDetId === det.id ? null : det.id)
                    }
                    className={`rounded-md border p-2.5 text-left text-xs transition ${
                      selectedDetId === det.id
                        ? "border-sky-400 bg-sky-500/10"
                        : "border-slate-800 bg-slate-950/60 hover:border-slate-700"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-100">
                        {det.class}
                      </span>
                      <span
                        className={`rounded border px-1.5 py-0.5 text-[10px] font-medium ${
                          DAMAGE_BADGE[det.damage_level]
                        }`}
                      >
                        {det.damage_level}
                      </span>
                    </div>
                    {det.description && (
                      <p className="mt-1 text-slate-400">{det.description}</p>
                    )}
                    <p className="mt-1 font-mono text-[10px] text-sky-300">
                      {det.lat.toFixed(6)}, {det.lon.toFixed(6)}
                    </p>
                    <p className="mt-0.5 font-mono text-[10px] text-slate-500">
                      bbox [{det.bbox.join(", ")}] · {Math.round(det.confidence * 100)}%
                    </p>
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
