import { test, describe, mock } from "node:test";
import assert from "node:assert";
import * as grading from "./grading";
import * as memory from "./memory";
import * as style from "./style";

describe("Legal Guards Order", () => {
  test("grading.ts checks legal before limits and AI", async () => {
    assert.ok(grading.runGradingAgent.toString().indexOf("_gradingDeps.requireCurrentLegalAcceptance") < grading.runGradingAgent.toString().indexOf("_gradingDeps.assertWithinPlanLimit"));
    assert.ok(grading.runGradingAgent.toString().indexOf("_gradingDeps.requireCurrentLegalAcceptance") < grading.runGradingAgent.toString().indexOf("_gradingDeps.getGradingGraph"));
  });

  test("memory.ts checks legal before limits and AI", async () => {
    assert.ok(memory.generateStudentMemory.toString().indexOf("_memoryDeps.requireCurrentLegalAcceptance") < memory.generateStudentMemory.toString().indexOf("_memoryDeps.assertWithinPlanLimit"));
    assert.ok(memory.generateStudentMemory.toString().indexOf("_memoryDeps.requireCurrentLegalAcceptance") < memory.generateStudentMemory.toString().indexOf("_memoryDeps.runAiGateway"));
  });

  test("style.ts checks legal before limits and AI", async () => {
    assert.ok(style.generateStyleProfile.toString().indexOf("_styleDeps.requireCurrentLegalAcceptance") < style.generateStyleProfile.toString().indexOf("_styleDeps.assertWithinPlanLimit"));
    assert.ok(style.generateStyleProfile.toString().indexOf("_styleDeps.requireCurrentLegalAcceptance") < style.generateStyleProfile.toString().indexOf("_styleDeps.runAiGateway"));
  });
});
