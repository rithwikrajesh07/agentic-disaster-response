import { executeStructuredAgent, type DetectionBrief } from "./image-interpreter.ts";
import { SIMPLE_AGENT_SCHEMA, type AgentTraceEntry, type JsonModelCaller } from "./types.ts";
import type { DamageLevel } from "../types.ts";

/**
 * Run the DamageAnalyst agent to assess structural and infrastructure damage severity.
 */
export async function runDamageAnalyst(params: {
  damageCounts: Record<DamageLevel, number>;
  detBrief: DetectionBrief[];
  validIds: Set<string>;
  fallbackEvidence: string[];
  caller: JsonModelCaller;
}): Promise<AgentTraceEntry> {
  const { damageCounts, detBrief, validIds, fallbackEvidence, caller } = params;
  return executeStructuredAgent({
    agent: "DamageAnalyst",
    systemPrompt:
      "You are DamageAnalyst. Summarize infrastructure damage severity in <=25 words using ONLY provided counts and valid detection IDs.",
    userPrompt: JSON.stringify({ damage_counts: damageCounts, detections: detBrief }),
    schema: SIMPLE_AGENT_SCHEMA,
    validIds,
    inputSummary: `Destroyed:${damageCounts.destroyed}, Major:${damageCounts.major}`,
    fallbackOutput: {
      key_finding: `Destroyed: ${damageCounts.destroyed}, Major: ${damageCounts.major}`,
    },
    fallbackRationale: `Observed ${damageCounts.destroyed} destroyed and ${damageCounts.major} major structures.`,
    fallbackEvidence,
    caller,
  });
}
