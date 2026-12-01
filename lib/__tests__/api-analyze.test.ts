import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  resolveAndValidateMetadata,
  validateAnalyzePayload,
  ValidationError,
} from "../analyze-validation.ts";
import { detectObjectsInImage } from "../gemini.ts";
import { DEFAULT_UAV_METADATA } from "../types.ts";

describe("/api/analyze payload & telemetry validation", () => {
  it("rejects missing image, unsupported MIME, and >5MB base64 payloads", () => {
    assert.throws(
      () => validateAnalyzePayload({}),
      (err: unknown) => err instanceof ValidationError && err.status === 400
    );

    assert.throws(
      () =>
        validateAnalyzePayload({
          imageBase64: "data:application/pdf;base64,JVBERi0xLjQK",
        }),
      (err: unknown) => err instanceof ValidationError && err.status === 415
    );

    assert.throws(
      () =>
        validateAnalyzePayload({
          imageBase64: `data:image/jpeg;base64,${"A".repeat(5_500_000)}`,
        }),
      (err: unknown) => err instanceof ValidationError && err.status === 413
    );
  });

  it("rejects out-of-range latitude, longitude, altitude, attitude, and bounds", () => {
    assert.throws(
      () => resolveAndValidateMetadata({ lat: 95 }),
      (err: unknown) => err instanceof ValidationError && err.status === 400
    );
    assert.throws(
      () => resolveAndValidateMetadata({ lon: -190 }),
      (err: unknown) => err instanceof ValidationError && err.status === 400
    );
    assert.throws(
      () => resolveAndValidateMetadata({ altitude_m: 0 }),
      (err: unknown) => err instanceof ValidationError && err.status === 400
    );
    assert.throws(
      () => resolveAndValidateMetadata({ pitch_deg: -120 }),
      (err: unknown) => err instanceof ValidationError && err.status === 400
    );
    assert.throws(
      () =>
        validateAnalyzePayload({
          imageBase64: "data:image/jpeg;base64,AA==",
          georefMode: "georeferenced",
          bounds: { west: 80.3, south: 13.0, east: 80.2, north: 13.1 },
        }),
      (err: unknown) => err instanceof ValidationError && err.status === 400
    );
  });

  it("injects labeled default telemetry when optional fields are omitted", () => {
    const { metadata, used_defaults } = resolveAndValidateMetadata({
      lat: 13.08,
      lon: 80.27,
    });
    assert.equal(metadata.lat, 13.08);
    assert.equal(metadata.altitude_m, DEFAULT_UAV_METADATA.altitude_m);
    assert.ok(used_defaults.includes("altitude_m"));
    assert.ok(used_defaults.includes("fov_deg"));
    assert.ok(used_defaults.includes("timestamp"));
  });

  it("handles missing GEMINI_API_KEY cleanly without leaking secrets", async () => {
    const prevKey = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    try {
      await assert.rejects(
        () =>
          detectObjectsInImage(
            "data:image/jpeg;base64,AA==",
            "image/jpeg",
            DEFAULT_UAV_METADATA
          ),
        /GEMINI_API_KEY is not configured/
      );
    } finally {
      if (prevKey !== undefined) {
        process.env.GEMINI_API_KEY = prevKey;
      }
    }
  });
});
