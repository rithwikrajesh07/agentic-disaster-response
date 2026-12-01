import { NextRequest, NextResponse } from "next/server";
import { detectObjectsInImage } from "@/lib/gemini";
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
// ~4 MB of decoded image data (base64 is ~4/3 larger); keeps us under Vercel's 4.5 MB body cap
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

  let fov_deg: number | undefined;
  let focal_length_px: number | undefined;

  if (typeof src.focal_length_px === "number" && Number.isFinite(src.focal_length_px) && src.focal_length_px > 0) {
    focal_length_px = src.focal_length_px;
  } else if (typeof src.fov_deg === "number" && Number.isFinite(src.fov_deg) && src.fov_deg > 0) {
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

    // Determine MIME type from the data URL prefix (trusted over the declared field)
    const prefixMatch = imageBase64.match(/^data:([^;]+);base64,/);
    const mimeType = prefixMatch
      ? prefixMatch[1]
      : typeof body?.mimeType === "string"
      ? body.mimeType
      : "";

    if (!ALLOWED_MIME.includes(mimeType)) {
      return NextResponse.json(
        {
          error: `Unsupported file type "${mimeType || "unknown"}". Use JPEG, PNG or WebP.`,
        },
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

    const { detections, scene_summary, model } = await detectObjectsInImage(
      imageBase64,
      mimeType,
      metadata
    );

    const georeferenced = georeferenceDetections(
      detections,
      metadata,
      georefMode,
      bounds
    );
    const synthetic_eval = evaluateGeoref(metadata);

    const payload: AnalyzeResponse = {
      detections: georeferenced,
      metadata,
      used_defaults,
      model,
      scene_summary,
      georef_mode: georefMode,
      bounds,
      synthetic_eval,
    };

    return NextResponse.json(payload, { status: 200 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error in /api/analyze";
    const status = message.includes("GEMINI_API_KEY") ? 500 : 502;
    return NextResponse.json({ error: message }, { status });
  }
}
