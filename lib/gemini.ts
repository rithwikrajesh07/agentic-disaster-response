import { GoogleGenAI } from "@google/genai";
import {
  ALLOWED_CLASSES,
  ALLOWED_DAMAGE_LEVELS,
  type DamageLevel,
  type Detection,
  type DetectionClass,
  type UavMetadata,
} from "./types.ts";

const DEFAULT_MODEL = "gemini-2.5-flash";

function getModelName(): string {
  return process.env.GEMINI_MODEL?.trim() || DEFAULT_MODEL;
}

function getClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  
  if (!apiKey || !apiKey.trim()) {
    throw new Error(
      "GEMINI_API_KEY is not configured on the server. Set it in .env.local or Vercel environment variables."
    );
  }
  // JSON mode (responseMimeType) requires the v1beta API surface
  return new GoogleGenAI({ apiKey: apiKey.trim(), apiVersion: "v1beta" });
}

function isRetryableError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  // Do not waste 45s retrying daily free-tier quota exhaustion
  if (msg.includes("PerDay") || msg.includes("GenerateRequestsPerDay")) {
    return false;
  }
  return (
    msg.includes("429") ||
    msg.includes("503") ||
    msg.includes("RESOURCE_EXHAUSTED") ||
    msg.includes("UNAVAILABLE") ||
    msg.toLowerCase().includes("timeout") ||
    msg.toLowerCase().includes("aborted")
  );
}

export async function callWithRetry<T>(
  fn: () => Promise<T>,
  options: { maxRetries?: number; baseDelayMs?: number; timeoutMs?: number } = {}
): Promise<T> {
  const { maxRetries = 3, baseDelayMs = 1000, timeoutMs = 45000 } = options;
  let lastError: unknown;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const result = await Promise.race([
        fn(),
        new Promise<never>((_, reject) =>
          setTimeout(
            () => reject(new Error(`Gemini request timed out after ${timeoutMs}ms`)),
            timeoutMs
          )
        ),
      ]);
      return result;
    } catch (err) {
      lastError = err;
      if (attempt === maxRetries || !isRetryableError(err)) {
        throw err;
      }
      const jitter = Math.floor(Math.random() * 350);
      const delay = baseDelayMs * Math.pow(2, attempt) + jitter;
      await new Promise((r) => setTimeout(r, delay));
    }
  }

  throw lastError;
}

export function parseAndRepairJson<T>(rawText: string): T {
  let cleaned = rawText.trim();
  // Strip markdown code fences if present
  cleaned = cleaned.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();

  const attempts: string[] = [cleaned];
  const noTrailing = (s: string) => s.replace(/,\s*([}\]])/g, "$1");
  attempts.push(noTrailing(cleaned));

  // Extract the outermost object/array
  const firstObj = cleaned.indexOf("{");
  const lastObj = cleaned.lastIndexOf("}");
  if (firstObj !== -1 && lastObj > firstObj) {
    attempts.push(noTrailing(cleaned.slice(firstObj, lastObj + 1)));
  }

  // Truncated output: cut at the last complete object and close open brackets
  if (firstObj !== -1) {
    const body = cleaned.slice(firstObj);
    for (let cut = body.lastIndexOf("}"); cut > 0; cut = body.lastIndexOf("}", cut - 1)) {
      const head = noTrailing(body.slice(0, cut + 1));
      const opens = (head.match(/\[/g) || []).length - (head.match(/\]/g) || []).length;
      const braces = (head.match(/{/g) || []).length - (head.match(/}/g) || []).length;
      if (opens < 0 || braces < 0) continue;
      attempts.push(head + "]".repeat(opens) + "}".repeat(braces));
      if (attempts.length > 12) break;
    }
  }

  for (const candidate of attempts) {
    try {
      return JSON.parse(candidate) as T;
    } catch {
      /* try next */
    }
  }
  throw new Error("Model output could not be repaired into valid JSON.");
}

const DETECTION_SCHEMA = {
  type: "object",
  properties: {
    scene_summary: { type: "string" },
    detections: {
      type: "array",
      items: {
        type: "object",
        properties: {
          class: { type: "string", enum: ALLOWED_CLASSES },
          box_2d: { type: "array", items: { type: "number" }, minItems: 4, maxItems: 4 },
          damage_level: { type: "string", enum: ALLOWED_DAMAGE_LEVELS },
          confidence: { type: "number" },
          description: { type: "string" },
        },
        required: ["class", "box_2d", "damage_level", "confidence"],
      },
    },
  },
  required: ["scene_summary", "detections"],
};

function normalizeClass(value: unknown): DetectionClass {
  const s = String(value ?? "")
    .toLowerCase()
    .trim()
    .replace(/[\s-]+/g, "_");
  if ((ALLOWED_CLASSES as string[]).includes(s)) {
    return s as DetectionClass;
  }
  if (s.includes("flood") || s.includes("water")) return "flooded_area";
  if (s.includes("car") || s.includes("truck") || s.includes("bus")) return "vehicle";
  if (s.includes("house") || s.includes("roof") || s.includes("struct")) return "building";
  if (s.includes("street") || s.includes("bridge") || s.includes("highway")) return "road";
  if (s.includes("rubble") || s.includes("trash") || s.includes("wreck")) return "debris";
  if (s.includes("people") || s.includes("human")) return "person";
  return "debris";
}

