import { describe, it, expect, vi } from "vitest";
vi.mock("server-only", () => ({}));

import * as grading from "./grading";
import * as memory from "./memory";
import * as style from "./style";

describe("Legal Guards Order", () => {
  it("grading.ts checks legal before limits and AI", async () => {
    expect(grading.runGradingAgent.toString().indexOf("requireCurrentLegalAcceptance")).toBeLessThan(grading.runGradingAgent.toString().indexOf("runWithProfeaUsage"));
    expect(grading.runGradingAgent.toString().indexOf("requireCurrentLegalAcceptance")).toBeLessThan(grading.runGradingAgent.toString().indexOf("getGradingGraph"));
  });

  it("memory.ts checks legal before limits and AI", async () => {
    expect(memory.generateStudentMemory.toString().indexOf("_memoryDeps.requireCurrentLegalAcceptance")).toBeLessThan(memory.generateStudentMemory.toString().indexOf("_memoryDeps.runWithProfeaUsage"));
    expect(memory.generateStudentMemory.toString().indexOf("_memoryDeps.requireCurrentLegalAcceptance")).toBeLessThan(memory.generateStudentMemory.toString().indexOf("_memoryDeps.runAiGateway"));
  });

  it("style.ts checks legal before limits and AI", async () => {
    expect(style.generateStyleProfile.toString().indexOf("_styleDeps.requireCurrentLegalAcceptance")).toBeLessThan(style.generateStyleProfile.toString().indexOf("_styleDeps.runWithProfeaUsage"));
    expect(style.generateStyleProfile.toString().indexOf("_styleDeps.requireCurrentLegalAcceptance")).toBeLessThan(style.generateStyleProfile.toString().indexOf("_styleDeps.runAiGateway"));
  });
});
