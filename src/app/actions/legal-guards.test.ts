import { test, describe, mock } from "node:test";
import assert from "node:assert";
import * as grading from "./grading";
import * as memory from "./memory";
import * as style from "./style";

describe("Legal Guards Order", () => {
  test("grading.ts checks legal before limits and AI", async () => {
    assert.ok(grading.runGradingAgent.toString().indexOf("requireCurrentLegalAcceptance") < grading.runGradingAgent.toString().indexOf("assertWithinPlanLimit"));
    assert.ok(grading.runGradingAgent.toString().indexOf("requireCurrentLegalAcceptance") < grading.runGradingAgent.toString().indexOf("getGradingGraph"));
  });

  test("memory.ts checks legal before limits and AI", async () => {
    assert.ok(memory.generateStudentMemory.toString().indexOf("requireCurrentLegalAcceptance") < memory.generateStudentMemory.toString().indexOf("assertWithinPlanLimit"));
    assert.ok(memory.generateStudentMemory.toString().indexOf("requireCurrentLegalAcceptance") < memory.generateStudentMemory.toString().indexOf("runGuardedAiGateway"));
  });

  test("style.ts checks legal before limits and AI", async () => {
    assert.ok(style.generateStyleProfile.toString().indexOf("requireCurrentLegalAcceptance") < style.generateStyleProfile.toString().indexOf("assertWithinPlanLimit"));
    assert.ok(style.generateStyleProfile.toString().indexOf("requireCurrentLegalAcceptance") < style.generateStyleProfile.toString().indexOf("runGuardedAiGateway"));
  });
});
