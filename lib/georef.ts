import type { Detection, UavMetadata } from "./types";

export type GeorefMode = "uav_oblique" | "georeferenced";

export interface GeoBounds {
  west: number;
  south: number;
  east: number;
  north: number;
}

export interface GeoreferencedDetection extends Detection {
  lat: number;
  lon: number;
  timestamp: string;
}

export interface SyntheticEvalResult {
  label: "synthetic validation";
  numPoints: number;
  gnssNoiseM: number;
  attitudeNoiseDeg: number;
  meanErrorM: number;
  maxErrorM: number;
  targetM: number;
  passesTarget: boolean;
}

export interface RealValidationPointInput {
  id: string;
  px: number;
  py: number;
  trueLat: number;
  trueLon: number;
}

export interface RealValidationPointResult extends RealValidationPointInput {
  predLat: number;
  predLon: number;
  errorM: number;
}

export interface RealValidationSummary {
  label: string;
  count: number;
  meanErrorM: number;
  maxErrorM: number;
  targetM: number;
  passesTarget: boolean;
  points: RealValidationPointResult[];
}

const EARTH_METERS_PER_DEG_LAT = 111_320;
const DEG_TO_RAD = Math.PI / 180;

export function haversineDistanceM(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6_371_000;
  const dLat = (lat2 - lat1) * DEG_TO_RAD;
  const dLon = (lon2 - lon1) * DEG_TO_RAD;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * DEG_TO_RAD) *
      Math.cos(lat2 * DEG_TO_RAD) *
      Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function metersToLatLon(
  refLat: number,
  refLon: number,
  eastM: number,
  northM: number
): { lat: number; lon: number } {
  const cosLat = Math.max(0.01, Math.cos(refLat * DEG_TO_RAD));
  return {
    lat: refLat + northM / EARTH_METERS_PER_DEG_LAT,
    lon: refLon + eastM / (EARTH_METERS_PER_DEG_LAT * cosLat),
  };
}

export function latLonToMeters(
  refLat: number,
  refLon: number,
  lat: number,
  lon: number
): { eastM: number; northM: number } {
  const cosLat = Math.max(0.01, Math.cos(refLat * DEG_TO_RAD));
  return {
    eastM: (lon - refLon) * EARTH_METERS_PER_DEG_LAT * cosLat,
    northM: (lat - refLat) * EARTH_METERS_PER_DEG_LAT,
  };
}

export function getFocalLengthPx(metadata: UavMetadata): number {
  if (metadata.focal_length_px && metadata.focal_length_px > 0) {
    return metadata.focal_length_px;
  }
  const fov = metadata.fov_deg && metadata.fov_deg > 0 ? metadata.fov_deg : 73.7;
  return (metadata.image_w / 2) / Math.tan((fov * DEG_TO_RAD) / 2);
}

/**
 * Linear interpolation of pixel position between georeferenced imagery bounds.
 * y=0 maps to north, y=imageH maps to south; x=0 maps to west, x=imageW maps to east.
 */
export function pixelToLatLonBounds(
  px: number,
  py: number,
  imageW: number,
  imageH: number,
  bounds: GeoBounds
): { lat: number; lon: number } {
  const u = Math.max(0, Math.min(1, px / Math.max(1, imageW)));
  const v = Math.max(0, Math.min(1, py / Math.max(1, imageH)));
  return {
    lon: bounds.west + u * (bounds.east - bounds.west),
    lat: bounds.north - v * (bounds.north - bounds.south),
  };
}

function rotateCamToWorld(
  vx: number,
  vy: number,
  vz: number,
  yawDeg: number,
  pitchDeg: number,
  rollDeg: number
): [number, number, number] {
  const r = rollDeg * DEG_TO_RAD;
  const p = pitchDeg * DEG_TO_RAD;
  const y = yawDeg * DEG_TO_RAD;

  // 1. Roll around +Y (optical axis)
  const x1 = vx * Math.cos(r) + vz * Math.sin(r);
  const y1 = vy;
  const z1 = -vx * Math.sin(r) + vz * Math.cos(r);

  // 2. Pitch around +X (East axis; -90 deg = nadir straight down)
  const x2 = x1;
  const y2 = y1 * Math.cos(p) - z1 * Math.sin(p);
  const z2 = y1 * Math.sin(p) + z1 * Math.cos(p);

  // 3. Yaw clockwise from North (+Y) around +Z (Up)
  const east = x2 * Math.cos(y) + y2 * Math.sin(y);
  const north = -x2 * Math.sin(y) + y2 * Math.cos(y);
  const up = z2;

  return [east, north, up];
}

