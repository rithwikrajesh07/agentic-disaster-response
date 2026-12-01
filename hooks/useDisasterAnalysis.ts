"use client";

import { useCallback, useMemo, useState } from "react";
import {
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
  DamageLevel,
  UavMetadata,
} from "@/lib/types";
import sampleMetadata from "@/data/sample-metadata.json";

export interface MetadataFormState {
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

export interface BoundsFormState {
  west: string;
  south: string;
  east: string;
  north: string;
}

export interface AttributionState {
  title: string;
  author: string;
  licence: string;
  sourceUrl: string;
  captureDate: string;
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

export function useDisasterAnalysis(onAnalysisSuccess?: (count: number) => void) {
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

  const priorityZones = useMemo(
    () => derivePriorityZones(result?.detections ?? []),
    [result]
  );

  const damageCounts = useMemo(() => {
    const dets = result?.detections ?? [];
    return dets.reduce<Record<DamageLevel, number>>(
      (acc, d) => {
        acc[d.damage_level] += 1;
        return acc;
      },
      { destroyed: 0, major: 0, minor: 0, none: 0 }
    );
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

  const validationPins = useMemo(() => {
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

  const toggleDispatch = useCallback((resourceId: string) => {
    setResources((prev) =>
      prev.map((unit) =>
        unit.id === resourceId
          ? { ...unit, status: unit.status === "Assigned" ? "Standby" : "Assigned" }
          : unit
      )
    );
  }, []);

  const handleFile = useCallback(async (file: File) => {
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
    if (file.size > 25 * 1024 * 1024) {
      setError(`Image is ${(file.size / 1024 / 1024).toFixed(1)} MB; max input is 25 MB.`);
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
  }, []);

  const loadSample = useCallback(async () => {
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
  }, []);

  const runAnalysis = useCallback(async () => {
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
      const typed = data as AnalyzeResponse;
      setResult(typed);
      onAnalysisSuccess?.(typed.detections.length);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Analysis request failed.");
    } finally {
      setLoading(false);
    }
  }, [imageDataUrl, georefMode, parsedBounds, form, onAnalysisSuccess]);

  const addValidationPoint = useCallback(() => {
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
  }, [pendingPixel, trueLatInput, trueLonInput]);

  const exportGeoJson = useCallback(() => {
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
  }, [result]);

  const exportCsv = useCallback(() => {
    if (!result) return;
    downloadBlob(toCsv(result.detections), "detections.csv", "text/csv");
  }, [result]);

  return {
    resources,
    toggleDispatch,
    imageDataUrl,
    imageSize,
    georefMode,
    setGeorefMode,
    form,
    updateField: (key: keyof MetadataFormState, value: string) =>
      setForm((prev) => ({ ...prev, [key]: value })),
    boundsForm,
    setBoundsForm,
    parsedBounds,
    attribution,
    setAttribution,
    sampleLabel,
    loading,
    error,
    result,
    selectedDetId,
    setSelectedDetId,
    effectiveCoords,
    priorityZones,
    damageCounts,
    syntheticEval,
    realValidation,
    validationPins,
    pickPointMode,
    setPickPointMode,
    pendingPixel,
    setPendingPixel,
    trueLatInput,
    setTrueLatInput,
    trueLonInput,
    setTrueLonInput,
    addValidationPoint,
    clearValidationPoints: () => setValidationPoints([]),
    handleFile,
    loadSample,
    runAnalysis,
    exportGeoJson,
    exportCsv,
  };
}
