// Phase 2 API smoke test. Never prints secrets.
// Usage: node scripts/test-analyze.mjs [baseUrl]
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

// 1. Sample image -> detections
const img = readFileSync("public/sample-uav.jpg").toString("base64");
const meta = JSON.parse(readFileSync("data/sample-metadata.json", "utf8"));
const t0 = Date.now();
const r1 = await post({ imageBase64: `data:image/jpeg;base64,${img}`, metadata: meta });
const dets = r1.json?.detections ?? [];
check(
  "sample -> detections",
  r1.status === 200 && Array.isArray(dets) && dets.length > 0,
  `HTTP ${r1.status}, ${dets.length} detections, model=${r1.json?.model}, ${Date.now() - t0}ms` +
    (r1.json?.error ? `, error=${r1.json.error}` : "")
);
if (dets.length) {
  const valid = dets.every(
    (d) => Array.isArray(d.bbox) && d.bbox.length === 4 && d.bbox[2] > d.bbox[0] && d.bbox[3] > d.bbox[1]
  );
  check("bboxes valid pixel coords", valid, JSON.stringify(dets.slice(0, 3).map((d) => [d.class, d.damage_level, d.bbox])));
  console.log("scene_summary:", r1.json.scene_summary);
}

// 2. Bad file type
const r2 = await post({ imageBase64: "data:application/pdf;base64,JVBERi0xLjQK", metadata: {} });
check("bad file type rejected", r2.status === 415 && !!r2.json?.error, `HTTP ${r2.status}: ${r2.json?.error}`);

// 3. Oversized image
const big = "A".repeat(5_500_000);
const r3 = await post({ imageBase64: `data:image/jpeg;base64,${big}`, metadata: {} });
check("oversized image rejected", r3.status === 413 && !!r3.json?.error, `HTTP ${r3.status}: ${r3.json?.error}`);

// 4. Missing image / invalid JSON
const r4 = await post({ metadata: {} });
check("missing image rejected", r4.status === 400, `HTTP ${r4.status}: ${r4.json?.error}`);
const r5 = await post("not json");
check("invalid JSON rejected", r5.status === 400, `HTTP ${r5.status}: ${r5.json?.error}`);

console.table(results);
