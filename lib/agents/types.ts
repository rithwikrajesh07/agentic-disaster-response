import type { AssumedResource, OsmContext, RouteResult } from "../geodata.ts";
import type { DamageLevel, DetectionClass } from "../types.ts";

/** Ranked disaster zone cluster derived from georeferenced detections. */
export interface ZoneCluster {
  id: string;
  rank: number;
  title: string;
  score: number;
  top_damage: DamageLevel;
  lat: number;
  lon: number;
  evidence_ids: string[];
}

/** Deterministic metrics computed in code prior to agent reasoning. */
export interface ComputedSceneMetrics {
  total_detections: number;
  class_counts: Record<DetectionClass, number>;
  damage_counts: Record<DamageLevel, number>;
  hazard_ids: string[];
  nearest_hospital_m: number | null;
  nearest_shelter_m: number | null;
  available_resources: number;
  zones: ZoneCluster[];
}

/** Structured audit entry for a single agent step in the pipeline. */
export interface AgentTraceEntry {
  agent:
    | "ImageInterpreter"
    | "DamageAnalyst"
    | "SpatialReasoner"
    | "Prioritizer"
    | "ResponsePlanner";
  status: "ok" | "retried_ok" | "incomplete_fallback";
  input_summary: string;
  output: Record<string, unknown>;
  rationale: string;
  evidence_ids: string[];
}

/** Recommended deployment of a simulated resource to a ranked priority zone. */
export interface ResourceAssignment {
  resource_id: string;
  resource_name: string;
  resource_type: AssumedResource["type"];
  capacity: string;
  zone_id: string;
  zone_rank: number;
  zone_title: string;
  why: string;
  evidence_ids: string[];
  route: RouteResult;
  simulated_label: "assumed/simulated";
}

/** Combined output returned by the 5-agent coordinator. */
export interface AgentPipelineResult {
  agent_trace: AgentTraceEntry[];
  priority_zones: ZoneCluster[];
  resource_plan: ResourceAssignment[];
  analysis_incomplete: boolean;
}

/** Signature for injecting a live or mocked structured-JSON model caller. */
export type JsonModelCaller = (
  systemPrompt: string,
  userPrompt: string,
  schema: Record<string, unknown>
) => Promise<Record<string, unknown>>;

/** Standard JSON schema shared by perception, damage, spatial, and priority agents. */
export const SIMPLE_AGENT_SCHEMA = {
  type: "object",
  properties: {
    rationale: { type: "string" },
    evidence_ids: { type: "array", items: { type: "string" } },
    key_finding: { type: "string" },
  },
  required: ["rationale", "evidence_ids", "key_finding"],
};

/** Structured JSON schema for the ResponsePlanner agent. */
export const PLANNER_SCHEMA = {
  type: "object",
  properties: {
    rationale: { type: "string" },
    evidence_ids: { type: "array", items: { type: "string" } },
    assignments: {
      type: "array",
      items: {
        type: "object",
        properties: {
          resource_id: { type: "string" },
          zone_id: { type: "string" },
          why: { type: "string" },
          evidence_ids: { type: "array", items: { type: "string" } },
        },
        required: ["resource_id", "zone_id", "why", "evidence_ids"],
      },
    },
  },
  required: ["rationale", "evidence_ids", "assignments"],
};

/** Shared execution context passed to individual agent runners. */
export interface AgentExecutionContext {
  validIds: Set<string>;
  caller: JsonModelCaller;
  osm?: OsmContext;
}
