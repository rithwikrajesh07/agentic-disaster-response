"use client";

import React, { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { CanvasPin } from "@/components/DetectionCanvas";
import TopBar from "@/components/dashboard/TopBar";
import CommandConsole from "@/components/dashboard/CommandConsole";
import IncidentOverview from "@/components/dashboard/IncidentOverview";
import ResponseForces from "@/components/dashboard/ResponseForces";
import PriorityZones from "@/components/dashboard/PriorityZones";
import DetectionsTable from "@/components/dashboard/DetectionsTable";
import ResourcePlanPanel from "@/components/dashboard/ResourcePlanPanel";
import {
  DashboardTab,
  derivePriorityZones,
  INITIAL_SIMULATED_RESOURCES,
  SimulatedResource,
} from "@/components/dashboard/types";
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
  UavMetadata,
} from "@/lib/types";
import sampleMetadata from "@/data/sample-metadata.json";

const DisasterMap = dynamic(() => import("@/components/DisasterMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[340px] w-full items-center justify-center rounded-lg border border-cyan-500/35 bg-[#06101f] text-sm text-slate-300 lg:h-[540px]">
      Loading Leaflet map...
    </div>
  ),
});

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
  const [activeTab, setActiveTab] = useState<DashboardTab>("surroundings");
  const [resources, setResources] = useState<SimulatedResource[]>(
    INITIAL_SIMULATED_RESOURCES
  );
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

  const priorityZones = useMemo(() => {
    if (result?.priority_zones?.length) {
      return result.priority_zones.map((z) => ({
        id: z.id,
        rank: z.rank,
        title: z.title,
        score: z.score,
        topDamage: z.top_damage,
        lat: z.lat,
        lon: z.lon,
        evidenceIds: z.evidence_ids,
      }));
    }
    return derivePriorityZones(result?.detections ?? []);
  }, [result]);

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

  const handleToggleDispatch = (resourceId: string) => {
    setResources((prev) =>
      prev.map((unit) =>
        unit.id === resourceId
          ? {
              ...unit,
              status: unit.status === "Assigned" ? "Standby" : "Assigned",
            }
          : unit
      )
    );
  };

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

  const handleExportGeoJson = () => {
    if (!result) return;
    downloadBlob(
      JSON.stringify(
        toGeoJson(result.detections, result.metadata, result.georef_mode),
        null,
        2
      ),
      "detections.geojson",
      "application/geo+json"
    );
  };

  const handleExportCsv = () => {
    if (!result) return;
    downloadBlob(toCsv(result.detections), "detections.csv", "text/csv");
  };

  const statusText = loading
    ? "Analyzing imagery..."
    : result
    ? `Analysis complete, ${result.detections.length} detections`
    : imageDataUrl
    ? "Imagery ready"
    : "Standby";

  return (
    <div className="min-h-screen overflow-x-hidden bg-[#040b16] text-slate-100">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded focus:bg-cyan-400 focus:px-3 focus:py-2 focus:text-xs focus:font-bold focus:text-slate-950"
      >
        Skip to main content
      </a>
      <TopBar
        activeTab={activeTab}
        onTabChange={setActiveTab}
        statusText={statusText}
        loading={loading}
        hasImage={Boolean(imageDataUrl)}
        onLoadSample={handleLoadSample}
        onAnalyze={handleAnalyze}
      />

      <main id="main-content" className="mx-auto max-w-[1600px] p-4">
        {error && (
          <div
            role="alert"
            className="mb-4 rounded-lg border border-red-400/50 bg-red-500/15 px-4 py-3 text-xs text-red-200"
          >
            <strong>Error:</strong> {error}
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
          {/* Desktop Left Column (>=1280px): Command Console + Incident Overview */}
          <div className="hidden min-w-0 space-y-4 xl:col-span-3 xl:block">
            <CommandConsole
              resources={resources}
              onToggleDispatch={handleToggleDispatch}
            />
            <IncidentOverview
              imageDataUrl={imageDataUrl}
              imageWidth={imageSize.w}
              imageHeight={imageSize.h}
              detections={result?.detections ?? []}
              selectedDetId={selectedDetId}
              onSelectDetection={setSelectedDetId}
              topZone={priorityZones[0]}
              onOpenDetectionsTable={() => setActiveTab("imagery")}
              pickPointMode={pickPointMode}
              onPickPoint={(px, py) => setPendingPixel({ px, py })}
              validationPins={validationPins}
            />
          </div>

          {/* Centre Column: Map First on Mobile, Centre 6 Cols on Desktop + Active Tab Panel */}
          <div className="order-1 min-w-0 space-y-4 xl:order-2 xl:col-span-6">
            <section aria-label="Operational map" className="cc-panel p-3">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <h2 className="cc-heading">Tactical Map</h2>
                <span className="font-mono text-xs text-slate-300">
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
                zones={priorityZones}
                resources={resources}
                osmFacilities={result?.osm_context?.facilities ?? []}
                resourcePlan={result?.resource_plan ?? []}
              />
              <p className="mt-1.5 text-xs text-slate-300">
                {georefMode === "georeferenced"
                  ? "Imagery bounds shown; facilities & routes are assumed/simulated."
                  : "UAV coordinates, facilities & routes are assumed/simulated."}
              </p>
            </section>

            {/* Tabbed Operational Panel (visible on all viewports; primary mobile panel container) */}
            <div
              id={`panel-${activeTab}`}
              role="tabpanel"
              aria-labelledby={`tab-${activeTab}`}
              className="space-y-4"
            >
              {activeTab === "forces" && (
                <div className="space-y-4 xl:hidden">
                  <CommandConsole
                    resources={resources}
                    onToggleDispatch={handleToggleDispatch}
                  />
                  <ResponseForces resources={resources} />
                </div>
              )}

              {activeTab === "forces" && (
                <section className="hidden cc-panel p-4 xl:block">
                  <h2 className="cc-heading mb-2">Forces &amp; Dispatch Summary</h2>
                  <p className="text-xs text-slate-300">
                    Use the Command Console on the left to toggle simulated unit dispatch
                    and observe readiness updates in Response Forces on the right.
                  </p>
                </section>
              )}

              {activeTab === "surroundings" && (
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
                            onChange={handleFileChange}
                            className="hidden"
                          />
                        </label>
                        {sampleLabel && (
                          <p className="mt-2 rounded border border-amber-400/40 bg-amber-500/15 px-2.5 py-1.5 text-xs text-amber-200">
                            ⚠ AI-generated / simulated sample image, not real disaster
                            footage.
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
                            onClick={() => setGeorefMode("uav_oblique")}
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
                            onClick={() => setGeorefMode("georeferenced")}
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

                        {(attribution.author ||
                          attribution.licence ||
                          attribution.captureDate) && (
                          <div className="mt-2.5 rounded border border-cyan-500/25 bg-slate-950/70 p-2 text-[11px] text-slate-200">
                            <strong>Attribution:</strong> {attribution.author || "Unknown"} ·{" "}
                            {attribution.licence || "Unspecified"}
                            {attribution.captureDate
                              ? ` · ${attribution.captureDate}`
                              : ""}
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
                        <h2 className="cc-heading mb-3">
                          3. Imagery Bounds (WGS84) &amp; Attribution
                        </h2>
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
                                onChange={(e) =>
                                  setBoundsForm((p) => ({ ...p, [key]: e.target.value }))
                                }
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
                                setAttribution((p) => ({ ...p, author: e.target.value }))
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
                                setAttribution((p) => ({ ...p, licence: e.target.value }))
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
                                setAttribution((p) => ({
                                  ...p,
                                  captureDate: e.target.value,
                                }))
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
                                setAttribution((p) => ({
                                  ...p,
                                  sourceUrl: e.target.value,
                                }))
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
                          <span className="text-[11px] text-slate-300">
                            Empty fields use labeled defaults
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-2.5 text-xs sm:grid-cols-4">
                          {(
                            [
                              ["lat", "Latitude", String(DEFAULT_UAV_METADATA.lat)],
                              ["lon", "Longitude", String(DEFAULT_UAV_METADATA.lon)],
                              [
                                "altitude_m",
                                "Altitude (m)",
                                String(DEFAULT_UAV_METADATA.altitude_m),
                              ],
                              [
                                "yaw_deg",
                                "Yaw (deg)",
                                String(DEFAULT_UAV_METADATA.yaw_deg),
                              ],
                              [
                                "pitch_deg",
                                "Pitch (deg)",
                                String(DEFAULT_UAV_METADATA.pitch_deg),
                              ],
                              [
                                "roll_deg",
                                "Roll (deg)",
                                String(DEFAULT_UAV_METADATA.roll_deg),
                              ],
                              [
                                "fov_deg",
                                "FOV (deg)",
                                String(DEFAULT_UAV_METADATA.fov_deg),
                              ],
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
                                onChange={(e) => updateField(key, e.target.value)}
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
                              onChange={(e) => updateField("timestamp", e.target.value)}
                              placeholder={DEFAULT_UAV_METADATA.timestamp}
                              className="rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-slate-100 placeholder:text-slate-400 placeholder:opacity-100"
                            />
                          </label>
                        </div>
                      </>
                    )}
                  </section>
                </div>
              )}

              {activeTab === "response" && (
                <div className="space-y-4">
                  <div className="xl:hidden">
                    <PriorityZones
                      zones={priorityZones}
                      onSelectEvidence={(id) => {
                        setSelectedDetId(id);
                        setActiveTab("imagery");
                      }}
                    />
                  </div>
                  <ResourcePlanPanel
                    resourcePlan={result?.resource_plan ?? []}
                    agentTrace={result?.agent_trace ?? []}
                    osmContext={result?.osm_context}
                    population={result?.population}
                    model={result?.model}
                    durationMs={result?.duration_ms}
                    droppedCount={result?.dropped_count}
                    analysisIncomplete={result?.analysis_incomplete}
                    onSelectEvidence={(id) => {
                      setSelectedDetId(id);
                      setActiveTab("imagery");
                    }}
                  />
                  <DetectionsTable
                    detections={result?.detections ?? []}
                    selectedId={selectedDetId}
                    onSelectDetection={setSelectedDetId}
                    onExportGeoJson={handleExportGeoJson}
                    onExportCsv={handleExportCsv}
                  />
                </div>
              )}

              {activeTab === "imagery" && (
                <div className="space-y-4">
                  <div className="xl:hidden">
                    <IncidentOverview
                      imageDataUrl={imageDataUrl}
                      imageWidth={imageSize.w}
                      imageHeight={imageSize.h}
                      detections={result?.detections ?? []}
                      selectedDetId={selectedDetId}
                      onSelectDetection={setSelectedDetId}
                      topZone={priorityZones[0]}
                      onOpenDetectionsTable={() => {}}
                      pickPointMode={pickPointMode}
                      onPickPoint={(px, py) => setPendingPixel({ px, py })}
                      validationPins={validationPins}
                    />
                  </div>

                  {/* Validation Panels */}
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
                        Pinhole camera model ({syntheticEval.numPoints} synthetic points,
                        GNSS σ={syntheticEval.gnssNoiseM}m, attitude σ=
                        {syntheticEval.attitudeNoiseDeg}°).
                      </p>
                      <p className="mt-1 font-mono text-sm text-cyan-300">
                        Mean error: {syntheticEval.meanErrorM} m (max{" "}
                        {syntheticEval.maxErrorM} m)
                      </p>
                    </section>

                    <section className="cc-panel p-4 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="cc-heading">{realValidation.label}</h3>
                        <button
                          type="button"
                          onClick={() => setPickPointMode((v) => !v)}
                          disabled={!imageDataUrl}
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
                              onChange={(e) => setTrueLatInput(e.target.value)}
                              placeholder="OSM True Lat"
                              className="w-28 rounded border border-slate-700 bg-slate-950 px-2 py-1 text-slate-100 placeholder:text-slate-400 placeholder:opacity-100"
                            />
                          </label>
                          <label className="flex flex-col gap-0.5">
                            <span className="sr-only">OSM True Longitude</span>
                            <input
                              type="text"
                              value={trueLonInput}
                              onChange={(e) => setTrueLonInput(e.target.value)}
                              placeholder="OSM True Lon"
                              className="w-28 rounded border border-slate-700 bg-slate-950 px-2 py-1 text-slate-100 placeholder:text-slate-400 placeholder:opacity-100"
                            />
                          </label>
                          <button
                            type="button"
                            onClick={handleAddValidationPoint}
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
                            onClick={() => setValidationPoints([])}
                            className="text-slate-300 underline hover:text-white"
                          >
                            Clear points
                          </button>
                        </div>
                      ) : (
                        <p className="mt-2 text-slate-300">
                          Click &ldquo;Pick point on image&rdquo;, click landmarks, and
                          enter true OSM coordinates.
                        </p>
                      )}
                    </section>
                  </div>

                  <DetectionsTable
                    detections={result?.detections ?? []}
                    selectedId={selectedDetId}
                    onSelectDetection={setSelectedDetId}
                    onExportGeoJson={handleExportGeoJson}
                    onExportCsv={handleExportCsv}
                  />
                </div>
              )}
            </div>
          </div>

          {/* Desktop Right Column (>=1280px): Response Forces + Priority Zones */}
          <div className="order-3 hidden min-w-0 space-y-4 xl:col-span-3 xl:block">
            <ResponseForces resources={resources} />
            <PriorityZones
              zones={priorityZones}
              onSelectEvidence={(id) => {
                setSelectedDetId(id);
                setActiveTab("imagery");
              }}
            />
          </div>
        </div>
      </main>
    </div>
  );
}
