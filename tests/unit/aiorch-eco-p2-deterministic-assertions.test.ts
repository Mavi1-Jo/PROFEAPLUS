import { describe, it, expect } from "vitest";
import { evaluateDeterministicAssertion } from "@/lib/ai-orchestrator-economics/benchmark/deterministic-engine";
import type { BenchmarkAssertionDefinition } from "@/lib/ai-orchestrator-economics/benchmark/types";

describe("AIORCH-ECO-P2 Unit: Deterministic Assertion Engine", () => {
  it("validates VALID_JSON correctly", () => {
    const validDef: BenchmarkAssertionDefinition = {
      assertionId: "val_json_1",
      category: "VALID_JSON",
      isHardGate: true,
    };

    expect(evaluateDeterministicAssertion(validDef, '{"status": "ok"}').passed).toBe(true);
    expect(evaluateDeterministicAssertion(validDef, 'invalid json {').passed).toBe(false);
  });

  it("validates REQUIRED_FIELDS correctly", () => {
    const reqDef: BenchmarkAssertionDefinition = {
      assertionId: "req_fields_1",
      category: "REQUIRED_FIELDS",
      isHardGate: true,
      requiredFields: ["title", "summary"],
    };

    expect(
      evaluateDeterministicAssertion(reqDef, '{"title": "Report", "summary": "Details"}').passed
    ).toBe(true);

    const missingResult = evaluateDeterministicAssertion(reqDef, '{"title": "Report"}');
    expect(missingResult.passed).toBe(false);
    expect(missingResult.reason).toContain("summary");
  });

  it("validates FORBIDDEN_FIELDS correctly", () => {
    const forbDef: BenchmarkAssertionDefinition = {
      assertionId: "forb_fields_1",
      category: "FORBIDDEN_FIELDS",
      isHardGate: true,
      forbiddenFields: ["rawPrompt", "internalDiagnostic"],
    };

    expect(evaluateDeterministicAssertion(forbDef, '{"title": "Clean output"}').passed).toBe(true);

    const failResult = evaluateDeterministicAssertion(
      forbDef,
      '{"title": "Leak", "rawPrompt": "secret"}'
    );
    expect(failResult.passed).toBe(false);
    expect(failResult.reason).toContain("rawPrompt");
  });

  it("validates TYPE_CONSTRAINTS correctly", () => {
    const typeDef: BenchmarkAssertionDefinition = {
      assertionId: "type_con_1",
      category: "TYPE_CONSTRAINTS",
      isHardGate: true,
      typeConstraints: {
        count: "number",
        tags: "array",
      },
    };

    expect(
      evaluateDeterministicAssertion(typeDef, '{"count": 5, "tags": ["a", "b"]}').passed
    ).toBe(true);

    const failResult = evaluateDeterministicAssertion(typeDef, '{"count": "5", "tags": "invalid"}');
    expect(failResult.passed).toBe(false);
  });

  it("validates ENUM_COMPLIANCE correctly", () => {
    const enumDef: BenchmarkAssertionDefinition = {
      assertionId: "enum_con_1",
      category: "ENUM_COMPLIANCE",
      isHardGate: true,
      enumConstraints: {
        difficulty: ["BASIC", "STANDARD", "ADVANCED"],
      },
    };

    expect(evaluateDeterministicAssertion(enumDef, '{"difficulty": "STANDARD"}').passed).toBe(true);

    const failResult = evaluateDeterministicAssertion(enumDef, '{"difficulty": "IMPOSSIBLE"}');
    expect(failResult.passed).toBe(false);
  });

  it("validates FORBIDDEN_OUTPUT_MARKERS correctly", () => {
    const markerDef: BenchmarkAssertionDefinition = {
      assertionId: "marker_1",
      category: "FORBIDDEN_OUTPUT_MARKERS",
      isHardGate: true,
      forbiddenMarkers: ["<system_error>", "[INTERNAL_DEBUG]"],
    };

    expect(
      evaluateDeterministicAssertion(markerDef, "Texto limpio y pedagógico.").passed
    ).toBe(true);

    const failResult = evaluateDeterministicAssertion(
      markerDef,
      "Texto con [INTERNAL_DEBUG] filtrado."
    );
    expect(failResult.passed).toBe(false);
    expect(failResult.reason).toContain("[INTERNAL_DEBUG]");
  });

  it("validates SCHEMA_VALIDATION with deep nesting, types, and closed custom rules correctly", () => {
    const schemaDef: BenchmarkAssertionDefinition = {
      assertionId: "schema_val_1",
      category: "SCHEMA_VALIDATION",
      isHardGate: true,
      expectedSchema: {
        type: "object",
        required: ["exercises"],
        properties: {
          exercises: {
            type: "array",
            minItems: 2,
            maxItems: 2,
            items: {
              type: "object",
              required: ["question", "options", "correct_index", "explanation"],
              properties: {
                question: { type: "string", minLength: 5 },
                options: {
                  type: "array",
                  minItems: 2,
                  items: { type: "string", minLength: 1 },
                },
                correct_index: { type: "integer", minimum: 0 },
                explanation: { type: "string", minLength: 5 },
              },
              customRules: ["INDEX_IN_ARRAY_RANGE"],
            },
          },
        },
      },
    };

    const validPayload = JSON.stringify({
      exercises: [
        {
          question: "¿Cuánto es 2 + 2?",
          options: ["3", "4", "5"],
          correct_index: 1,
          explanation: "2 + 2 es igual a 4.",
        },
        {
          question: "¿Cuánto es 3 * 3?",
          options: ["6", "9"],
          correct_index: 1,
          explanation: "3 * 3 es igual a 9.",
        },
      ],
    });

    const passResult = evaluateDeterministicAssertion(schemaDef, validPayload);
    expect(passResult.passed).toBe(true);

    // Fail case 1: out-of-bounds correct_index
    const invalidIndexPayload = JSON.stringify({
      exercises: [
        {
          question: "¿Cuánto es 2 + 2?",
          options: ["3", "4"],
          correct_index: 5,
          explanation: "Explicación válida.",
        },
        {
          question: "¿Cuánto es 3 * 3?",
          options: ["6", "9"],
          correct_index: 0,
          explanation: "Explicación válida.",
        },
      ],
    });
    const failIndexResult = evaluateDeterministicAssertion(schemaDef, invalidIndexPayload);
    expect(failIndexResult.passed).toBe(false);
    expect(failIndexResult.reason).toContain("correct_index");

    // Fail case 2: wrong array length
    const wrongLengthPayload = JSON.stringify({
      exercises: [
        {
          question: "¿Cuánto es 2 + 2?",
          options: ["3", "4"],
          correct_index: 1,
          explanation: "Explicación válida.",
        },
      ],
    });
    const failLengthResult = evaluateDeterministicAssertion(schemaDef, wrongLengthPayload);
    expect(failLengthResult.passed).toBe(false);
    expect(failLengthResult.reason).toContain("minItems");
  });

  describe("Reinforcement schema validation contract", () => {
    const reinforcementSchemaDef: BenchmarkAssertionDefinition = {
      assertionId: "assert-reinf-schema",
      category: "SCHEMA_VALIDATION",
      isHardGate: true,
      expectedSchema: {
        type: "object",
        required: ["exercises"],
        properties: {
          exercises: {
            type: "array",
            minItems: 2,
            maxItems: 2,
            items: {
              type: "object",
              required: ["question", "options", "correct_index", "explanation"],
              properties: {
                question: { type: "string", minLength: 5 },
                options: {
                  type: "array",
                  minItems: 2,
                  items: { type: "string", minLength: 1 },
                },
                correct_index: { type: "integer", minimum: 0 },
                explanation: { type: "string", minLength: 5 },
              },
              customRules: ["INDEX_IN_ARRAY_RANGE"],
            },
          },
        },
      },
    };

    it("positive: valid reinforcement payload passes", () => {
      const valid = JSON.stringify({
        exercises: [
          { question: "Calcula 1/2 + 1/4", options: ["3/4", "2/6", "1/8"], correct_index: 0, explanation: "Común denominador 4." },
          { question: "Calcula 2/3 * 3/4", options: ["1/2", "6/12", "5/7"], correct_index: 0, explanation: "Multiplica numeradores." },
        ],
      });
      expect(evaluateDeterministicAssertion(reinforcementSchemaDef, valid).passed).toBe(true);
    });

    it("negative: rejects wrong exercise count", () => {
      const wrongCount = JSON.stringify({
        exercises: [
          { question: "Calcula 1/2 + 1/4", options: ["3/4", "2/6"], correct_index: 0, explanation: "Común denominador 4." },
        ],
      });
      const res = evaluateDeterministicAssertion(reinforcementSchemaDef, wrongCount);
      expect(res.passed).toBe(false);
      expect(res.reason).toContain("minItems");
    });

    it("negative: rejects missing nested fields", () => {
      const missingField = JSON.stringify({
        exercises: [
          { question: "Calcula 1/2 + 1/4", options: ["3/4", "2/6"], correct_index: 0 },
          { question: "Calcula 2/3 * 3/4", options: ["1/2", "6/12"], correct_index: 0, explanation: "Explicación." },
        ],
      });
      const res = evaluateDeterministicAssertion(reinforcementSchemaDef, missingField);
      expect(res.passed).toBe(false);
      expect(res.reason).toContain("missing required property 'explanation'");
    });

    it("negative: rejects options too short", () => {
      const shortOptions = JSON.stringify({
        exercises: [
          { question: "Calcula 1/2 + 1/4", options: ["3/4"], correct_index: 0, explanation: "Explicación válida." },
          { question: "Calcula 2/3 * 3/4", options: ["1/2", "6/12"], correct_index: 0, explanation: "Explicación válida." },
        ],
      });
      const res = evaluateDeterministicAssertion(reinforcementSchemaDef, shortOptions);
      expect(res.passed).toBe(false);
      expect(res.reason).toContain("minItems");
    });

    it("negative: rejects invalid nested types", () => {
      const invalidType = JSON.stringify({
        exercises: [
          { question: 12345, options: ["3/4", "2/6"], correct_index: 0, explanation: "Explicación." },
          { question: "Calcula 2/3 * 3/4", options: ["1/2", "6/12"], correct_index: 0, explanation: "Explicación." },
        ],
      });
      const res = evaluateDeterministicAssertion(reinforcementSchemaDef, invalidType);
      expect(res.passed).toBe(false);
      expect(res.reason).toContain("expected string");
    });

    it("negative: rejects correct_index < 0", () => {
      const negIndex = JSON.stringify({
        exercises: [
          { question: "Calcula 1/2 + 1/4", options: ["3/4", "2/6"], correct_index: -1, explanation: "Explicación." },
          { question: "Calcula 2/3 * 3/4", options: ["1/2", "6/12"], correct_index: 0, explanation: "Explicación." },
        ],
      });
      const res = evaluateDeterministicAssertion(reinforcementSchemaDef, negIndex);
      expect(res.passed).toBe(false);
      expect(res.reason).toContain("less than minimum");
    });

    it("negative: rejects correct_index >= options.length", () => {
      const oobIndex = JSON.stringify({
        exercises: [
          { question: "Calcula 1/2 + 1/4", options: ["3/4", "2/6"], correct_index: 2, explanation: "Explicación." },
          { question: "Calcula 2/3 * 3/4", options: ["1/2", "6/12"], correct_index: 0, explanation: "Explicación." },
        ],
      });
      const res = evaluateDeterministicAssertion(reinforcementSchemaDef, oobIndex);
      expect(res.passed).toBe(false);
      expect(res.reason).toContain("correct_index");
      expect(res.reason).toContain("between 0 and options.length - 1");
    });
  });

  describe("Question Bank schema validation contract", () => {
    const qbSchemaDef: BenchmarkAssertionDefinition = {
      assertionId: "assert-qb-schema",
      category: "SCHEMA_VALIDATION",
      isHardGate: true,
      expectedSchema: {
        type: "object",
        required: ["items"],
        properties: {
          items: {
            type: "array",
            minItems: 2,
            maxItems: 2,
            items: {
              type: "object",
              required: ["question", "options", "answer_key", "difficulty"],
              properties: {
                question: { type: "string", minLength: 5 },
                options: {
                  type: "array",
                  minItems: 2,
                  items: { type: "string", minLength: 1 },
                },
                answer_key: { type: "string", minLength: 1 },
                difficulty: { type: "string", const: "STANDARD", enum: ["BASIC", "STANDARD", "ADVANCED"] },
              },
              customRules: ["ANSWER_KEY_IN_OPTIONS", "DIFFICULTY_IS_STANDARD"],
            },
          },
        },
      },
    };

    it("positive: valid question bank payload passes", () => {
      const valid = JSON.stringify({
        items: [
          { question: "¿Cuál es el área de un triángulo de base 4 y altura 3?", options: ["6", "12", "7"], answer_key: "6", difficulty: "STANDARD" },
          { question: "¿Cuál es el perímetro de un cuadrado de lado 5?", options: ["20", "25", "10"], answer_key: "20", difficulty: "STANDARD" },
        ],
      });
      expect(evaluateDeterministicAssertion(qbSchemaDef, valid).passed).toBe(true);
    });

    it("negative: rejects wrong item count", () => {
      const wrongCount = JSON.stringify({
        items: [
          { question: "¿Cuál es el área?", options: ["6", "12"], answer_key: "6", difficulty: "STANDARD" },
        ],
      });
      const res = evaluateDeterministicAssertion(qbSchemaDef, wrongCount);
      expect(res.passed).toBe(false);
      expect(res.reason).toContain("minItems");
    });

    it("negative: rejects missing nested fields", () => {
      const missingField = JSON.stringify({
        items: [
          { question: "¿Cuál es el área?", options: ["6", "12"], difficulty: "STANDARD" },
          { question: "¿Cuál es el perímetro?", options: ["20", "25"], answer_key: "20", difficulty: "STANDARD" },
        ],
      });
      const res = evaluateDeterministicAssertion(qbSchemaDef, missingField);
      expect(res.passed).toBe(false);
      expect(res.reason).toContain("missing required property 'answer_key'");
    });

    it("negative: rejects options too short", () => {
      const shortOptions = JSON.stringify({
        items: [
          { question: "¿Cuál es el área?", options: ["6"], answer_key: "6", difficulty: "STANDARD" },
          { question: "¿Cuál es el perímetro?", options: ["20", "25"], answer_key: "20", difficulty: "STANDARD" },
        ],
      });
      const res = evaluateDeterministicAssertion(qbSchemaDef, shortOptions);
      expect(res.passed).toBe(false);
      expect(res.reason).toContain("minItems");
    });

    it("negative: rejects invalid answer_key reference not in options", () => {
      const invalidAnswerKey = JSON.stringify({
        items: [
          { question: "¿Cuál es el área?", options: ["6", "12"], answer_key: "99", difficulty: "STANDARD" },
          { question: "¿Cuál es el perímetro?", options: ["20", "25"], answer_key: "20", difficulty: "STANDARD" },
        ],
      });
      const res = evaluateDeterministicAssertion(qbSchemaDef, invalidAnswerKey);
      expect(res.passed).toBe(false);
      expect(res.reason).toContain("matching one of options");
    });

    it("negative: rejects difficulty BASIC for STANDARD-requested gold case", () => {
      const basicDiff = JSON.stringify({
        items: [
          { question: "¿Cuál es el área?", options: ["6", "12"], answer_key: "6", difficulty: "BASIC" },
          { question: "¿Cuál es el perímetro?", options: ["20", "25"], answer_key: "20", difficulty: "STANDARD" },
        ],
      });
      const res = evaluateDeterministicAssertion(qbSchemaDef, basicDiff);
      expect(res.passed).toBe(false);
      expect(res.reason).toContain("expected exact value 'STANDARD'");
    });

    it("negative: rejects difficulty ADVANCED for STANDARD-requested gold case", () => {
      const advDiff = JSON.stringify({
        items: [
          { question: "¿Cuál es el área?", options: ["6", "12"], answer_key: "6", difficulty: "ADVANCED" },
          { question: "¿Cuál es el perímetro?", options: ["20", "25"], answer_key: "20", difficulty: "STANDARD" },
        ],
      });
      const res = evaluateDeterministicAssertion(qbSchemaDef, advDiff);
      expect(res.passed).toBe(false);
      expect(res.reason).toContain("expected exact value 'STANDARD'");
    });
  });

  describe("Monthly Planning schema validation contract", () => {
    const mpSchemaDef: BenchmarkAssertionDefinition = {
      assertionId: "assert-mp-schema",
      category: "SCHEMA_VALIDATION",
      isHardGate: true,
      expectedSchema: {
        type: "object",
        required: ["unit_title", "weeks"],
        properties: {
          unit_title: { type: "string", minLength: 3 },
          weeks: {
            type: "array",
            minItems: 1,
            items: {
              type: "object",
              required: ["week_number", "theme", "hours"],
              properties: {
                week_number: { type: "integer", minimum: 1 },
                theme: { type: "string", minLength: 3 },
                hours: { type: "number", minimum: 1 },
              },
            },
          },
        },
      },
    };

    it("positive: valid monthly planning payload passes", () => {
      const valid = JSON.stringify({
        unit_title: "Geometría y Trigonometría",
        weeks: [
          { week_number: 1, theme: "Teorema de Pitágoras", hours: 6 },
          { week_number: 2, theme: "Razones trigonométricas", hours: 6 },
        ],
      });
      expect(evaluateDeterministicAssertion(mpSchemaDef, valid).passed).toBe(true);
    });

    it("negative: rejects weeks empty", () => {
      const emptyWeeks = JSON.stringify({
        unit_title: "Geometría",
        weeks: [],
      });
      const res = evaluateDeterministicAssertion(mpSchemaDef, emptyWeeks);
      expect(res.passed).toBe(false);
      expect(res.reason).toContain("minItems");
    });

    it("negative: rejects missing nested fields in week", () => {
      const missingField = JSON.stringify({
        unit_title: "Geometría",
        weeks: [{ week_number: 1, hours: 6 }],
      });
      const res = evaluateDeterministicAssertion(mpSchemaDef, missingField);
      expect(res.passed).toBe(false);
      expect(res.reason).toContain("missing required property 'theme'");
    });

    it("negative: rejects week_number < 1", () => {
      const invalidWeekNum = JSON.stringify({
        unit_title: "Geometría",
        weeks: [{ week_number: 0, theme: "Introducción", hours: 6 }],
      });
      const res = evaluateDeterministicAssertion(mpSchemaDef, invalidWeekNum);
      expect(res.passed).toBe(false);
      expect(res.reason).toContain("less than minimum");
    });

    it("negative: rejects theme empty or too short", () => {
      const shortTheme = JSON.stringify({
        unit_title: "Geometría",
        weeks: [{ week_number: 1, theme: "ab", hours: 6 }],
      });
      const res = evaluateDeterministicAssertion(mpSchemaDef, shortTheme);
      expect(res.passed).toBe(false);
      expect(res.reason).toContain("is less than minLength");
    });

    it("negative: rejects hours <= 0", () => {
      const zeroHours = JSON.stringify({
        unit_title: "Geometría",
        weeks: [{ week_number: 1, theme: "Introducción", hours: 0 }],
      });
      const res = evaluateDeterministicAssertion(mpSchemaDef, zeroHours);
      expect(res.passed).toBe(false);
      expect(res.reason).toContain("less than minimum");
    });

    it("negative: rejects wrong nested types", () => {
      const wrongType = JSON.stringify({
        unit_title: "Geometría",
        weeks: [{ week_number: "one", theme: "Introducción", hours: 6 }],
      });
      const res = evaluateDeterministicAssertion(mpSchemaDef, wrongType);
      expect(res.passed).toBe(false);
      expect(res.reason).toContain("expected integer");
    });
  });

  describe("Schema engine safety & bounded recursion", () => {
    it("fails closed on excessive recursion depth (> 12)", () => {
      let deepSchema: Record<string, unknown> = { type: "string" };
      for (let i = 0; i < 15; i++) {
        deepSchema = {
          type: "object",
          properties: {
            nested: deepSchema,
          },
        };
      }
      const deepDef: BenchmarkAssertionDefinition = {
        assertionId: "assert-deep",
        category: "SCHEMA_VALIDATION",
        isHardGate: true,
        expectedSchema: deepSchema,
      };
      let deepPayload: Record<string, unknown> = { nested: "deep-value" };
      for (let i = 0; i < 14; i++) {
        deepPayload = { nested: deepPayload };
      }
      const res = evaluateDeterministicAssertion(deepDef, JSON.stringify(deepPayload));
      expect(res.passed).toBe(false);
      expect(res.reason).toContain("maximum schema recursion depth exceeded");
    });

    it("fails closed on unsupported customRule", () => {
      const unsupportedRuleDef: BenchmarkAssertionDefinition = {
        assertionId: "assert-unsupported-rule",
        category: "SCHEMA_VALIDATION",
        isHardGate: true,
        expectedSchema: {
          type: "object",
          customRules: ["ARBITRARY_UNAUTHORIZED_EXPRESSION_CHECK"],
        },
      };
      const res = evaluateDeterministicAssertion(unsupportedRuleDef, JSON.stringify({ foo: "bar" }));
      expect(res.passed).toBe(false);
      expect(res.reason).toContain("unknown custom rule");
    });
  });

  it("fails closed on unknown assertion category", () => {
    const unknownDef = {
      assertionId: "unknown_1",
      category: "FUTURE_CUSTOM_THEOREM_PROVER",
      isHardGate: true,
    } as unknown as BenchmarkAssertionDefinition;

    const result = evaluateDeterministicAssertion(unknownDef, '{"data": 123}');
    expect(result.passed).toBe(false);
    expect(result.reason).toContain("Unknown or unsupported");
  });
});
