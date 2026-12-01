import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  evaluateGeoref,
  evaluateRealPoints,
  georeferenceDetections,
  haversineDistanceM,
  latLonToPixelCamera,
  pixelToLatLonBounds,
  pixelToLatLonCamera,
  toCsv,
  toGeoJson,
} from "../georef.ts";
import type { Detection, UavMetadata } from "../types.ts";

// Small in-test fixture for georeferenced-imagery mode (no image file added to public/)
const FIXTURE_IMAGE_SIZE = { width: 1000, height: 800 };
const FIXTURE_BOUNDS = {
  west: 80.268,
  south: 13.08,
  east: 80.272,
  north: 13.084,
};

const SAMPLE_META: UavMetadata = {
  lat: 13.0827,
  lon: 80.2707,
  altitude_m: 120,
  yaw_deg: 25,
  pitch_deg: -65,
  roll_deg: 0,
  fov_deg: 73.7,
  image_w: 1280,
  image_h: 720,
  timestamp: "2026-12-01T09:00:00Z",
};

describe("georeferenced-imagery linear interpolation", () => {
  it("maps image corners to exact geographic bounds", () => {
    const topLeft = pixelToLatLonBounds(
      0,
      0,
      FIXTURE_IMAGE_SIZE.width,
      FIXTURE_IMAGE_SIZE.height,
      FIXTURE_BOUNDS
    );
    assert.equal(topLeft.lon, FIXTURE_BOUNDS.west);
    assert.equal(topLeft.lat, FIXTURE_BOUNDS.north);

    const bottomRight = pixelToLatLonBounds(
      FIXTURE_IMAGE_SIZE.width,
      FIXTURE_IMAGE_SIZE.height,
      FIXTURE_IMAGE_SIZE.width,
      FIXTURE_IMAGE_SIZE.height,
      FIXTURE_BOUNDS
    );
    assert.equal(bottomRight.lon, FIXTURE_BOUNDS.east);
    assert.equal(bottomRight.lat, FIXTURE_BOUNDS.south);
  });

  it("maps image center to midpoint of bounds", () => {
    const center = pixelToLatLonBounds(
      FIXTURE_IMAGE_SIZE.width / 2,
      FIXTURE_IMAGE_SIZE.height / 2,
      FIXTURE_IMAGE_SIZE.width,
      FIXTURE_IMAGE_SIZE.height,
      FIXTURE_BOUNDS
    );
    assert.ok(Math.abs(center.lon - 80.27) < 1e-9);
    assert.ok(Math.abs(center.lat - 13.082) < 1e-9);
  });
});

describe("UAV pinhole camera model", () => {
  it("maps nadir center pixel directly to UAV lat/lon", () => {
    const nadirMeta: UavMetadata = {
      ...SAMPLE_META,
      yaw_deg: 0,
      pitch_deg: -90,
      roll_deg: 0,
    };
    const res = pixelToLatLonCamera(
      nadirMeta.image_w / 2,
      nadirMeta.image_h / 2,
      nadirMeta
    );
    assert.ok(Math.abs(res.lat - nadirMeta.lat) < 1e-6);
    assert.ok(Math.abs(res.lon - nadirMeta.lon) < 1e-6);
  });

  it("round-trips pixel -> lat/lon -> pixel within 0.5 px", () => {
    const px = 420;
    const py = 510;
    const ground = pixelToLatLonCamera(px, py, SAMPLE_META);
    const back = latLonToPixelCamera(ground.lat, ground.lon, SAMPLE_META);
    assert.ok(back !== null);
    assert.ok(Math.abs(back.px - px) < 0.5);
    assert.ok(Math.abs(back.py - py) < 0.5);
  });

  it("passes synthetic validation within 10 m target under realistic GNSS/attitude noise", () => {
    const evalRes = evaluateGeoref(SAMPLE_META, {
      numPoints: 50,
      gnssNoiseM: 2.0,
      attitudeNoiseDeg: 1.0,
      seed: 123,
    });
    assert.equal(evalRes.label, "synthetic validation");
    assert.equal(evalRes.numPoints, 50);
    assert.ok(
      evalRes.meanErrorM <= 10,
      `Expected meanErrorM <= 10, got ${evalRes.meanErrorM}`
    );
    assert.equal(evalRes.passesTarget, true);
  });
});

describe("detection georeferencing, real validation & export", () => {
  const sampleDetections: Detection[] = [
    {
      id: "det-1",
      class: "building",
      bbox: [400, 300, 600, 500],
      damage_level: "destroyed",
      confidence: 0.95,
      description: "Collapsed roof",
    },
  ];

  it("georeferences detections in georeferenced mode using bounds", () => {
    const meta: UavMetadata = {
      ...SAMPLE_META,
      image_w: FIXTURE_IMAGE_SIZE.width,
      image_h: FIXTURE_IMAGE_SIZE.height,
    };
    const out = georeferenceDetections(
      sampleDetections,
      meta,
      "georeferenced",
      FIXTURE_BOUNDS
    );
    assert.equal(out.length, 1);
    assert.ok(Math.abs(out[0].lon - 80.27) < 1e-6);
    assert.ok(Math.abs(out[0].lat - 13.082) < 1e-6);
    assert.equal(out[0].timestamp, meta.timestamp);
  });

  it("computes real validation mean positional error in metres", () => {
    const meta: UavMetadata = {
      ...SAMPLE_META,
      image_w: FIXTURE_IMAGE_SIZE.width,
      image_h: FIXTURE_IMAGE_SIZE.height,
    };
    const exactCenter = pixelToLatLonBounds(
      500,
      400,
      FIXTURE_IMAGE_SIZE.width,
      FIXTURE_IMAGE_SIZE.height,
      FIXTURE_BOUNDS
    );
    const summary = evaluateRealPoints(
      [{ id: "pt-1", px: 500, py: 400, trueLat: exactCenter.lat, trueLon: exactCenter.lon }],
      meta,
      "georeferenced",
      FIXTURE_BOUNDS
    );
    assert.equal(summary.label, "validation on real imagery, 1 points");
    assert.ok(summary.meanErrorM < 0.01);
    assert.equal(summary.passesTarget, true);
    assert.ok(haversineDistanceM(exactCenter.lat, exactCenter.lon, exactCenter.lat, exactCenter.lon) === 0);
  });

  it("exports valid GeoJSON FeatureCollection and CSV", () => {
    const georefed = georeferenceDetections(sampleDetections, SAMPLE_META, "uav_oblique");
    const fc = toGeoJson(georefed, SAMPLE_META, "uav_oblique");
    assert.equal(fc.type, "FeatureCollection");
    assert.equal(fc.features.length, 1);
    assert.equal(fc.features[0].geometry.type, "Point");
    assert.equal(fc.features[0].geometry.coordinates[0], georefed[0].lon);

    const csv = toCsv(georefed);
    const lines = csv.split("\n");
    assert.equal(lines.length, 2);
    assert.ok(lines[0].startsWith("id,class,damage_level,confidence,lat,lon"));
    assert.ok(lines[1].includes("det-1,building,destroyed"));
  });
});