function normalizeDamage(value: unknown): DamageLevel {
  const s = String(value ?? "").toLowerCase().trim();
  if ((ALLOWED_DAMAGE_LEVELS as string[]).includes(s)) {
    return s as DamageLevel;
  }
  if (s.includes("sever") || s.includes("collaps") || s.includes("total")) return "destroyed";
  if (s.includes("mod") || s.includes("heavy")) return "major";
  if (s.includes("light") || s.includes("slight")) return "minor";
  return "none";
}

/**
 * Convert Gemini's native box_2d = [ymin, xmin, ymax, xmax] (0-1000)
 * to pixel [x1, y1, x2, y2] clamped inside [0..imageW, 0..imageH].
 */
export function normalizeBbox(
  raw: unknown,
  imageW: number,
  imageH: number
): [number, number, number, number] {
  let n = [0, 0, 100, 100];
  if (Array.isArray(raw) && raw.length >= 4) {
    n = raw.slice(0, 4).map((v) => Math.max(0, Math.min(1000, Number(v) || 0)));
  }
  const [ymin, xmin, ymax, xmax] = n;
  let x1 = Math.round((Math.min(xmin, xmax) / 1000) * imageW);
  let x2 = Math.round((Math.max(xmin, xmax) / 1000) * imageW);
  let y1 = Math.round((Math.min(ymin, ymax) / 1000) * imageH);
  let y2 = Math.round((Math.max(ymin, ymax) / 1000) * imageH);

  const MIN = 8;
  if (x2 - x1 < MIN) {
    x2 = Math.min(imageW, x1 + MIN);
    x1 = Math.max(0, x2 - MIN);
  }
  if (y2 - y1 < MIN) {
    y2 = Math.min(imageH, y1 + MIN);
    y1 = Math.max(0, y2 - MIN);
  }
  return [x1, y1, x2, y2];
}

/**
 * Parse and validate raw model JSON into normalized Detection objects with stable
 * det-001... IDs, tracking any dropped malformed entries.
 */
export function parseDetectionsPayload(
  rawText: string,
  imageW: number,
  imageH: number
): { detections: Detection[]; scene_summary: string; dropped_count: number } {
  const parsed = parseAndRepairJson<
    RawDetectionPayload | Array<Record<string, unknown>>
  >(rawText);

  const rawList = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed?.detections)
    ? parsed.detections
    : [];

  let dropped_count = 0;
  const detections: Detection[] = [];

  for (const item of rawList) {
    if (!item || typeof item !== "object") {
      dropped_count += 1;
      continue;
    }
    const rawBox = item.box_2d ?? item.bbox;
    if (!Array.isArray(rawBox) || rawBox.length < 4) {
      dropped_count += 1;
      continue;
    }
    const idx = detections.length + 1;
    detections.push({
      id: `det-${String(idx).padStart(3, "0")}`,
      class: normalizeClass(item.class),
      bbox: normalizeBbox(rawBox, imageW, imageH),
      damage_level: normalizeDamage(item.damage_level),
      confidence: Math.max(0, Math.min(1, Number(item.confidence) || 0.75)),
      description: item.description ? String(item.description) : undefined,
    });
  }

  const scene_summary =
    !Array.isArray(parsed) && parsed?.scene_summary
      ? String(parsed.scene_summary)
      : `Detected ${detections.length} objects/hazards in UAV imagery.`;

  return { detections, scene_summary, dropped_count };
}

interface RawDetectionPayload {
  scene_summary?: unknown;
  detections?: Array<Record<string, unknown>>;
}

export async function detectObjectsInImage(
  imageBase64: string,
  mimeType: string,
  metadata: UavMetadata
): Promise<{
  detections: Detection[];
  scene_summary: string;
  model: string;
  dropped_count: number;
  duration_ms: number;
}> {
  const t0 = Date.now();
  const ai = getClient();
  const base64Data = imageBase64.includes(",")
    ? imageBase64.split(",")[1]
    : imageBase64;

  const prompt = `You are a disaster-assessment UAV vision analyst.
Inspect this aerial/UAV image and detect key disaster-relevant objects and damage.

Return JSON with:
- "scene_summary": 1-2 sentence overview of the scene and primary hazards
- "detections": list of objects, each with:
  - "class": one of person, vehicle, building, road, flooded_area, debris
  - "box_2d": [ymin, xmin, ymax, xmax] normalised to 0-1000 (tight box around the object)
  - "damage_level": one of none, minor, major, destroyed
  - "confidence": number between 0 and 1
  - "description": brief 3-8 word note

Return between 3 and 18 high-value detections. Box each person and vehicle individually.`;

  const modelName = getModelName();
  const response = await callWithRetry(async () => {
    return ai.models.generateContent({
      model: modelName,
      contents: [
        {
          role: "user",
          parts: [
            { text: prompt },
            {
              inlineData: {
                mimeType: mimeType || "image/jpeg",
                data: base64Data,
              },
            },
          ],
        },
      ],
      config: {
        responseMimeType: "application/json",
        responseJsonSchema: DETECTION_SCHEMA,
        temperature: 0,
        maxOutputTokens: 4096,
        thinkingConfig: { thinkingBudget: 0 },
      },
    });
  });

  const text = response.text ?? "";
  const { detections, scene_summary, dropped_count } = parseDetectionsPayload(
    text,
    metadata.image_w,
    metadata.image_h
  );

  return {
    detections,
    scene_summary,
    model: modelName,
    dropped_count,
    duration_ms: Date.now() - t0,
  };
}
