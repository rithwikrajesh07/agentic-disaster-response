import { SIMPLE_AGENT_SCHEMA, type AgentTraceEntry, type JsonModelCaller } from "./types.ts";

export interface DetectionBrief {
  id: string;
  class: string;
  damage: string;
  lat: number;
  lon: number;
}

/**
 * Validate that all cited evidence IDs exist in the current detection set.
 * Returns null if any unknown ID is present.
 */
export function validateEvidenceIds(
  ids: unknown,
  validSet: Set<string>
): string[] | null {
  if (!Array.isArray(ids)) return null;
  const cleaned = ids.map((v) => String(v));
  if (cleaned.some((id) => !validSet.has(id))) return null;
  return cleaned;
}

/**
 * Shared helper to run one structured-JSON agent with a single retry on invalid
 * JSON or unknown detection IDs, falling back safely if still incomplete.
 */
export async function executeStructuredAgent(params: {
  agent: AgentTraceEntry["agent"];
  systemPrompt: string;
  userPrompt: string;
  schema: Record<string, unknown>;
  validIds: Set<string>;
  inputSummary: string;
  fallbackOutput: Record<string, unknown>;
  fallbackRationale: string;
  fallbackEvidence: string[];
  caller: JsonModelCaller;
}): Promise<AgentTraceEntry> {
  const {
    agent,
    systemPrompt,
    userPrompt,
    schema,
    validIds,
    inputSummary,
    fallbackOutput,
    fallbackRationale,
    fallbackEvidence,
    caller,
  } = params;

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const prompt =
        attempt === 0
          ? userPrompt
          : `${userPrompt}\nIMPORTANT: Only cite detection IDs from [${Array.from(validIds).join(", ")}].`;
      const out = await caller(systemPrompt, prompt, schema);
      const ev = validateEvidenceIds(out.evidence_ids, validIds);
      if (!ev) continue;

      if (Array.isArray(out.assignments)) {
        const allAssignValid = out.assignments.every((a) => {
          const item = a as Record<string, unknown>;
          return validateEvidenceIds(item.evidence_ids, validIds) !== null;
        });
        if (!allAssignValid) continue;
      }

      return {
        agent,
        status: attempt === 0 ? "ok" : "retried_ok",
        input_summary: inputSummary,
        output: out,
        rationale: String(out.rationale ?? fallbackRationale).slice(0, 220),
        evidence_ids: ev,
      };
    } catch {
      /* retry once */
    }
  }

  return {
    agent,
    status: "incomplete_fallback",
    input_summary: inputSummary,
    output: fallbackOutput,
    rationale: `Analysis incomplete (fallback): ${fallbackRationale}`,
    evidence_ids: fallbackEvidence,
  };
}

/**
 * Run the ImageInterpreter perception agent to summarize primary scene hazards.
 */
export async function runImageInterpreter(params: {
  sceneSummary: string;
  detBrief: DetectionBrief[];
  hazardCount: number;
  validIds: Set<string>;
  fallbackEvidence: string[];
  caller: JsonModelCaller;
}): Promise<AgentTraceEntry> {
  const { sceneSummary, detBrief, hazardCount, validIds, fallbackEvidence, caller } = params;
  return executeStructuredAgent({
    agent: "ImageInterpreter",
    systemPrompt:
      "You are ImageInterpreter. Summarize primary hazards in <=25 words. Return JSON with rationale, evidence_ids (only valid IDs), key_finding.",
    userPrompt: JSON.stringify({ sceneSummary, detections: detBrief }),
    schema: SIMPLE_AGENT_SCHEMA,
    validIds,
    inputSummary: `${detBrief.length} detections; ${hazardCount} hazards`,
    fallbackOutput: { key_finding: sceneSummary },
    fallbackRationale: sceneSummary,
    fallbackEvidence,
    caller,
  });
}
