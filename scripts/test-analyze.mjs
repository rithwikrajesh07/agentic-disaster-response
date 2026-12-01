// API integration & offline simulation test. Never prints secrets.
import { readFileSync } from "node:fs";

const base = process.argv[2] || "http://localhost:3000";
const url = `${base}/api/analyze`;
const results = [];

async function post(body) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
  let json = null;
  try { json = await res.json(); } catch { /* non-JSON */ }
  return { status: res.status, json };
}

function check(name, pass, detail) {
  results.push({ name, result: pass ? "MATCH" : "MISMATCH", detail });
}

const img = readFileSync("public/sample-uav.jpg").toString("base64");
const meta = JSON.parse(readFileSync("data/sample-metadata.json", "utf8"));

// 1. Full end-to-end offline simulation (georef + OSM + 5 agents + OSRM/detour)
const t0 = Date.now();
const sim = await post({
  imageBase64: `data:image/jpeg;base64,${img}`,
  metadata: meta,
  simulate: true,
});
check(
  "offline simulation end-to-end",
  sim.status === 200 &&
    sim.json?.mode === "offline_simulation" &&
    sim.json?.detections?.length === 7 &&
    sim.json?.agent_trace?.length === 5 &&
    sim.json?.priority_zones?.length >= 3 &&
    sim.json?.resource_plan?.length >= 1 &&
    sim.json?.synthetic_eval?.passesTarget === true,
  `HTTP ${sim.status}, dets=${sim.json?.detections?.length}, agents=${sim.json?.agent_trace?.length}, zones=${sim.json?.priority_zones?.length}, plan=${sim.json?.resource_plan?.length}, osm=${sim.json?.osm_context?.source}, ${Date.now() - t0}ms`
);

// 2. Bad file type
const r2 = await post({ imageBase64: "data:application/pdf;base64,JVBERi0xLjQK", metadata: {} });
check("bad file type rejected", r2.status === 415 && !!r2.json?.error, `HTTP ${r2.status}`);

// 3. Oversized image
const big = "A".repeat(5_500_000);
const r3 = await post({ imageBase64: `data:image/jpeg;base64,${big}`, metadata: {} });
check("oversized image rejected", r3.status === 413 && !!r3.json?.error, `HTTP ${r3.status}`);

// 4. Invalid coordinates & invalid bounds
const r4 = await post({ imageBase64: "data:image/jpeg;base64,AA==", metadata: { lat: 120 } });
check("invalid lat rejected", r4.status === 400, `HTTP ${r4.status}: ${r4.json?.error}`);

const r5 = await post({
  imageBase64: "data:image/jpeg;base64,AA==",
  georefMode: "georeferenced",
  bounds: { west: 80.3, south: 13.0, east: 80.2, north: 13.1 },
});
check("invalid bounds rejected", r5.status === 400, `HTTP ${r5.status}: ${r5.json?.error}`);

// 5. Missing image / invalid JSON
const r6 = await post({ metadata: {} });
check("missing image rejected", r6.status === 400, `HTTP ${r6.status}`);
const r7 = await post("not json");
check("invalid JSON rejected", r7.status === 400, `HTTP ${r7.status}`);

console.table(results);
if (results.some((r) => r.result !== "MATCH")) {
  process.exitCode = 1;
}
