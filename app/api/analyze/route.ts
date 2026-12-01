import { NextRequest, NextResponse } from "next/server";
import { runAgentPipeline } from "@/lib/agents";
import { detectObjectsInImage } from "@/lib/gemini";
import {
  fetchOsmContext,
  getAssumedPopulation,
  getAssumedResources,
} from "@/lib/geodata";
import {
  evaluateGeoref,
  GeoBounds,
  georeferenceDetections,
  GeorefMode,
} from "@/lib/georef";
import {
  AnalyzeResponse,
  DEFAULT_UAV_METADATA,
  UavMetadata,
} from "@/lib/types";

export const maxDuration = 120;

const ALLOWED_MIME = ["image/jpeg", "image/png", "image/webp"];
const MAX_BASE64_CHARS = 5_400_000;

function resolveMetadata(
  input: Partial<UavMetadata> | undefined
): { metadata: UavMetadata; used_defaults: string[] } {
  const used_defaults: string[] = [];
  const src = input ?? {};

  const pickNum = (key: keyof UavMetadata, fallback: number): number => {
    const val = src[key];
    if (typeof val === "number" && Number.isFinite(val)) return val;
    if (typeof val === "string" && val.trim() !== "" && Number.isFinite(Number(val))) {
      return Number(val);
    }
    used_defaults.push(String(key));
    return fallback;
  };

  const lat = pickNum("lat", DEFAULT_UAV_METADATA.lat);
  const lon = pickNum("lon", DEFAULT_UAV_METADATA.lon);
  const altitude_m = pickNum("altitude_m", DEFAULT_UAV_METADATA.altitude_m);
  const yaw_deg = pickNum("yaw_deg", DEFAULT_UAV_METADATA.yaw_deg);
  const pitch_deg = pickNum("pitch_deg", DEFAULT_UAV_METADATA.pitch_deg);
  const roll_deg = pickNum("roll_deg", DEFAULT_UAV_METADATA.roll_deg);
  const image_w = pickNum("image_w", DEFAULT_UAV_METADATA.image_w);
  const image_h = pickNum("image_h", DEFAULT_UAV_METADATA.image_h);

  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) {
    throw new Error("INVALID_INPUT: Latitude must be [-90, 90] and longitude [-180, 180].");
  }
  if (altitude_m < 1 || altitude_m > 50_000) {
    throw new Error("INVALID_INPUT: Altitude must be between 1 and 50,000 metres.");
  }
  if (image_w < 1 || image_w > 10_000 || image_h < 1 || image_h > 10_000) {
    throw new Error("INVALID_INPUT: Image dimensions must be between 1 and 10,000 pixels.");
  }

  let fov_deg: number | undefined;
  let focal_length_px: number | undefined;

  if (
    typeof src.focal_length_px === "number" &&
    Number.isFinite(src.focal_length_px) &&
    src.focal_length_px > 0
  ) {
    focal_length_px = src.focal_length_px;
  } else if (
    typeof src.fov_deg === "number" &&
    Number.isFinite(src.fov_deg) &&
    src.fov_deg > 0 &&
    src.fov_deg < 179
  ) {
    fov_deg = src.fov_deg;
  } else {
    fov_deg = DEFAULT_UAV_METADATA.fov_deg;
    used_defaults.push("fov_deg");
  }

  const timestamp =
    typeof src.timestamp === "string" && src.timestamp.trim() !== ""
      ? src.timestamp.trim()
      : (() => {
          used_defaults.push("timestamp");
          return DEFAULT_UAV_METADATA.timestamp;
        })();

  return {
    metadata: {
      lat,
      lon,
      altitude_m,
      yaw_deg,
      pitch_deg,
      roll_deg,
      fov_deg,
      focal_length_px,
      image_w,
      image_h,
      timestamp,
    },
    used_defaults,
  };
}

