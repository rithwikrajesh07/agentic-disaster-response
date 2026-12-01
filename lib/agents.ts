import { GoogleGenAI } from "@google/genai";
import { callWithRetry, parseAndRepairJson } from "./gemini.ts";
import {
  fetchRoute,
  type AssumedPopulation,
  type AssumedResource,
  type OsmContext,
  type RouteResult,
} from "./geodata.ts";
import { haversineDistanceM, type GeoreferencedDetection } from "./georef.ts";
import type { DamageLevel, DetectionClass } from "./types.ts";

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

export interface AgentPipelineResult {
  agent_trace: AgentTraceEntry[];
  priority_zones: ZoneCluster[];
  resource_plan: ResourceAssignment[];
  analysis_incomplete: boolean;
}

export type JsonModelCaller = (
  systemPrompt: string,
  userPrompt: string,
  schema: Record<string, unknown>
) => Promise<Record<string, unknown>>;

const DAMAGE_WEIGHT: Record<DamageLevel, number> = {
  destroyed: 40,
  major: 25,
  minor: 10,
  none: 2,
};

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
          Math.min(...list.map((f) => haversineDistanceM(center.lat, center.lon, f.lat, f.lon)))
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

const SIMPLE_AGENT_SCHEMA = {
  type: "object",
  properties: {
    rationale: { type: "string" },
    evidence_ids: { type: "array", items: { type: "string" } },
    key_finding: { type: "string" },
  },
  required: ["rationale", "evidence_ids", "key_finding"],
};

