import type { AssumedResource } from "../geodata.ts";
import { executeStructuredAgent, validateEvidenceIds } from "./image-interpreter.ts";
import {
  PLANNER_SCHEMA,
  type AgentTraceEntry,
  type ComputedSceneMetrics,
  type JsonModelCaller,
  type ZoneCluster,
} from "./types.ts";

export interface DeterministicAssignment {
  resource_id: string;
  zone_id: string;
  why: string;
  evidence_ids: string[];
}

/**
 * Compute deterministic fallback assignments respecting Standby availability and capacity.
 */
export function buildDeterministicAssignments(
  standby: AssumedResource[],
  metrics: ComputedSceneMetrics
): DeterministicAssignment[] {
  return metrics.zones.slice(0, standby.length).map((zone, i) => {
    const prefersBoat =
      zone.id.includes("ACCESS") || metrics.class_counts.flooded_area > 0;
    const unit =
      (prefersBoat
        ? standby.find(
            (r) =>
              r.type === "Rescue Boat" &&
              !metrics.zones
                .slice(0, i)
                .some((_, k) => k < i && standby[k]?.id === r.id)
          )
        : undefined) ?? standby[i];
    return {
      resource_id: unit.id,
      zone_id: zone.id,
      why: `Assign ${unit.type} (${unit.capacity}) to #${zone.rank} ${zone.title} (score ${zone.score}).`,
      evidence_ids: zone.evidence_ids.slice(0, 3),
    };
  });
}

/**
 * Run the ResponsePlanner agent to assign standby resources to priority zones.
 */
export async function runResponsePlanner(params: {
  standby: AssumedResource[];
  metrics: ComputedSceneMetrics;
  validIds: Set<string>;
  fallbackEvidence: string[];
  caller: JsonModelCaller;
}): Promise<{
  trace: AgentTraceEntry;
  validPairs: Array<{
    unit: AssumedResource;
    zone: ZoneCluster;
    why: string;
    evidence_ids: string[];
  }>;
}> {
  const { standby, metrics, validIds, fallbackEvidence, caller } = params;
  const deterministicAssignments = buildDeterministicAssignments(standby, metrics);

  const trace = await executeStructuredAgent({
    agent: "ResponsePlanner",
    systemPrompt:
      "You are ResponsePlanner. Assign standby resources to priority zones respecting capacity. Return JSON with rationale (<=25 words), evidence_ids, and assignments [{resource_id, zone_id, why, evidence_ids}].",
    userPrompt: JSON.stringify({
      standby_resources: standby.map((r) => ({
        id: r.id,
        type: r.type,
        capacity: r.capacity,
      })),
      zones: metrics.zones,
      hazards: metrics.hazard_ids,
    }),
    schema: PLANNER_SCHEMA,
    validIds,
    inputSummary: `${standby.length} standby units, ${metrics.zones.length} zones`,
    fallbackOutput: { assignments: deterministicAssignments },
    fallbackRationale: `Assigned ${deterministicAssignments.length} standby units to top-ranked zones.`,
    fallbackEvidence,
    caller,
  });

  const rawAssignments = Array.isArray(trace.output.assignments)
    ? (trace.output.assignments as Array<Record<string, unknown>>)
    : deterministicAssignments;

  const usedResourceIds = new Set<string>();
  const validPairs: Array<{
    unit: AssumedResource;
    zone: ZoneCluster;
    why: string;
    evidence_ids: string[];
  }> = [];

  for (const raw of rawAssignments) {
    const unit = standby.find(
      (r) => r.id === String(raw.resource_id) && !usedResourceIds.has(r.id)
    );
    const zone = metrics.zones.find((z) => z.id === String(raw.zone_id));
    if (!unit || !zone) continue;
    usedResourceIds.add(unit.id);
    const ev =
      validateEvidenceIds(raw.evidence_ids, validIds) ??
      zone.evidence_ids.slice(0, 3);
    validPairs.push({
      unit,
      zone,
      why: String(raw.why || `Assigned ${unit.type} to ${zone.title}`),
      evidence_ids: ev,
    });
  }

  if (validPairs.length === 0) {
    for (const d of deterministicAssignments) {
      const unit = standby.find((r) => r.id === d.resource_id);
      const zone = metrics.zones.find((z) => z.id === d.zone_id);
      if (unit && zone) {
        validPairs.push({ unit, zone, why: d.why, evidence_ids: d.evidence_ids });
      }
    }
  }

  return { trace, validPairs };
}