function rotateWorldToCam(
  east: number,
  north: number,
  up: number,
  yawDeg: number,
  pitchDeg: number,
  rollDeg: number
): [number, number, number] {
  const r = rollDeg * DEG_TO_RAD;
  const p = pitchDeg * DEG_TO_RAD;
  const y = yawDeg * DEG_TO_RAD;

  // Inverse yaw
  const x2 = east * Math.cos(y) - north * Math.sin(y);
  const y2 = east * Math.sin(y) + north * Math.cos(y);
  const z2 = up;

  // Inverse pitch
  const x1 = x2;
  const y1 = y2 * Math.cos(p) + z2 * Math.sin(p);
  const z1 = -y2 * Math.sin(p) + z2 * Math.cos(p);

  // Inverse roll
  const vx = x1 * Math.cos(r) - z1 * Math.sin(r);
  const vy = y1;
  const vz = x1 * Math.sin(r) + z1 * Math.cos(r);

  return [vx, vy, vz];
}

/**
 * Pinhole camera model: pixel -> camera ray -> rotate by yaw/pitch/roll ->
 * intersect flat ground plane at z=0 relative to UAV altitude_m -> lat/lon.
 */
export function pixelToLatLonCamera(
  px: number,
  py: number,
  metadata: UavMetadata
): { lat: number; lon: number; eastM: number; northM: number } {
  const f = getFocalLengthPx(metadata);
  const cx = metadata.image_w / 2;
  const cy = metadata.image_h / 2;

  const xImg = (px - cx) / f;
  const yImg = (py - cy) / f;

  // Camera local frame at yaw=0, pitch=0, roll=0: optical axis = +Y (North), right = +X, down = -Z
  const [east, north, up] = rotateCamToWorld(
    xImg,
    1,
    -yImg,
    metadata.yaw_deg,
    metadata.pitch_deg,
    metadata.roll_deg
  );

  // Clamp near-horizon rays slightly downward so flat-plane intersection stays finite
  const safeUp = Math.min(-0.05, up);
  const alt = Math.max(1, metadata.altitude_m);
  const t = -alt / safeUp;
  const eastM = t * east;
  const northM = t * north;

  const { lat, lon } = metersToLatLon(metadata.lat, metadata.lon, eastM, northM);
  return { lat, lon, eastM, northM };
}

/**
 * Inverse projection: ground (lat, lon) -> pixel coordinates under the pinhole camera model.
 */
export function latLonToPixelCamera(
  lat: number,
  lon: number,
  metadata: UavMetadata
): { px: number; py: number } | null {
  const { eastM, northM } = latLonToMeters(metadata.lat, metadata.lon, lat, lon);
  const upM = -Math.max(1, metadata.altitude_m);

  const [vx, vy, vz] = rotateWorldToCam(
    eastM,
    northM,
    upM,
    metadata.yaw_deg,
    metadata.pitch_deg,
    metadata.roll_deg
  );

  if (vy <= 1e-4) return null; // Behind camera
  const f = getFocalLengthPx(metadata);
  const cx = metadata.image_w / 2;
  const cy = metadata.image_h / 2;

  return {
    px: cx + (vx / vy) * f,
    py: cy + (-vz / vy) * f,
  };
}

export function georeferenceDetections(
  detections: Detection[],
  metadata: UavMetadata,
  mode: GeorefMode = "uav_oblique",
  bounds?: GeoBounds
): GeoreferencedDetection[] {
  return detections.map((det) => {
    const [x1, y1, x2, y2] = det.bbox;
    const cx = (x1 + x2) / 2;
    const cy = (y1 + y2) / 2;

    const coords =
      mode === "georeferenced" && bounds
        ? pixelToLatLonBounds(cx, cy, metadata.image_w, metadata.image_h, bounds)
        : pixelToLatLonCamera(cx, cy, metadata);

    return {
      ...det,
      lat: Number(coords.lat.toFixed(6)),
      lon: Number(coords.lon.toFixed(6)),
      timestamp: metadata.timestamp,
    };
  });
}

// Deterministic seeded PRNG + Box-Muller Gaussian for reproducible synthetic validation
function createRng(seed = 42) {
  let s = seed >>> 0;
  const next = () => {
    s = (1664525 * s + 1013904223) >>> 0;
    return s / 4294967296;
  };
  const gaussian = () => {
    const u1 = Math.max(1e-7, next());
    const u2 = next();
    return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  };
  return { next, gaussian };
}

/**
 * Synthetic validation for the pinhole camera model:
 * Generate N synthetic ground points inside the FOV, forward-project to pixels,
 * add Gaussian GNSS (metres) and attitude (degrees) noise, back-project,
 * and report mean positional error in metres vs the 10 m target.
 */
