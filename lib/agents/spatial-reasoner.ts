import type { OsmContext } from "../geodata.ts";
import { executeStructuredAgent } from "./image-interpreter.ts";
import {
  SIMPLE_AGENT_SCHEMA,
  type AgentTraceEntry,
  type ComputedSceneMetrics,
  type JsonModelCaller,
} from "./types.ts";

/**
 * Run the SpatialReasoner agent to evaluate nearest facilities and blocked road corridors.
 */
export async function runSpatialReasoner(params: {
  osm: OsmContext;
  metrics: ComputedSceneMetrics;
  validIds: Set<string>;
  caller: JsonModelCaller;
}): Promise<AgentTraceEntry> {
  const { osm, metrics, validIds, caller } = params;
  return executeStructuredAgent({
    agent: "SpatialReasoner",
    systemPrompt:
      "You are SpatialReasoner. Assess nearest facilities and blocked roads in <=25 words using ONLY provided metrics and valid detection IDs.",
    userPrompt: JSON.stringify({
      osm_source: osm.source,
      nearest_hospital_m: metrics.nearest_hospital_m,
      nearest_shelter_m: metrics.nearest_shelter_m,
      hazard_ids: metrics.hazard_ids,
      roads: osm.roads.slice(0, 4),
    }),
    schema: SIMPLE_AGENT_SCHEMA,
    validIds,
    inputSummary: `OSM:${osm.source}, Hosp:${metrics.nearest_hospital_m ?? "?"}m, Hazards:${metrics.hazard_ids.length}`,
    fallbackOutput: {
      key_finding: `Nearest hospital ~${metrics.nearest_hospital_m ?? "N/A"}m; ${metrics.hazard_ids.length} road/flood hazards.`,
    },
    fallbackRationale: `Nearest hospital ${metrics.nearest_hospital_m ?? "N/A"}m; ${metrics.hazard_ids.length} flood/debris hazards may block access.`,
    fallbackEvidence: metrics.hazard_ids.slice(0, 4),
    caller,
  });
}
