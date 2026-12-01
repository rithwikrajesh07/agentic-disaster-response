import { GoogleGenAI } from "@google/genai";
import { callWithRetry, parseAndRepairJson } from "../gemini.ts";
import {
  fetchRoute,
  type AssumedPopulation,
  type AssumedResource,
  type OsmContext,
} from "../geodata.ts";
import { haversineDistanceM, type GeoreferencedDetection } from "../georef.ts";
import type { DamageLevel, DetectionClass } from "../types.ts";
import { runDamageAnalyst } from "./damage-analyst.ts";
import { runImageInterpreter } from "./image-interpreter.ts";
import { runPrioritizer } from "./prioritizer.ts";
import { runResponsePlanner } from "./response-planner.ts";
import { runSpatialReasoner } from "./spatial-reasoner.ts";
import type {
  AgentPipelineResult,
  ComputedSceneMetrics,
  JsonModelCaller,
  ResourceAssignment,
  ZoneCluster,
} from "./types.ts";

const DAMAGE_WEIGHT: Record<DamageLevel, number> = {
  destroyed: 40,
  major: 25,
  minor: 10,
  none: 2,
};

/**
 * Deterministically compute class counts, damage counts, nearest facility
 * distances, and ranked priority zones from georeferenced detections.
 */
export function computeSceneMetrics(
  detections: GeoreferencedDetection[],
  osm: OsmContext,
  resources: AssumedResource[],
  center: { lat: number; lon: number }
): ComputedSceneMetrics {
  const class_counts: Record<DetectionClass, number> = {
    person: 0,
    vehicle: 0,
    building: 0,
    road: 0,
    flooded_area: 0,
    debris: 0,
  };
  const damage_counts: Record<DamageLevel, number> = {
    none: 0,
    minor: 0,
    major: 0,
    destroyed: 0,
  };

  for (const d of detections) {
    class_counts[d.class] = (class_counts[d.class] ?? 0) + 1;
    damage_counts[d.damage_level] = (damage_counts[d.damage_level] ?? 0) + 1;
  }

  const hazard_ids = detections
    .filter(
      (d) =>
        d.class === "flooded_area" ||
        d.class === "debris" ||
        (d.class === "road" && d.damage_level !== "none")
    )
    .map((d) => d.id);

  const hospitals = osm.facilities.filter((f) => f.kind === "hospital");
  const shelters = osm.facilities.filter((f) => f.kind === "shelter");
  const minDist = (list: typeof osm.facilities) =>
    list.length
      ? Math.round(
          Math.min(
            ...list.map((f) => haversineDistanceM(center.lat, center.lon, f.lat, f.lon))
          )
        )
      : null;

  const buckets: Array<{ key: string; title: string; items: GeoreferencedDetection[] }> = [
    {
      key: "life-safety",
      title: "Life-Safety & Stranded Persons",
      items: detections.filter((d) => d.class === "person"),
    },
    {
      key: "structural",
      title: "Structural Collapse Sector",
      items: detections.filter(
        (d) =>
          d.class === "building" &&
          (d.damage_level === "destroyed" || d.damage_level === "major")
      ),
    },
    {
      key: "access",
      title: "Flood & Road Blockage Corridor",
      items: detections.filter(
        (d) =>
          d.class === "flooded_area" ||
          d.class === "debris" ||
          (d.class === "road" && d.damage_level !== "none")
      ),
    },
    {
      key: "vehicles",
      title: "Stranded Vehicles & Minor Impact",
      items: detections.filter(
        (d) =>
          d.class === "vehicle" ||
          (d.class === "building" && d.damage_level === "minor")
      ),
    },
  ];

  const nonEmpty = buckets.filter((b) => b.items.length > 0);
  const scored = nonEmpty.map((b) => {
    const score = Math.min(
      100,
      b.items.reduce(
        (sum, d) => sum + DAMAGE_WEIGHT[d.damage_level] + (d.class === "person" ? 30 : 0),
        0
      )
    );
    const lat = Number(
      (b.items.reduce((s, d) => s + d.lat, 0) / b.items.length).toFixed(6)
    );
    const lon = Number(
      (b.items.reduce((s, d) => s + d.lon, 0) / b.items.length).toFixed(6)
    );
    const order: DamageLevel[] = ["destroyed", "major", "minor", "none"];
    const top_damage =
      order.find((lvl) => b.items.some((i) => i.damage_level === lvl)) ?? "none";

    return {
      id: `ZONE-${b.key.toUpperCase()}`,
      title: b.title,
      score,
      top_damage,
      lat,
      lon,
      evidence_ids: b.items.map((i) => i.id),
    };
  });

  scored.sort((a, b) => b.score - a.score);
  const zones: ZoneCluster[] = scored.map((z, idx) => ({ ...z, rank: idx + 1 }));

  return {
    total_detections: detections.length,
    class_counts,
    damage_counts,
    hazard_ids,
    nearest_hospital_m: minDist(hospitals),
    nearest_shelter_m: minDist(shelters),
    available_resources: resources.filter((r) => r.status === "Standby").length,
    zones,
  };
}