export function evaluateGeoref(
  metadata: UavMetadata,
  options: {
    numPoints?: number;
    gnssNoiseM?: number;
    attitudeNoiseDeg?: number;
    seed?: number;
  } = {}
): SyntheticEvalResult {
  const numPoints = options.numPoints ?? 40;
  const gnssNoiseM = options.gnssNoiseM ?? 2.0;
  const attitudeNoiseDeg = options.attitudeNoiseDeg ?? 1.0;
  const rng = createRng(options.seed ?? 2026);

  const errors: number[] = [];
  const marginX = metadata.image_w * 0.15;
  const marginY = metadata.image_h * 0.15;

  for (let i = 0; i < numPoints; i++) {
    const px = marginX + rng.next() * (metadata.image_w - 2 * marginX);
    const py = marginY + rng.next() * (metadata.image_h - 2 * marginY);

    // True ground point under exact metadata
    const groundTrue = pixelToLatLonCamera(px, py, metadata);

    // Perturbed UAV metadata (GNSS + attitude noise)
    const noisyPos = metersToLatLon(
      metadata.lat,
      metadata.lon,
      rng.gaussian() * gnssNoiseM,
      rng.gaussian() * gnssNoiseM
    );
    const noisyMeta: UavMetadata = {
      ...metadata,
      lat: noisyPos.lat,
      lon: noisyPos.lon,
      yaw_deg: metadata.yaw_deg + rng.gaussian() * attitudeNoiseDeg,
      pitch_deg: Math.min(-15, metadata.pitch_deg + rng.gaussian() * attitudeNoiseDeg),
      roll_deg: metadata.roll_deg + rng.gaussian() * attitudeNoiseDeg,
    };

    const groundEst = pixelToLatLonCamera(px, py, noisyMeta);
    const err = haversineDistanceM(
      groundTrue.lat,
      groundTrue.lon,
      groundEst.lat,
      groundEst.lon
    );
    errors.push(err);
  }

  const meanErrorM = errors.reduce((a, b) => a + b, 0) / Math.max(1, errors.length);
  const maxErrorM = Math.max(0, ...errors);

  return {
    label: "synthetic validation",
    numPoints,
    gnssNoiseM,
    attitudeNoiseDeg,
    meanErrorM: Number(meanErrorM.toFixed(2)),
    maxErrorM: Number(maxErrorM.toFixed(2)),
    targetM: 10,
    passesTarget: meanErrorM <= 10,
  };
}

export function evaluateRealPoints(
  points: RealValidationPointInput[],
  metadata: UavMetadata,
  mode: GeorefMode,
  bounds?: GeoBounds
): RealValidationSummary {
  const evaluated: RealValidationPointResult[] = points.map((pt) => {
    const pred =
      mode === "georeferenced" && bounds
        ? pixelToLatLonBounds(pt.px, pt.py, metadata.image_w, metadata.image_h, bounds)
        : pixelToLatLonCamera(pt.px, pt.py, metadata);
    const errorM = haversineDistanceM(pred.lat, pred.lon, pt.trueLat, pt.trueLon);
    return {
      ...pt,
      predLat: Number(pred.lat.toFixed(6)),
      predLon: Number(pred.lon.toFixed(6)),
      errorM: Number(errorM.toFixed(2)),
    };
  });

  const meanErrorM =
    evaluated.reduce((sum, p) => sum + p.errorM, 0) / Math.max(1, evaluated.length);
  const maxErrorM = evaluated.reduce((max, p) => Math.max(max, p.errorM), 0);

  return {
    label: `validation on real imagery, ${evaluated.length} points`,
    count: evaluated.length,
    meanErrorM: Number(meanErrorM.toFixed(2)),
    maxErrorM: Number(maxErrorM.toFixed(2)),
    targetM: 10,
    passesTarget: evaluated.length > 0 && meanErrorM <= 10,
    points: evaluated,
  };
}

export function toGeoJson(
  detections: GeoreferencedDetection[],
  metadata: UavMetadata,
  mode: GeorefMode
) {
  return {
    type: "FeatureCollection" as const,
    metadata: {
      mode,
      uav_lat: metadata.lat,
      uav_lon: metadata.lon,
      altitude_m: metadata.altitude_m,
      timestamp: metadata.timestamp,
    },
    features: detections.map((d) => ({
      type: "Feature" as const,
      geometry: {
        type: "Point" as const,
        coordinates: [d.lon, d.lat],
      },
      properties: {
        id: d.id,
        class: d.class,
        damage_level: d.damage_level,
        confidence: d.confidence,
        bbox: d.bbox,
        timestamp: d.timestamp,
        description: d.description ?? "",
      },
    })),
  };
}

function escapeCsvCell(val: string | number): string {
  const s = String(val);
  if (/[",\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function toCsv(detections: GeoreferencedDetection[]): string {
  const header = [
    "id",
    "class",
    "damage_level",
    "confidence",
    "lat",
    "lon",
    "bbox_x1",
    "bbox_y1",
    "bbox_x2",
    "bbox_y2",
    "timestamp",
    "description",
  ].join(",");

  const rows = detections.map((d) =>
    [
      d.id,
      d.class,
      d.damage_level,
      d.confidence.toFixed(3),
      d.lat.toFixed(6),
      d.lon.toFixed(6),
      d.bbox[0],
      d.bbox[1],
      d.bbox[2],
      d.bbox[3],
      d.timestamp,
      d.description ?? "",
    ]
      .map(escapeCsvCell)
      .join(",")
  );

  return [header, ...rows].join("\n");
}
