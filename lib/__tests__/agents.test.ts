import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  computeSceneMetrics,
  runAgentPipeline,
  type JsonModelCaller,
} from "../agents.ts";
import { getAssumedPopulation, getAssumedResources, type OsmContext } from "../geodata.ts";
import type { GeoreferencedDetection } from "../georef.ts";

const SAMPLE_OSM: OsmContext = {
  source: "cached_fallback",
  attribution: "© OpenStreetMap contributors",
  facilities: [
    {
      id: "h1",
      name: "General Hospital",
      kind: "hospital",
      lat: 13.083,
      lon: 80.272,
    },
  ],
  roads: [
    { id: "r1", name: "Main Rd", highway: "primary", lat: 13.0825, lon: 80.2708 },
  ],
};

const SAMPLE_DETECTIONS: GeoreferencedDetection[] = [
  {
    id: "det-001",
    class: "person",
    bbox: [100, 100, 140, 160],
    damage_level: "none",
    confidence: 0.94,
    lat: 13.0828,
    lon: 80.2708,
    timestamp: "2026-12-01T09:00:00Z",
  },
  {
    id: "det-002",
    class: "building",
    bbox: [200, 200, 400, 380],
    damage_level: "destroyed",
    confidence: 0.96,
    lat: 13.0826,
    lon: 80.2706,
    timestamp: "2026-12-01T09:00:00Z",
  },
  {
    id: "det-003",
    class: "flooded_area",
    bbox: [50, 300, 500, 600],
    damage_level: "major",
    confidence: 0.91,
    lat: 13.0829,
    lon: 80.271,
    timestamp: "2026-12-01T09:00:00Z",
  },
];

describe("agentic pipeline & deterministic metrics", () => {
  it("computes deterministic counts, distances, and ranked priority zones", () => {
    const resources = getAssumedResources();
    const metrics = computeSceneMetrics(SAMPLE_DETECTIONS, SAMPLE_OSM, resources, {
      lat: 13.0827,
      lon: 80.2707,
    });
    assert.equal(metrics.total_detections, 3);
    assert.equal(metrics.class_counts.person, 1);
    assert.equal(metrics.damage_counts.destroyed, 1);
    assert.ok(metrics.nearest_hospital_m !== null && metrics.nearest_hospital_m > 0);
    assert.equal(metrics.zones[0].rank, 1);
  });

  it("runs all 5 agents with mocked Gemini and validates evidence IDs", async () => {
    const mockCaller: JsonModelCaller = async (sys) => {
      if (sys.includes("ResponsePlanner")) {
        return {
          rationale: "Assigned rescue boat and ambulance to top zones.",
          evidence_ids: ["det-001", "det-003"],
          assignments: [
            {
              resource_id: "BOT-01",
              zone_id: "ZONE-STRUCTURAL",
              why: "Flooding nearby requires boat access.",
              evidence_ids: ["det-002", "det-003"],
            },
          ],
        };
      }
      return {
        rationale: "Verified hazard evidence.",
        evidence_ids: ["det-001", "det-002"],
        key_finding: "Stranded person and destroyed structure.",
      };
    };

    const offlineFetch = (async () => {
      throw new Error("Offline");
    }) as unknown as typeof fetch;

    const out = await runAgentPipeline({
      detections: SAMPLE_DETECTIONS,
      sceneSummary: "Flooded street with stranded person.",
      osm: SAMPLE_OSM,
      resources: getAssumedResources(),
      population: getAssumedPopulation(),
      center: { lat: 13.0827, lon: 80.2707 },
      caller: mockCaller,
      fetchImpl: offlineFetch,
    });

    assert.equal(out.analysis_incomplete, false);
    assert.equal(out.agent_trace.length, 5);
    assert.ok(out.agent_trace.every((t) => t.status === "ok"));
    assert.equal(out.resource_plan.length, 1);
    assert.equal(out.resource_plan[0].resource_id, "BOT-01");
  });

  it("rejects unknown evidence IDs, retries, and falls back to incomplete_fallback", async () => {
    let calls = 0;
    const badCaller: JsonModelCaller = async () => {
      calls += 1;
      return {
        rationale: "Citing hallucinated detection.",
        evidence_ids: ["det-999"],
        key_finding: "Bad ID",
      };
    };

    const offlineFetch = (async () => {
      throw new Error("Offline");
    }) as unknown as typeof fetch;

    const out = await runAgentPipeline({
      detections: SAMPLE_DETECTIONS,
      sceneSummary: "Test",
      osm: SAMPLE_OSM,
      resources: getAssumedResources(),
      population: getAssumedPopulation(),
      center: { lat: 13.0827, lon: 80.2707 },
      caller: badCaller,
      fetchImpl: offlineFetch,
    });

    // 5 agents x 2 attempts = 10 calls
    assert.equal(calls, 10);
    assert.equal(out.analysis_incomplete, true);
    assert.ok(out.agent_trace.every((t) => t.status === "incomplete_fallback"));
  });

  it("recovers on retry when hallucinated IDs are stripped/corrected on second attempt", async () => {
    const attemptBySys = new Map<string, number>();
    const retryCaller: JsonModelCaller = async (sys) => {
      const count = (attemptBySys.get(sys) ?? 0) + 1;
      attemptBySys.set(sys, count);
      if (count === 1) {
        return {
          rationale: "First attempt cites hallucinated ID.",
          evidence_ids: ["det-999"],
          key_finding: "Invalid",
        };
      }
      return {
        rationale: "Second attempt cites valid IDs only.",
        evidence_ids: ["det-001"],
        key_finding: "Valid",
        assignments: [],
      };
    };

    const offlineFetch = (async () => {
      throw new Error("Offline");
    }) as unknown as typeof fetch;

    const out = await runAgentPipeline({
      detections: SAMPLE_DETECTIONS,
      sceneSummary: "Test",
      osm: SAMPLE_OSM,
      resources: getAssumedResources(),
      population: getAssumedPopulation(),
      center: { lat: 13.0827, lon: 80.2707 },
      caller: retryCaller,
      fetchImpl: offlineFetch,
    });

    assert.equal(out.analysis_incomplete, false);
    assert.ok(out.agent_trace.every((t) => t.status === "retried_ok"));
  });

  it("handles empty detections and zero available standby resources gracefully", async () => {
    const emptyOut = await runAgentPipeline({
      detections: [],
      sceneSummary: "Empty",
      osm: SAMPLE_OSM,
      resources: getAssumedResources(),
      population: getAssumedPopulation(),
      center: { lat: 13.0827, lon: 80.2707 },
    });
    assert.equal(emptyOut.analysis_incomplete, true);
    assert.equal(emptyOut.resource_plan.length, 0);

    const allAssigned = getAssumedResources().map((r) => ({
      ...r,
      status: "Assigned" as const,
    }));
    const noResOut = await runAgentPipeline({
      detections: SAMPLE_DETECTIONS,
      sceneSummary: "Test",
      osm: SAMPLE_OSM,
      resources: allAssigned,
      population: getAssumedPopulation(),
      center: { lat: 13.0827, lon: 80.2707 },
      caller: async () => ({
        rationale: "No standby units.",
        evidence_ids: ["det-001"],
        key_finding: "OK",
        assignments: [],
      }),
    });
    assert.equal(noResOut.resource_plan.length, 0);
  });
});
