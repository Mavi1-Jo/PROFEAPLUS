import { describe, it, expect, vi } from "vitest";
import {
  getAutomationCatalog,
  simulateAutomationDryRun,
} from "../../src/lib/domains/automation/automation-service";
import { FLOW_TEMPLATE_REGISTRY } from "../../src/lib/automation/registries/flow-template-registry";


// PROFEA-36/39 (Owner, 28-12): hoy ningún evento está conectado al motor, así que nada se puede activar
// (ver tests/unit/engine-connection.test.ts). Estas pruebas conservan intactas sus aserciones sobre la lógica de
// activación y se ejecutan bajo la condición "los eventos ya están conectados".
vi.mock("@/lib/automation/engine/engine-connection", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/automation/engine/engine-connection")>()),
  isTriggerEngineConnected: () => true,
  // La espera de aprobación de flujos por evento se prueba en tests/unit/automation-approval-and-course.test.ts.
  isApprovalWaitMissing: () => false,
}));

describe("Automation Hub Catalog & Domain Service", () => {
  it("FLOW_TEMPLATE_TOTAL is strictly 29", () => {
    const registryKeys = Object.keys(FLOW_TEMPLATE_REGISTRY);
    expect(registryKeys.length).toBe(29);
  });

  it("getAutomationCatalog returns 29 items with human-friendly descriptions", () => {
    const catalog = getAutomationCatalog();
    expect(catalog.length).toBe(29);

    for (const item of catalog) {
      expect(item.id).toBeTruthy();
      expect(item.technicalCode).toBeTruthy();
      expect(item.name.length).toBeGreaterThan(3);
      expect(item.description.length).toBeGreaterThan(10);
      expect(item.category).toBeTruthy();
      expect(item.categoryLabel).toBeTruthy();
      expect(item.triggerDescription).toBeTruthy();
      expect(item.actionsDescription).toBeTruthy();
      expect(["R1", "R2", "R3"]).toContain(item.riskTier);
      expect(["ALWAYS_HUMAN_APPROVAL", "POLICY_OPTIONAL", "AUTO_ALLOWED"]).toContain(
        item.approvalPreference
      );
      expect(["E2E_EXECUTABLE", "PARTIAL", "CONTRACT_ONLY"]).toContain(item.executability);
    }
  });

  it("accurately classifies executability: 5 E2E, 12 Partial (incl. RF05 pending approval wait), 12 Contract-Only", () => {
    const catalog = getAutomationCatalog();

    const executable = catalog.filter((c) => c.executability === "E2E_EXECUTABLE");
    const partial = catalog.filter((c) => c.executability === "PARTIAL");
    const contractOnly = catalog.filter((c) => c.executability === "CONTRACT_ONLY");

    // PROFEA-938 (Owner decision 2026-12-21): RF05 is event-driven with mandatory human approval and the
    // engine has no approval wait yet, so it is no longer activable (PARTIAL) until that exists.
    expect(executable.length).toBe(5);
    expect(partial.length).toBe(12);
    expect(contractOnly.length).toBe(12);

    const executableIds = executable.map((c) => c.id).sort();
    expect(executableIds).toEqual(["MF04", "MF06", "MF07", "RF12", "RF14"].sort());
    expect(partial.map((c) => c.id)).toContain("RF05");

    // Non-executable items must have a blockerReason explaining why they cannot execute
    for (const p of partial) {
      expect(p.blockerReason).toBeTruthy();
    }
    for (const co of contractOnly) {
      expect(co.blockerReason).toBeTruthy();
    }
  });

  it("filters catalog by category accurately", () => {
    const catalog = getAutomationCatalog();

    const mandatory = catalog.filter((c) => c.category === "MANDATORY_FLOW");
    const research = catalog.filter((c) => c.category === "DEFAULT_RESEARCH_FLOW");
    const customizable = catalog.filter((c) => c.category === "CUSTOMIZABLE_FLOW");
    const hero = catalog.filter((c) => c.category === "HERO_FLOW");

    expect(mandatory.length).toBe(12);
    expect(research.length).toBe(8);
    expect(customizable.length).toBe(6);
    expect(hero.length).toBe(3);
    expect(mandatory.length + research.length + customizable.length + hero.length).toBe(29);
  });

  it("deterministic safe dry-run simulates execution without external side effects", () => {
    // Test dry run on an executable template (MF07 - Comunicación institucional with ALWAYS_HUMAN_APPROVAL)
    const sim = simulateAutomationDryRun("MF07", { courseName: "3° Básico A" });

    expect(sim.templateId).toBe("MF07");
    expect(sim.name).toBe("Comunicación institucional");
    expect(sim.trigger.family).toBe("INSTITUTIONAL_RULE");
    expect(sim.simulatedSteps.length).toBe(1);
    expect(sim.requiresHumanReview).toBe(true);

    // Verify all safety guarantees are explicit
    expect(sim.safetyGuarantees.length).toBeGreaterThanOrEqual(4);
    expect(sim.safetyGuarantees.some((g) => g.includes("WhatsApp"))).toBe(true);
    expect(sim.safetyGuarantees.some((g) => g.includes("Safe-Off"))).toBe(true);
  });

  it("deterministic safe dry-run simulates execution on task creation (MF04)", () => {
    const sim = simulateAutomationDryRun("MF04", { courseName: "5° Básico Historia" });

    expect(sim.templateId).toBe("MF04");
    expect(sim.simulatedSteps.length).toBe(2);
    expect(sim.simulatedSteps[1].actionType).toBe("task.create_teacher_task");
  });
});
