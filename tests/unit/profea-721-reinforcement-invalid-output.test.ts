import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseReinforcementAiOutput, ReinforcementAiOutputError } from "@/lib/ai/reinforcement-output";

const valid = {
  title: "Plan de refuerzo",
  summary: "Resumen",
  ai_narrative: "Narrativa",
  suggested_actions: [{ action: "Practicar", description: "Ejercicios guiados" }],
};

describe("PROFEA-721 reinforcement AI output is never persisted when invalid", () => {
  it("accepts a valid payload, also inside a markdown fence or surrounded by text", () => {
    expect(parseReinforcementAiOutput(JSON.stringify(valid)).title).toBe("Plan de refuerzo");
    expect(parseReinforcementAiOutput("```json\n" + JSON.stringify(valid) + "\n```").summary).toBe("Resumen");
    expect(parseReinforcementAiOutput("Aquí va: " + JSON.stringify(valid) + " fin").ai_narrative).toBe("Narrativa");
  });

  it.each([
    ["null text", null],
    ["empty string", ""],
    ["empty object (old {} fallback)", "{}"],
    ["not JSON", "lo siento, no puedo"],
    ["truncated JSON", JSON.stringify(valid).slice(0, 60)],
    ["array root", "[]"],
    ["missing title", JSON.stringify({ ...valid, title: undefined })],
    ["blank summary", JSON.stringify({ ...valid, summary: "  " })],
    ["missing narrative", JSON.stringify({ ...valid, ai_narrative: undefined })],
    ["actions not an array", JSON.stringify({ ...valid, suggested_actions: "x" })],
    ["action without description", JSON.stringify({ ...valid, suggested_actions: [{ action: "a" }] })],
  ])("rejects %s", (_name, text) => {
    expect(() => parseReinforcementAiOutput(text as string | null)).toThrow(ReinforcementAiOutputError);
  });

  it("error is user-safe and never echoes the model output", () => {
    try {
      parseReinforcementAiOutput("SECRET-STUDENT-NAME {");
    } catch (e) {
      expect((e as Error).message).not.toContain("SECRET-STUDENT-NAME");
      expect((e as ReinforcementAiOutputError).code).toBe("REINFORCEMENT_AI_OUTPUT_INVALID");
    }
  });

  it("the server action parses strictly BEFORE inserting and has no default-title / {} fallback", () => {
    const src = readFileSync(join(process.cwd(), "src/app/actions/reinforcement.ts"), "utf8");
    const parseAt = src.indexOf("parseReinforcementAiOutput(aiResult.text)");
    const insertAt = src.indexOf('.from("reinforcement_suggestions")\n        .insert(', parseAt);
    expect(parseAt).toBeGreaterThan(0);
    expect(insertAt).toBeGreaterThan(parseAt);
    expect(src).not.toContain("Actividades de reforzamiento pedagógico propuestas para el estudiante.");
    expect(src).not.toMatch(/parsed\s*=\s*\{\}/);
  });
});
