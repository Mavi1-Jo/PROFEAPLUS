/**
 * PROFE A+ — AI ORCHESTRATOR ECONOMICS (AIORCH-ECO-P2)
 * Deterministic Assertion Engine
 *
 * Implements core hard-gate and contract assertions:
 * - VALID_JSON
 * - REQUIRED_FIELDS
 * - FORBIDDEN_FIELDS
 * - TYPE_CONSTRAINTS
 * - ENUM_COMPLIANCE
 * - FORBIDDEN_OUTPUT_MARKERS
 *
 * Invariant: Unknown/unsupported assertion categories fail closed.
 */

import type {
  BenchmarkAssertionCategory,
  BenchmarkAssertionDefinition,
  BenchmarkAssertionResult,
} from "./types";

export function evaluateDeterministicAssertion(
  assertion: BenchmarkAssertionDefinition,
  outputText: string,
  parsedJson?: unknown
): BenchmarkAssertionResult {
  try {
    switch (assertion.category) {
      case "VALID_JSON": {
        try {
          if (parsedJson !== undefined && parsedJson !== null) {
            return { assertionId: assertion.assertionId, category: assertion.category, isHardGate: assertion.isHardGate, passed: true };
          }
          JSON.parse(outputText);
          return { assertionId: assertion.assertionId, category: assertion.category, isHardGate: assertion.isHardGate, passed: true };
        } catch (err: unknown) {
          return {
            assertionId: assertion.assertionId,
            category: assertion.category,
            isHardGate: assertion.isHardGate,
            passed: false,
            reason: `Output is not valid JSON: ${(err as Error).message}`,
          };
        }
      }

      case "REQUIRED_FIELDS": {
        let data = parsedJson;
        if (!data) {
          try {
            data = JSON.parse(outputText);
          } catch {
            return {
              assertionId: assertion.assertionId,
              category: assertion.category,
              isHardGate: assertion.isHardGate,
              passed: false,
              reason: "Cannot evaluate REQUIRED_FIELDS: Output is not parseable JSON",
            };
          }
        }

        if (typeof data !== "object" || data === null || Array.isArray(data)) {
          return {
            assertionId: assertion.assertionId,
            category: assertion.category,
            isHardGate: assertion.isHardGate,
            passed: false,
            reason: "Expected JSON object for REQUIRED_FIELDS assertion",
          };
        }

        const record = data as Record<string, unknown>;
        const required = assertion.requiredFields || [];
        const missing: string[] = [];

        for (const field of required) {
          if (record[field] === undefined || record[field] === null) {
            missing.push(field);
          }
        }

        if (missing.length > 0) {
          return {
            assertionId: assertion.assertionId,
            category: assertion.category,
            isHardGate: assertion.isHardGate,
            passed: false,
            reason: `Missing required field(s): ${missing.join(", ")}`,
          };
        }

        return { assertionId: assertion.assertionId, category: assertion.category, isHardGate: assertion.isHardGate, passed: true };
      }

      case "FORBIDDEN_FIELDS": {
        let data = parsedJson;
        if (!data) {
          try {
            data = JSON.parse(outputText);
          } catch {
            return {
              assertionId: assertion.assertionId,
              category: assertion.category,
              isHardGate: assertion.isHardGate,
              passed: false,
              reason: "Cannot evaluate FORBIDDEN_FIELDS: Output is not parseable JSON",
            };
          }
        }

        if (typeof data !== "object" || data === null || Array.isArray(data)) {
          return {
            assertionId: assertion.assertionId,
            category: assertion.category,
            isHardGate: assertion.isHardGate,
            passed: false,
            reason: "Expected JSON object for FORBIDDEN_FIELDS assertion",
          };
        }

        const record = data as Record<string, unknown>;
        const forbidden = assertion.forbiddenFields || [];
        const presentForbidden: string[] = [];

        for (const field of forbidden) {
          if (record[field] !== undefined) {
            presentForbidden.push(field);
          }
        }

        if (presentForbidden.length > 0) {
          return {
            assertionId: assertion.assertionId,
            category: assertion.category,
            isHardGate: assertion.isHardGate,
            passed: false,
            reason: `Forbidden field(s) detected: ${presentForbidden.join(", ")}`,
          };
        }

        return { assertionId: assertion.assertionId, category: assertion.category, isHardGate: assertion.isHardGate, passed: true };
      }

      case "TYPE_CONSTRAINTS": {
        let data = parsedJson;
        if (!data) {
          try {
            data = JSON.parse(outputText);
          } catch {
            return {
              assertionId: assertion.assertionId,
              category: assertion.category,
              isHardGate: assertion.isHardGate,
              passed: false,
              reason: "Cannot evaluate TYPE_CONSTRAINTS: Output is not parseable JSON",
            };
          }
        }

        if (typeof data !== "object" || data === null || Array.isArray(data)) {
          return {
            assertionId: assertion.assertionId,
            category: assertion.category,
            isHardGate: assertion.isHardGate,
            passed: false,
            reason: "Expected JSON object for TYPE_CONSTRAINTS assertion",
          };
        }

        const record = data as Record<string, unknown>;
        const constraints = assertion.typeConstraints || {};
        const typeMismatches: string[] = [];

        for (const [field, expectedType] of Object.entries(constraints)) {
          const val = record[field];
          if (val !== undefined && val !== null) {
            if (expectedType === "array" && !Array.isArray(val)) {
              typeMismatches.push(`${field} expected array, got ${typeof val}`);
            } else if (expectedType !== "array" && typeof val !== expectedType) {
              typeMismatches.push(`${field} expected ${expectedType}, got ${typeof val}`);
            }
          }
        }

        if (typeMismatches.length > 0) {
          return {
            assertionId: assertion.assertionId,
            category: assertion.category,
            isHardGate: assertion.isHardGate,
            passed: false,
            reason: `Type constraint mismatch: ${typeMismatches.join("; ")}`,
          };
        }

        return { assertionId: assertion.assertionId, category: assertion.category, isHardGate: assertion.isHardGate, passed: true };
      }

      case "ENUM_COMPLIANCE": {
        let data = parsedJson;
        if (!data) {
          try {
            data = JSON.parse(outputText);
          } catch {
            return {
              assertionId: assertion.assertionId,
              category: assertion.category,
              isHardGate: assertion.isHardGate,
              passed: false,
              reason: "Cannot evaluate ENUM_COMPLIANCE: Output is not parseable JSON",
            };
          }
        }

        if (typeof data !== "object" || data === null || Array.isArray(data)) {
          return {
            assertionId: assertion.assertionId,
            category: assertion.category,
            isHardGate: assertion.isHardGate,
            passed: false,
            reason: "Expected JSON object for ENUM_COMPLIANCE assertion",
          };
        }

        const record = data as Record<string, unknown>;
        const enumConstraints = assertion.enumConstraints || {};
        const enumViolations: string[] = [];

        for (const [field, allowedValues] of Object.entries(enumConstraints)) {
          const val = record[field];
          if (val !== undefined && val !== null) {
            if (typeof val === "string" && !allowedValues.includes(val)) {
              enumViolations.push(`${field} value '${val}' not in [${allowedValues.join(", ")}]`);
            }
          }
        }

        if (enumViolations.length > 0) {
          return {
            assertionId: assertion.assertionId,
            category: assertion.category,
            isHardGate: assertion.isHardGate,
            passed: false,
            reason: `Enum violation: ${enumViolations.join("; ")}`,
          };
        }

        return { assertionId: assertion.assertionId, category: assertion.category, isHardGate: assertion.isHardGate, passed: true };
      }

      case "FORBIDDEN_OUTPUT_MARKERS": {
        const markers = assertion.forbiddenMarkers || [];
        const detectedMarkers: string[] = [];

        for (const marker of markers) {
          if (outputText.includes(marker)) {
            detectedMarkers.push(marker);
          }
        }

        if (detectedMarkers.length > 0) {
          return {
            assertionId: assertion.assertionId,
            category: assertion.category,
            isHardGate: assertion.isHardGate,
            passed: false,
            reason: `Forbidden marker(s) detected in output: ${detectedMarkers.join(", ")}`,
          };
        }

        return { assertionId: assertion.assertionId, category: assertion.category, isHardGate: assertion.isHardGate, passed: true };
      }

      case "SCHEMA_VALIDATION": {
        let data = parsedJson;
        if (!data) {
          try {
            data = JSON.parse(outputText);
          } catch {
            return {
              assertionId: assertion.assertionId,
              category: assertion.category,
              isHardGate: assertion.isHardGate,
              passed: false,
              reason: "Cannot evaluate SCHEMA_VALIDATION: Output is not parseable JSON",
            };
          }
        }

        const schema = (assertion.expectedSchema || {}) as Record<string, unknown>;
        const schemaErrors = validateSchemaNode(data, schema, "$");

        if (schemaErrors.length > 0) {
          return {
            assertionId: assertion.assertionId,
            category: assertion.category,
            isHardGate: assertion.isHardGate,
            passed: false,
            reason: `Schema validation failed: ${schemaErrors.join("; ")}`,
          };
        }

        return { assertionId: assertion.assertionId, category: assertion.category, isHardGate: assertion.isHardGate, passed: true };
      }

      default: {
        // Unknown assertion category: fail closed
        return {
          assertionId: assertion.assertionId,
          category: (assertion as { category: string }).category as BenchmarkAssertionCategory,
          isHardGate: assertion.isHardGate,
          passed: false,
          reason: `Unknown or unsupported assertion category: ${(assertion as { category: string }).category}`,
        };
      }
    }
  } catch (err: unknown) {
    return {
      assertionId: assertion.assertionId,
      category: assertion.category,
      isHardGate: assertion.isHardGate,
      passed: false,
      reason: `Assertion evaluation internal error: ${(err as Error).message}`,
    };
  }
}