export async function POST(req: NextRequest) {
  const reqStart = Date.now();
  try {
    let body: Record<string, unknown>;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
    }

    const imageBase64 = typeof body?.imageBase64 === "string" ? body.imageBase64 : "";
    if (!imageBase64) {
      return NextResponse.json(
        { error: "Missing imageBase64 in request body." },
        { status: 400 }
      );
    }

    const prefixMatch = imageBase64.match(/^data:([^;]+);base64,/);
    const mimeType = prefixMatch
      ? prefixMatch[1]
      : typeof body?.mimeType === "string"
      ? body.mimeType
      : "";

    if (!ALLOWED_MIME.includes(mimeType)) {
      return NextResponse.json(
        { error: `Unsupported file type "${mimeType || "unknown"}". Use JPEG, PNG or WebP.` },
        { status: 415 }
      );
    }

    if (imageBase64.length > MAX_BASE64_CHARS) {
      return NextResponse.json(
        { error: "Image payload too large (max ~4 MB). Please use a smaller image." },
        { status: 413 }
      );
    }

    const { metadata, used_defaults } = resolveMetadata(
      body?.metadata as Partial<UavMetadata> | undefined
    );

    const georefMode: GeorefMode =
      body?.georefMode === "georeferenced" ? "georeferenced" : "uav_oblique";

    const rawBounds = body?.bounds as Partial<GeoBounds> | undefined;
    const bounds: GeoBounds | undefined =
      rawBounds &&
      [rawBounds.west, rawBounds.south, rawBounds.east, rawBounds.north].every(
        (v) => typeof v === "number" && Number.isFinite(v)
      )
        ? {
            west: Number(rawBounds.west),
            south: Number(rawBounds.south),
            east: Number(rawBounds.east),
            north: Number(rawBounds.north),
          }
        : undefined;

    if (
      georefMode === "georeferenced" &&
      (!bounds || bounds.east <= bounds.west || bounds.north <= bounds.south)
    ) {
      return NextResponse.json(
        { error: "Georeferenced mode requires valid bounds (east > west, north > south)." },
        { status: 400 }
      );
    }

    const center =
      georefMode === "georeferenced" && bounds
        ? {
            lat: (bounds.south + bounds.north) / 2,
            lon: (bounds.west + bounds.east) / 2,
          }
        : { lat: metadata.lat, lon: metadata.lon };

    // Run Gemini Vision detection and OSM Overpass context fetch in parallel
    const [vision, osm_context] = await Promise.all([
      detectObjectsInImage(imageBase64, mimeType, metadata),
      fetchOsmContext(center.lat, center.lon, 1500),
    ]);

    const georeferenced = georeferenceDetections(
      vision.detections,
      metadata,
      georefMode,
      bounds
    );
    const synthetic_eval = evaluateGeoref(metadata);
    const resources = getAssumedResources();
    const population = getAssumedPopulation();

    const agentResult = await runAgentPipeline({
      detections: georeferenced,
      sceneSummary: vision.scene_summary,
      osm: osm_context,
      resources,
      population,
      center,
    });

    const payload: AnalyzeResponse = {
      detections: georeferenced,
      metadata,
      used_defaults,
      model: vision.model,
      scene_summary: vision.scene_summary,
      georef_mode: georefMode,
      bounds,
      synthetic_eval,
      dropped_count: vision.dropped_count,
      duration_ms: Date.now() - reqStart,
      osm_context,
      population,
      agent_trace: agentResult.agent_trace,
      priority_zones: agentResult.priority_zones,
      resource_plan: agentResult.resource_plan,
      analysis_incomplete: agentResult.analysis_incomplete,
    };

    return NextResponse.json(payload, { status: 200 });
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : "Analysis failed.";
    console.error("[/api/analyze] error:", rawMsg);
    if (rawMsg.startsWith("INVALID_INPUT:")) {
      return NextResponse.json(
        { error: rawMsg.replace("INVALID_INPUT:", "").trim() },
        { status: 400 }
      );
    }
    if (rawMsg.includes("GEMINI_API_KEY")) {
      return NextResponse.json(
        { error: "GEMINI_API_KEY is not configured on the server." },
        { status: 500 }
      );
    }
    if (rawMsg.includes("429") || rawMsg.includes("RESOURCE_EXHAUSTED")) {
      return NextResponse.json(
        {
          error:
            "Gemini API quota/rate limit reached (429). Try again later or switch GEMINI_MODEL.",
        },
        { status: 429 }
      );
    }
    return NextResponse.json(
      { error: "Upstream analysis service failed. Please retry." },
      { status: 502 }
    );
  }
}
