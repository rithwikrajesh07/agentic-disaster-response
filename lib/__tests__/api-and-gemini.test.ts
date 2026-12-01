import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { callWithRetry, parseAndRepairJson } from "../gemini.ts";
import { toCsv, toGeoJson } from "../georef.ts";
import { derivePriorityZones } from "../../components/dashboard/types.ts";
import type { UavMetadata } from "../types.ts";

const META: UavMetadata = {
  lat: 13.0827,
  lon: 80.2707,
  altitude_m: 120,
  yaw_deg: 25,
  pitch_deg: -65,
  roll_deg: 0,
  fov_deg: 73.7,
  image_w: 1376,
  image_h: 768,
  timestamp: "2026-12-01T09:00:00Z",
};

describe("gemini JSON repair & retry logic", () => {
  it("repairs markdown fences, trailing commas, and truncated arrays", () => {
    const fenced = "```json\n{\"a\": 1, \"b\": [1, 2,],}\n```";
    assert.deepEqual(parseAndRepairJson(fenced), { a: 1, b: [1, 2] });

    const truncated =
      '{"scene_summary":"ok","detections":[{"class":"person","bbox":[1,2,3,4]},{"class":"road"';
    const repaired = parseAndRepairJson<{ detections: unknown[] }>(truncated);
    assert.equal(repaired.detections.length, 1);

    assert.throws(() => parseAndRepairJson("not json at all"));
  });

  it("retries transient 429 once and skips retry on daily PerDay quota errors", async () => {
    let transientCalls = 0;
    const ok = await callWithRetry(
      async () => {
        transientCalls += 1;
        if (transientCalls === 1) throw new Error("429 RESOURCE_EXHAUSTED");
        return "recovered";
      },
      { maxRetries: 2, baseDelayMs: 10, timeoutMs: 1000 }
    );
    assert.equal(ok, "recovered");
    assert.equal(transientCalls, 2);

    let dailyCalls = 0;
    await assert.rejects(
      () =>
        callWithRetry(
          async () => {
            dailyCalls += 1;
            throw new Error("GenerateRequestsPerDayPerProjectPerModel-FreeTier");
          },
          { maxRetries: 3, baseDelayMs: 10, timeoutMs: 1000 }
        ),
      /PerDay/
    );
    assert.equal(dailyCalls, 1);
  });
});

describe("dashboard scoring & CSV/GeoJSON edge cases", () => {
  it("derives ranked priority zones and handles empty detections", () => {
    assert.deepEqual(derivePriorityZones([]), []);
    const zones = derivePriorityZones([
      {
        id: "det-001",
        class: "person",
        bbox: [10, 10, 30, 40],
        damage_level: "none",
        confidence: 0.9,
        lat: 13.0827,
        lon: 80.2707,
        timestamp: "2026-12-01T09:00:00Z",
      },
      {
        id: "det-002",
        class: "vehicle",
        bbox: [50, 50, 90, 90],
        damage_level: "minor",
        confidence: 0.85,
        lat: 13.0828,
        lon: 80.2708,
        timestamp: "2026-12-01T09:00:00Z",
      },
    ]);
    assert.equal(zones.length, 2);
    assert.equal(zones[0].rank, 1);
    assert.equal(zones[0].id, "ZONE-LIFE-SAFETY");
  });

  it("escapes commas and quotes in CSV and handles empty GeoJSON", () => {
    const csv = toCsv([
      {
        id: "det-001",
        class: "building",
        bbox: [0, 0, 10, 10],
        damage_level: "destroyed",
        confidence: 0.95,
        lat: 13.0827,
        lon: 80.2707,
        timestamp: "2026-12-01T09:00:00Z",
        description: 'Roof "collapsed", urgent',
      },
    ]);
    assert.ok(csv.includes('"Roof ""collapsed"", urgent"'));
    const emptyFc = toGeoJson([], META, "uav_oblique");
    assert.equal(emptyFc.features.length, 0);
  });
});