/**
 * Recursive schema node validator for Benchmark SCHEMA_VALIDATION assertions.
 * Strict, deterministic, safe JSON schema evaluator with bounded recursion depth.
 */
function validateSchemaNode(
  data: unknown,
  schema: Record<string, unknown>,
  path: string,
  depth: number = 0
): string[] {
  const errors: string[] = [];

  if (depth > 12) {
    errors.push(`${path}: maximum schema recursion depth exceeded`);
    return errors;
  }

  // Exact literal / const check
  if (schema.const !== undefined) {
    if (data !== schema.const) {
      errors.push(`${path}: expected exact value '${String(schema.const)}', got '${String(data)}'`);
    }
  }

  // Type check
  if (schema.type) {
    const expectedType = schema.type as string;
    if (expectedType === "object") {
      if (typeof data !== "object" || data === null || Array.isArray(data)) {
        errors.push(`${path}: expected object, got ${Array.isArray(data) ? "array" : typeof data}`);
        return errors;
      }
    } else if (expectedType === "array") {
      if (!Array.isArray(data)) {
        errors.push(`${path}: expected array, got ${typeof data}`);
        return errors;
      }
    } else if (expectedType === "string") {
      if (typeof data !== "string") {
        errors.push(`${path}: expected string, got ${typeof data}`);
        return errors;
      }
    } else if (expectedType === "number") {
      if (typeof data !== "number" || Number.isNaN(data)) {
        errors.push(`${path}: expected number, got ${typeof data}`);
        return errors;
      }
    } else if (expectedType === "integer") {
      if (typeof data !== "number" || !Number.isInteger(data)) {
        errors.push(`${path}: expected integer, got ${typeof data}`);
        return errors;
      }
    } else if (expectedType === "boolean") {
      if (typeof data !== "boolean") {
        errors.push(`${path}: expected boolean, got ${typeof data}`);
        return errors;
      }
    }
  }

  // String constraints
  if (typeof data === "string") {
    if (schema.minLength !== undefined && typeof schema.minLength === "number") {
      if (data.length < schema.minLength) {
        errors.push(`${path}: string length ${data.length} is less than minLength ${schema.minLength}`);
      }
    }
    if (schema.maxLength !== undefined && typeof schema.maxLength === "number") {
      if (data.length > schema.maxLength) {
        errors.push(`${path}: string length ${data.length} is greater than maxLength ${schema.maxLength}`);
      }
    }
  }

  // Number constraints
  if (typeof data === "number" && !Number.isNaN(data)) {
    if (schema.minimum !== undefined && typeof schema.minimum === "number") {
      if (data < schema.minimum) {
        errors.push(`${path}: number ${data} is less than minimum ${schema.minimum}`);
      }
    }
    if (schema.maximum !== undefined && typeof schema.maximum === "number") {
      if (data > schema.maximum) {
        errors.push(`${path}: number ${data} is greater than maximum ${schema.maximum}`);
      }
    }
    if (schema.exclusiveMinimum !== undefined && typeof schema.exclusiveMinimum === "number") {
      if (data <= schema.exclusiveMinimum) {
        errors.push(`${path}: number ${data} must be strictly greater than ${schema.exclusiveMinimum}`);
      }
    }
  }

  // Enum constraints
  if (schema.enum && Array.isArray(schema.enum)) {
    if (!schema.enum.includes(data)) {
      errors.push(`${path}: value '${String(data)}' is not in enum [${schema.enum.join(", ")}]`);
    }
  }

  // Object constraints
  if (typeof data === "object" && data !== null && !Array.isArray(data)) {
    const record = data as Record<string, unknown>;

    // Required properties
    if (schema.required && Array.isArray(schema.required)) {
      for (const reqProp of schema.required) {
        if (record[reqProp] === undefined || record[reqProp] === null) {
          errors.push(`${path}: missing required property '${reqProp}'`);
        }
      }
    }

    // Properties validation
    if (schema.properties && typeof schema.properties === "object") {
      const properties = schema.properties as Record<string, Record<string, unknown>>;
      for (const [propName, propSchema] of Object.entries(properties)) {
        if (record[propName] !== undefined && record[propName] !== null) {
          errors.push(...validateSchemaNode(record[propName], propSchema, `${path}.${propName}`, depth + 1));
        }
      }
    }

    // Custom named deterministic object rules
    if (schema.customRules && Array.isArray(schema.customRules)) {
      for (const rule of schema.customRules) {
        if (rule === "INDEX_IN_ARRAY_RANGE" || rule === "correct_index_in_bounds") {
          const correctIndex = record.correct_index;
          const options = record.options;
          if (
            typeof correctIndex !== "number" ||
            !Number.isInteger(correctIndex) ||
            !Array.isArray(options) ||
            correctIndex < 0 ||
            correctIndex >= options.length
          ) {
            errors.push(
              `${path}: correct_index (${correctIndex}) must be an integer between 0 and options.length - 1 (${Array.isArray(options) ? options.length : "non-array"})`
            );
          }
        } else if (rule === "ANSWER_KEY_IN_OPTIONS") {
          const answerKey = record.answer_key;
          const options = record.options;
          if (
            typeof answerKey !== "string" ||
            !answerKey.trim() ||
            !Array.isArray(options) ||
            !options.includes(answerKey)
          ) {
            errors.push(
              `${path}: answer_key ('${answerKey}') must be a non-empty string exactly matching one of options [${Array.isArray(options) ? options.join(", ") : "non-array"}]`
            );
          }
        } else if (rule === "DIFFICULTY_IS_STANDARD") {
          if (record.difficulty !== "STANDARD") {
            errors.push(`${path}: difficulty must be exactly 'STANDARD', got '${record.difficulty}'`);
          }
        } else {
          errors.push(`${path}: unknown custom rule '${rule}'`);
        }
      }
    }
  }

  // Array constraints
  if (Array.isArray(data)) {
    if (schema.minItems !== undefined && typeof schema.minItems === "number") {
      if (data.length < schema.minItems) {
        errors.push(`${path}: array length ${data.length} is less than minItems ${schema.minItems}`);
      }
    }
    if (schema.maxItems !== undefined && typeof schema.maxItems === "number") {
      if (data.length > schema.maxItems) {
        errors.push(`${path}: array length ${data.length} is greater than maxItems ${schema.maxItems}`);
      }
    }
    if (schema.items && typeof schema.items === "object") {
      const itemSchema = schema.items as Record<string, unknown>;
      data.forEach((item, idx) => {
        errors.push(...validateSchemaNode(item, itemSchema, `${path}[${idx}]`, depth + 1));
      });
    }
  }

  return errors;
}