function defaultGeminiJsonCaller(): JsonModelCaller {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const modelName = process.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash";

  return async (systemPrompt, userPrompt, schema) => {
    if (!apiKey) {
      throw new Error("GEMINI_API_KEY is not configured.");
    }
    const ai = new GoogleGenAI({ apiKey, apiVersion: "v1beta" });
    const res = await callWithRetry(
      () =>
        ai.models.generateContent({
          model: modelName,
          contents: [{ role: "user", parts: [{ text: userPrompt }] }],
          config: {
            systemInstruction: systemPrompt,
            responseMimeType: "application/json",
            responseJsonSchema: schema,
            temperature: 0,
            maxOutputTokens: 1024,
            thinkingConfig: { thinkingBudget: 0 },
          },
        }),
      { maxRetries: 2, timeoutMs: 25000 }
    );
    return parseAndRepairJson<Record<string, unknown>>(res.text ?? "{}");
  };
}

/**
 * Coordinate all 5 cooperating agents (ImageInterpreter, DamageAnalyst,
 * SpatialReasoner, Prioritizer, ResponsePlanner), validate cited detection IDs,
 * compute OSRM/fallback routes, and return a traceable response plan.
 */
export async function runAgentPipeline(params: {
  detections: GeoreferencedDetection[];
  sceneSummary: string;
  osm: OsmContext;
  resources: AssumedResource[];
  population: AssumedPopulation;
  center: { lat: number; lon: number };
  caller?: JsonModelCaller;
  fetchImpl?: typeof fetch;
}): Promise<AgentPipelineResult> {
  const {
    detections,
    sceneSummary,
    osm,
    resources,
    population,
    center,
    caller = defaultGeminiJsonCaller(),
    fetchImpl = fetch,
  } = params;

  const metrics = computeSceneMetrics(detections, osm, resources, center);
  const validIds = new Set(detections.map((d) => d.id));
  const detBrief = detections.map((d) => ({
    id: d.id,
    class: d.class,
    damage: d.damage_level,
    lat: d.lat,
    lon: d.lon,
  }));

  if (detections.length === 0) {
    return {
      agent_trace: [
        {
          agent: "ImageInterpreter",
          status: "incomplete_fallback",
          input_summary: "0 detections",
          output: { key_finding: "No objects detected" },
          rationale: "No detections available to reason over.",
          evidence_ids: [],
        },
      ],
      priority_zones: [],
      resource_plan: [],
      analysis_incomplete: true,
    };
  }

  const topEv = detections.slice(0, 3).map((d) => d.id);

  const [interpTrace, damageTrace] = await Promise.all([
    runImageInterpreter({
      sceneSummary,
      detBrief,
      hazardCount: metrics.hazard_ids.length,
      validIds,
      fallbackEvidence: topEv,
      caller,
    }),
    runDamageAnalyst({
      damageCounts: metrics.damage_counts,
      detBrief,
      validIds,
      fallbackEvidence: metrics.zones[0]?.evidence_ids.slice(0, 4) ?? topEv,
      caller,
    }),
  ]);

  const [spatialTrace, prioritizerTrace] = await Promise.all([
    runSpatialReasoner({ osm, metrics, validIds, caller }),
    runPrioritizer({
      metrics,
      population,
      validIds,
      fallbackEvidence: topEv,
      caller,
    }),
  ]);

  const standby = resources.filter((r) => r.status === "Standby");
  const { trace: plannerTrace, validPairs } = await runResponsePlanner({
    standby,
    metrics,
    validIds,
    fallbackEvidence: topEv,
    caller,
  });

  const routes = await Promise.all(
    validPairs.map((pair) =>
      fetchRoute(
        pair.unit.base_lat,
        pair.unit.base_lon,
        pair.zone.lat,
        pair.zone.lon,
        detections,
        fetchImpl
      )
    )
  );

  const resource_plan: ResourceAssignment[] = validPairs.map((pair, idx) => ({
    resource_id: pair.unit.id,
    resource_name: pair.unit.name,
    resource_type: pair.unit.type,
    capacity: pair.unit.capacity,
    zone_id: pair.zone.id,
    zone_rank: pair.zone.rank,
    zone_title: pair.zone.title,
    why: routes[idx].route_blocked
      ? `${pair.why} [Route hazard near ${routes[idx].blocked_by_ids.join(", ")}; use boat/detour]`
      : pair.why,
    evidence_ids: pair.evidence_ids,
    route: routes[idx],
    simulated_label: "assumed/simulated",
  }));

  const agent_trace = [
    interpTrace,
    damageTrace,
    spatialTrace,
    prioritizerTrace,
    plannerTrace,
  ];

  return {
    agent_trace,
    priority_zones: metrics.zones,
    resource_plan,
    analysis_incomplete: agent_trace.some((t) => t.status === "incomplete_fallback"),
  };
}