const PLANNER_SCHEMA = {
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

function validateEvidenceIds(ids: unknown, validSet: Set<string>): string[] | null {
  if (!Array.isArray(ids)) return null;
  const cleaned = ids.map((v) => String(v));
  if (cleaned.some((id) => !validSet.has(id))) return null;
  return cleaned;
}

async function runSingleAgent(
  agent: AgentTraceEntry["agent"],
  systemPrompt: string,
  userPrompt: string,
  schema: Record<string, unknown>,
  validIds: Set<string>,
  inputSummary: string,
  fallbackOutput: Record<string, unknown>,
  fallbackRationale: string,
  fallbackEvidence: string[],
  caller: JsonModelCaller
): Promise<AgentTraceEntry> {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const out = await caller(
        systemPrompt,
        attempt === 0
          ? userPrompt
          : `${userPrompt}\nIMPORTANT: Only cite detection IDs from [${Array.from(validIds).join(", ")}].`,
        schema
      );
      const ev = validateEvidenceIds(out.evidence_ids, validIds);
      if (!ev) continue;
      if (Array.isArray(out.assignments)) {
        const allAssignValid = out.assignments.every((a) => {
          const item = a as Record<string, unknown>;
          return validateEvidenceIds(item.evidence_ids, validIds) !== null;
        });
        if (!allAssignValid) continue;
      }
      return {
        agent,
        status: attempt === 0 ? "ok" : "retried_ok",
        input_summary: inputSummary,
        output: out,
        rationale: String(out.rationale ?? fallbackRationale).slice(0, 220),
        evidence_ids: ev,
      };
    } catch {
      /* retry once */
    }
  }

  return {
    agent,
    status: "incomplete_fallback",
    input_summary: inputSummary,
    output: fallbackOutput,
    rationale: `Analysis incomplete (fallback): ${fallbackRationale}`,
    evidence_ids: fallbackEvidence,
  };
}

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

  // Stage 1: ImageInterpreter & DamageAnalyst in parallel
  const [interpTrace, damageTrace] = await Promise.all([
    runSingleAgent(
      "ImageInterpreter",
      "You are ImageInterpreter. Summarize primary hazards in <=25 words. Return JSON with rationale, evidence_ids (only valid IDs), key_finding.",
      JSON.stringify({ sceneSummary, detections: detBrief }),
      SIMPLE_AGENT_SCHEMA,
      validIds,
      `${detections.length} detections; ${metrics.hazard_ids.length} hazards`,
      { key_finding: sceneSummary },
      sceneSummary,
      topEv,
      caller
    ),
    runSingleAgent(
      "DamageAnalyst",
      "You are DamageAnalyst. Summarize infrastructure damage severity in <=25 words using ONLY provided counts and valid detection IDs.",
      JSON.stringify({ damage_counts: metrics.damage_counts, detections: detBrief }),
      SIMPLE_AGENT_SCHEMA,
      validIds,
      `Destroyed:${metrics.damage_counts.destroyed}, Major:${metrics.damage_counts.major}`,
      { key_finding: `Destroyed: ${metrics.damage_counts.destroyed}, Major: ${metrics.damage_counts.major}` },
      `Observed ${metrics.damage_counts.destroyed} destroyed and ${metrics.damage_counts.major} major structures.`,
      metrics.zones[0]?.evidence_ids.slice(0, 4) ?? topEv,
      caller
    ),
  ]);

  // Stage 2: SpatialReasoner & Prioritizer in parallel
  const [spatialTrace, prioritizerTrace] = await Promise.all([
    runSingleAgent(
      "SpatialReasoner",
      "You are SpatialReasoner. Assess nearest facilities and blocked roads in <=25 words using ONLY provided metrics and valid detection IDs.",
      JSON.stringify({
        osm_source: osm.source,
        nearest_hospital_m: metrics.nearest_hospital_m,
        nearest_shelter_m: metrics.nearest_shelter_m,
        hazard_ids: metrics.hazard_ids,
        roads: osm.roads.slice(0, 4),
      }),
      SIMPLE_AGENT_SCHEMA,
      validIds,
      `OSM:${osm.source}, Hosp:${metrics.nearest_hospital_m ?? "?"}m, Hazards:${metrics.hazard_ids.length}`,
      { key_finding: `Nearest hospital ~${metrics.nearest_hospital_m ?? "N/A"}m; ${metrics.hazard_ids.length} road/flood hazards.` },
      `Nearest hospital ${metrics.nearest_hospital_m ?? "N/A"}m; ${metrics.hazard_ids.length} flood/debris hazards may block access.`,
      metrics.hazard_ids.slice(0, 4),
      caller
    ),
    runSingleAgent(
      "Prioritizer",
      "You are Prioritizer. Explain top zone urgency in <=25 words using ONLY computed zone scores and valid detection IDs.",
      JSON.stringify({
        zones: metrics.zones,
        assumed_exposed_pop: population.estimated_exposed_population,
      }),
      SIMPLE_AGENT_SCHEMA,
      validIds,
      `${metrics.zones.length} zones; top=${metrics.zones[0]?.id ?? "none"}`,
      { key_finding: metrics.zones[0]?.title ?? "No zones" },
      metrics.zones[0]
        ? `Zone #1 (${metrics.zones[0].title}, score ${metrics.zones[0].score}) prioritized first.`
        : "No priority zones identified.",
      metrics.zones[0]?.evidence_ids.slice(0, 4) ?? topEv,
      caller
    ),
  ]);

  // Stage 3: ResponsePlanner (respects Standby resource availability & capacity)
  const standby = resources.filter((r) => r.status === "Standby");
  const deterministicAssignments = metrics.zones.slice(0, standby.length).map((zone, i) => {
    const prefersBoat =
      zone.id.includes("ACCESS") || metrics.class_counts.flooded_area > 0;
    const unit =
      (prefersBoat
        ? standby.find((r) => r.type === "Rescue Boat" && !metrics.zones.slice(0, i).some((_, k) => k < i && standby[k]?.id === r.id))
        : undefined) ?? standby[i];
    return {
      resource_id: unit.id,
      zone_id: zone.id,
      why: `Assign ${unit.type} (${unit.capacity}) to #${zone.rank} ${zone.title} (score ${zone.score}).`,
      evidence_ids: zone.evidence_ids.slice(0, 3),
    };
  });

  const plannerTrace = await runSingleAgent(
    "ResponsePlanner",
    "You are ResponsePlanner. Assign standby resources to priority zones respecting capacity. Return JSON with rationale (<=25 words), evidence_ids, and assignments [{resource_id, zone_id, why, evidence_ids}].",
    JSON.stringify({
      standby_resources: standby.map((r) => ({
        id: r.id,
        type: r.type,
        capacity: r.capacity,
      })),
      zones: metrics.zones,
      hazards: metrics.hazard_ids,
    }),
    PLANNER_SCHEMA,
    validIds,
    `${standby.length} standby units, ${metrics.zones.length} zones`,
    { assignments: deterministicAssignments },
    `Assigned ${deterministicAssignments.length} standby units to top-ranked zones.`,
    topEv,
    caller
  );

  // Build validated ResourceAssignments + OSRM/straight-line routes in parallel
  const rawAssignments = Array.isArray(plannerTrace.output.assignments)
    ? (plannerTrace.output.assignments as Array<Record<string, unknown>>)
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
    const ev = validateEvidenceIds(raw.evidence_ids, validIds) ?? zone.evidence_ids.slice(0, 3);
    validPairs.push({
      unit,
      zone,
      why: String(raw.why || `Assigned ${unit.type} to ${zone.title}`),
      evidence_ids: ev,
    });
  }

  // Fallback to deterministic assignments if model returned 0 valid pairs
  if (validPairs.length === 0) {
    for (const d of deterministicAssignments) {
      const unit = standby.find((r) => r.id === d.resource_id);
      const zone = metrics.zones.find((z) => z.id === d.zone_id);
      if (unit && zone) {
        validPairs.push({ unit, zone, why: d.why, evidence_ids: d.evidence_ids });
      }
    }
  }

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
  const analysis_incomplete = agent_trace.some(
    (t) => t.status === "incomplete_fallback"
  );

  return {
    agent_trace,
    priority_zones: metrics.zones,
    resource_plan,
    analysis_incomplete,
  };
}
