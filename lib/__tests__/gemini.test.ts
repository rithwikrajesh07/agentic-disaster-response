import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  callWithRetry,
  normalizeBbox,
  parseDetectionsPayload,
} from "../gemini.ts";

describe("gemini vision box_2d conversion & stable IDs", () => {
  it("converts normalized [ymin, xmin, ymax, xmax] (0-1000) to clamped pixels", () => {
    // [ymin=100, xmin=250, ymax=500, xmax=750] on 1000x800 -> [250, 80, 750, 400]
    assert.deepEqual(normalizeBbox([100, 250, 500, 750], 1000, 800), [
      250,
      80,
      750,
      400,
    ]);

    // Clamps out-of-range coordinates inside [0..imageW, 0..imageH]
    assert.deepEqual(normalizeBbox([-50, -20, 1200, 1500], 1280, 720), [
      0,
      0,
      1280,
      720,
    ]);
  });

  it("assigns stable det-001... IDs and counts dropped malformed items", () => {
    const raw = JSON.stringify({
      scene_summary: "Flooded street with roof collapse.",
      detections: [
        {
          class: "building",
          box_2d: [200, 100, 600, 500],
          damage_level: "destroyed",
          confidence: 0.95,
        },
        {
          class: "person",
          // Missing box_2d -> should be dropped
          damage_level: "none",
          confidence: 0.9,
        },
        {
          class: "vehicle",
          box_2d: [500, 500, 600, 700],
          damage_level: "minor",
          confidence: 0.88,
        },
      ],
    });

    const parsed = parseDetectionsPayload(raw, 1000, 1000);
    assert.equal(parsed.detections.length, 2);
    assert.equal(parsed.dropped_count, 1);
    assert.equal(parsed.detections[0].id, "det-001");
    assert.equal(parsed.detections[1].id, "det-002");
  });

  it("retries transient 429/503 with exponential backoff and fails cleanly after max retries", async () => {
    let attempts = 0;
    const recovered = await callWithRetry(
      async () => {
        attempts += 1;
        if (attempts < 3) throw new Error("503 UNAVAILABLE");
        return "ok";
      },
      { maxRetries: 3, baseDelayMs: 5, timeoutMs: 1000 }
    );
    assert.equal(recovered, "ok");
    assert.equal(attempts, 3);

    let failAttempts = 0;
    await assert.rejects(
      () =>
        callWithRetry(
          async () => {
            failAttempts += 1;
            throw new Error("503 UNAVAILABLE");
          },
          { maxRetries: 2, baseDelayMs: 5, timeoutMs: 1000 }
        ),
      /503 UNAVAILABLE/
    );
    assert.equal(failAttempts, 3);
  });
});
