import { NextRequest, NextResponse } from "next/server";
import { runAgentPipeline, type JsonModelCaller } from "@/lib/agents";
import {
  validateAnalyzePayload,
  ValidationError,
} from "@/lib/analyze-validation";
import { detectObjectsInImage } from "@/lib/gemini";
import {
  fetchOsmContext,
  getAssumedPopulation,
  getAssumedResources,
} from "@/lib/geodata";
import { evaluateGeoref, georeferenceDetections } from "@/lib/georef";
import { AnalyzeResponse, Detection } from "@/lib/types";

export const maxDuration = 120;

function getSimulatedDetections(
  imageW: number,
  imageH: number
): { detections: Detection[]; scene_summary: string } {
  const sx = (v: number) => Math.round((v / 1376) * imageW);
  const sy = (v: number) => Math.round((v / 768) * imageH);
  return {
    scene_summary:
      "OFFLINE SIMULATION: Coastal residential street with roof collapse, flooded corridor, debris blockage, and stranded persons awaiting rescue.",
    detections: [
      {
        id: "det-001",
        class: "building",
        bbox: [sx(0), sy(465), sx(475), sy(765)],
        damage_level: "destroyed",
        confidence: 0.96,
        description: "Collapsed timber roof structure",
      },
      {
        id: "det-002",
        class: "building",
        bbox: [sx(180), sy(370), sx(640), sy(545)],
        damage_level: "major",
        confidence: 0.93,
        description: "Severe roof shingle & decking damage",
      },
      {
        id: "det-003",
        class: "person",
        bbox: [sx(520), sy(255), sx(600), sy(305)],
        damage_level: "none",
        confidence: 0.94,
        description: "Stranded persons on intact rooftop",
      },
      {
        id: "det-004",
        class: "person",
        bbox: [sx(715), sy(390), sx(780), sy(450)],
        damage_level: "none",
        confidence: 0.91,
        description: "People on dry ground patch",
      },
      {
        id: "det-005",
        class: "flooded_area",
        bbox: [sx(610), sy(360), sx(1320), sy(765)],
        damage_level: "major",
        confidence: 0.95,
        description: "Flooded main road corridor",
      },
      {
        id: "det-006",
        class: "debris",
        bbox: [sx(775), sy(290), sx(1150), sy(415)],
        damage_level: "major",
        confidence: 0.92,
        description: "Storm debris blocking roadway",
      },
      {
        id: "det-007",
        class: "vehicle",
        bbox: [sx(825), sy(435), sx(915), sy(510)],
        damage_level: "minor",
        confidence: 0.9,
        description: "Stranded SUV in floodwater",
      },
    ],
  };
}

const SIMULATED_AGENT_CALLER: JsonModelCaller = async (sys, user) => {
  if (sys.includes("ResponsePlanner")) {
    return {
      rationale:
        "Simulated dispatch: Rescue Boat to flooded life-safety zone; USAR to collapse sector.",
      evidence_ids: ["det-001", "det-003", "det-005"],
      assignments: [
        {
          resource_id: "BOT-01",
          zone_id: "ZONE-LIFE-SAFETY",
          why: "Flooding (det-005) blocks road; swiftwater skiff reaches rooftop evacuees (det-003).",
          evidence_ids: ["det-003", "det-005"],
        },
        {
          resource_id: "SAR-01",
          zone_id: "ZONE-STRUCTURAL",
          why: "Collapsed roof (det-001) and major structural damage (det-002) require USAR sweep.",
          evidence_ids: ["det-001", "det-002"],
        },
      ],
    };
  }
  const parsed = JSON.parse(user) as { detections?: Array<{ id: string }> };
  const ids = (parsed.detections ?? []).slice(0, 3).map((d) => d.id);
  const safeIds = ids.length ? ids : ["det-001"];
  return {
    rationale: "Offline simulation summary grounded in real georeferenced detection IDs.",
    evidence_ids: safeIds,
    key_finding: "Simulated agent evaluation completed.",
  };
};

export async function POST(req: NextRequest) {
  console.log("env check:", !!process.env.GEMINI_API_KEY, Object.keys(process.env).filter(k => k.toLowerCase().includes("gemini")));
  const reqStart = Date.now();
  try {
    let body: Record<string, unknown>;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json(
        { error: "Request body must be valid JSON." },
        { status: 400 }
      );
    }

    const {
      imageBase64,
      mimeType,
      metadata,
      used_defaults,
      georefMode,
      bounds,
      simulate,
    } = validateAnalyzePayload(body);

    const center =
      georefMode === "georeferenced" && bounds
        ? {
            lat: (bounds.south + bounds.north) / 2,
            lon: (bounds.west + bounds.east) / 2,
          }
        : { lat: metadata.lat, lon: metadata.lon };

    const [vision, osm_context] = await Promise.all([
      simulate
        ? Promise.resolve({
            ...getSimulatedDetections(metadata.image_w, metadata.image_h),
            model: "offline-simulation",
            dropped_count: 0,
            duration_ms: 5,
          })
        : detectObjectsInImage(imageBase64, mimeType, metadata),
      fetchOsmContext(center.lat, center.lon, 1500),
    ]);

    const georeferenced = georeferenceDetections(
      vision.detections,
      metadata,
      georefMode,
      bounds
    );
    const synthetic_eval = evaluateGeoref(metadata);
    const resources = getAssumedResources();
    const population = getAssumedPopulation();

    const agentResult = await runAgentPipeline({
      detections: georeferenced,
      sceneSummary: vision.scene_summary,
      osm: osm_context,
      resources,
      population,
      center,
      caller: simulate ? SIMULATED_AGENT_CALLER : undefined,
    });

    const payload: AnalyzeResponse = {
      mode: simulate ? "offline_simulation" : "live_gemini",
      detections: georeferenced,
      metadata,
      used_defaults,
      model: vision.model,
      scene_summary: vision.scene_summary,
      georef_mode: georefMode,
      bounds,
      synthetic_eval,
      dropped_count: vision.dropped_count,
      duration_ms: Date.now() - reqStart,
      osm_context,
      population,
      agent_trace: agentResult.agent_trace,
      priority_zones: agentResult.priority_zones,
      resource_plan: agentResult.resource_plan,
      analysis_incomplete: agentResult.analysis_incomplete,
    };

    return NextResponse.json(payload, { status: 200 });
  } catch (err) {
    if (err instanceof ValidationError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    const rawMsg = err instanceof Error ? err.message : "Analysis failed.";
    if (rawMsg.includes("GEMINI_API_KEY")) {
      return NextResponse.json(
        { error: "GEMINI_API_KEY is not configured on the server." },
        { status: 500 }
      );
    }
    if (rawMsg.includes("429") || rawMsg.includes("RESOURCE_EXHAUSTED")) {
      return NextResponse.json(
        {
          error:
            "Gemini API quota/rate limit reached (429). Try again later or switch GEMINI_MODEL.",
        },
        { status: 429 }
      );
    }
    return NextResponse.json(
      { error: "Upstream analysis service failed. Please retry." },
      { status: 502 }
    );
  }
}
