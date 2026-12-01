import type {
  AgentTraceEntry,
  ResourceAssignment,
  ZoneCluster,
} from "./agents";
import type { AssumedPopulation, OsmContext } from "./geodata";
import type {
  GeoBounds,
  GeoreferencedDetection,
  GeorefMode,
  SyntheticEvalResult,
} from "./georef";

export type DetectionClass =
  | "person"
  | "vehicle"
  | "building"
  | "road"
  | "flooded_area"
  | "debris";

export type DamageLevel = "none" | "minor" | "major" | "destroyed";

export interface UavMetadata {
  lat: number;
  lon: number;
  altitude_m: number;
  yaw_deg: number;
  pitch_deg: number;
  roll_deg: number;
  fov_deg?: number;
  focal_length_px?: number;
  image_w: number;
  image_h: number;
  timestamp: string;
}

export interface Detection {
  id: string;
  class: DetectionClass;
  bbox: [number, number, number, number]; // [x1, y1, x2, y2] in image pixels
  damage_level: DamageLevel;
  confidence: number;
  description?: string;
}

export interface AnalyzeResponse {
  mode: "live_gemini" | "offline_simulation";
  detections: GeoreferencedDetection[];
  metadata: UavMetadata;
  used_defaults: string[];
  model: string;
  scene_summary: string;
  georef_mode: GeorefMode;
  bounds?: GeoBounds;
  synthetic_eval: SyntheticEvalResult;
  dropped_count: number;
  duration_ms: number;
  osm_context: OsmContext;
  population: AssumedPopulation;
  agent_trace: AgentTraceEntry[];
  priority_zones: ZoneCluster[];
  resource_plan: ResourceAssignment[];
  analysis_incomplete: boolean;
}

export const DEFAULT_UAV_METADATA: UavMetadata = {
  lat: 13.0827,
  lon: 80.2707,
  altitude_m: 120,
  yaw_deg: 25,
  pitch_deg: -65,
  roll_deg: 0,
  fov_deg: 73.7,
  image_w: 1280,
  image_h: 720,
  timestamp: "2026-12-01T09:00:00Z",
};

export const ALLOWED_CLASSES: DetectionClass[] = [
  "person",
  "vehicle",
  "building",
  "road",
  "flooded_area",
  "debris",
];

export const ALLOWED_DAMAGE_LEVELS: DamageLevel[] = [
  "none",
  "minor",
  "major",
  "destroyed",
];
