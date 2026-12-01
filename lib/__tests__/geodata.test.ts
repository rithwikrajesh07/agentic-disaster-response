import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  detectBlockedRoute,
  fetchOsmContext,
  fetchRoute,
  getAssumedPopulation,
  getAssumedResources,
} from "../geodata.ts";
import type { GeoreferencedDetection } from "../georef.ts";

describe("geodata: OSM Overpass & fallback", () => {
  it("falls back to cached OSM data on Overpass timeout or error", async () => {
    const failingFetch = (async () => {
      throw new Error("Simulated timeout");
    }) as unknown as typeof fetch;

    const ctx = await fetchOsmContext(13.0827, 80.2707, 1500, failingFetch);
    assert.equal(ctx.source, "cached_fallback");
    assert.equal(ctx.attribution, "© OpenStreetMap contributors");
    assert.ok(ctx.facilities.length > 0);
    assert.ok(ctx.roads.length > 0);
  });

  it("parses live Overpass response when available", async () => {
    const okFetch = (async () =>
      new Response(
        JSON.stringify({
          elements: [
            {
              id: 101,
              lat: 13.083,
              lon: 80.271,
              tags: { amenity: "hospital", name: "Test General Hospital" },
            },
            {
              id: 202,
              center: { lat: 13.082, lon: 80.272 },
              tags: { highway: "primary", name: "Main Avenue" },
            },
          ],
        }),
        { status: 200 }
      )) as unknown as typeof fetch;

    const ctx = await fetchOsmContext(13.0827, 80.2707, 1500, okFetch);
    assert.equal(ctx.source, "overpass_live");
    assert.equal(ctx.facilities[0].name, "Test General Hospital");
    assert.equal(ctx.roads[0].name, "Main Avenue");
  });
});

describe("geodata: OSRM routing & blocked-route detection", () => {
  const floodHazard: GeoreferencedDetection = {
    id: "det-001",
    class: "flooded_area",
    bbox: [10, 10, 50, 50],
    damage_level: "major",
    confidence: 0.9,
    lat: 13.083,
    lon: 80.271,
    timestamp: "2026-12-01T09:00:00Z",
  };

  it("falls back to straight-line route when OSRM fails", async () => {
    const failingFetch = (async () =>
      new Response("Service Unavailable", { status: 503 })) as unknown as typeof fetch;

    const route = await fetchRoute(
      13.082,
      80.27,
      13.084,
      80.272,
      [floodHazard],
      failingFetch
    );
    assert.equal(route.source, "straight_line_fallback");
    assert.equal(route.coordinates.length, 2);
    assert.ok(route.distance_m > 0);
  });

  it("flags route_blocked when route passes near flood or debris hazard", () => {
    const blk = detectBlockedRoute(
      [
        [13.082, 80.27],
        [13.083, 80.271], // exact match with floodHazard
        [13.084, 80.272],
      ],
      [floodHazard]
    );
    assert.equal(blk.route_blocked, true);
    assert.deepEqual(blk.blocked_by_ids, ["det-001"]);
  });

  it("labels mock resources and population as assumed/simulated", () => {
    const res = getAssumedResources();
    const pop = getAssumedPopulation();
    assert.ok(res.length > 0);
    assert.ok(res.every((r) => r.simulated_label === "assumed/simulated"));
    assert.equal(pop.label, "assumed/simulated");
  });
});
