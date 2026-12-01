import type { AssumedPopulation } from "../geodata.ts";
import { executeStructuredAgent } from "./image-interpreter.ts";
import {
  SIMPLE_AGENT_SCHEMA,
  type AgentTraceEntry,
  type ComputedSceneMetrics,
  type JsonModelCaller,
} from "./types.ts";

/**
 * Run the Prioritizer agent to explain top-zone urgency from deterministic scores.
 */
export async function runPrioritizer(params: {
  metrics: ComputedSceneMetrics;
  population: AssumedPopulation;
  validIds: Set<string>;
  fallbackEvidence: string[];
  caller: JsonModelCaller;
}): Promise<AgentTraceEntry> {
  const { metrics, population, validIds, fallbackEvidence, caller } = params;
  const topZone = metrics.zones[0];
  return executeStructuredAgent({
    agent: "Prioritizer",
    systemPrompt:
      "You are Prioritizer. Explain top zone urgency in <=25 words using ONLY computed zone scores and valid detection IDs.",
    userPrompt: JSON.stringify({
      zones: metrics.zones,
      assumed_exposed_pop: population.estimated_exposed_population,
    }),
    schema: SIMPLE_AGENT_SCHEMA,
    validIds,
    inputSummary: `${metrics.zones.length} zones; top=${topZone?.id ?? "none"}`,
    fallbackOutput: { key_finding: topZone?.title ?? "No zones" },
    fallbackRationale: topZone
      ? `Zone #1 (${topZone.title}, score ${topZone.score}) prioritized first.`
      : "No priority zones identified.",
    fallbackEvidence: topZone?.evidence_ids.slice(0, 4) ?? fallbackEvidence,
    caller,
  });
}
