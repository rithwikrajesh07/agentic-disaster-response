import type { GeoBounds, GeorefMode } from "./georef.ts";
import { DEFAULT_UAV_METADATA, type UavMetadata } from "./types.ts";

export const ALLOWED_MIME = ["image/jpeg", "image/png", "image/webp"];
export const MAX_BASE64_CHARS = 5_400_000;

export class ValidationError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

/**
 * Resolve optional UAV telemetry fields with labeled defaults and enforce
 * strict numeric range checks on coordinates, altitude, attitude, and image size.
 */
export function resolveAndValidateMetadata(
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
    throw new ValidationError("Latitude must be [-90, 90] and longitude [-180, 180].", 400);
  }
  if (altitude_m < 1 || altitude_m > 50_000) {
    throw new ValidationError("Altitude must be between 1 and 50,000 metres.", 400);
  }
  if (yaw_deg < -360 || yaw_deg > 360 || pitch_deg < -90 || pitch_deg > 90 || roll_deg < -180 || roll_deg > 180) {
    throw new ValidationError("Attitude angles out of range (yaw [-360,360], pitch [-90,90], roll [-180,180]).", 400);
  }
  if (image_w < 1 || image_w > 10_000 || image_h < 1 || image_h > 10_000) {
    throw new ValidationError("Image dimensions must be between 1 and 10,000 pixels.", 400);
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

/**
 * Validate the full /api/analyze JSON payload: image presence, MIME type,
 * 5 MB base64 size limit, telemetry ranges, and WGS84 bounds.
 */
export function validateAnalyzePayload(body: Record<string, unknown>): {
  imageBase64: string;
  mimeType: string;
  metadata: UavMetadata;
  used_defaults: string[];
  georefMode: GeorefMode;
  bounds?: GeoBounds;
  simulate: boolean;
} {
  const imageBase64 = typeof body?.imageBase64 === "string" ? body.imageBase64 : "";
  if (!imageBase64) {
    throw new ValidationError("Missing imageBase64 in request body.", 400);
  }

  const prefixMatch = imageBase64.match(/^data:([^;]+);base64,/);
  const mimeType = prefixMatch
    ? prefixMatch[1]
    : typeof body?.mimeType === "string"
    ? body.mimeType
    : "";

  if (!ALLOWED_MIME.includes(mimeType)) {
    throw new ValidationError(
      `Unsupported file type "${mimeType || "unknown"}". Use JPEG, PNG or WebP.`,
      415
    );
  }

  if (imageBase64.length > MAX_BASE64_CHARS) {
    throw new ValidationError(
      "Image payload too large (max ~4 MB decoded / 5.4 MB base64). Please use a smaller image.",
      413
    );
  }

  const { metadata, used_defaults } = resolveAndValidateMetadata(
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

  if (georefMode === "georeferenced") {
    if (
      !bounds ||
      bounds.east <= bounds.west ||
      bounds.north <= bounds.south ||
      bounds.west < -180 ||
      bounds.east > 180 ||
      bounds.south < -90 ||
      bounds.north > 90
    ) {
      throw new ValidationError(
        "Georeferenced mode requires valid WGS84 bounds (east > west, north > south).",
        400
      );
    }
  }

  return {
    imageBase64,
    mimeType,
    metadata,
    used_defaults,
    georefMode,
    bounds,
    simulate: body?.simulate === true,
  };
}
