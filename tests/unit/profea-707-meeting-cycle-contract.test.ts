import { describe, expect, it } from "vitest";
import { existsSync } from "node:fs";
import { getFlowTemplate } from "@/lib/automation/registries/flow-template-registry";
import { getActionMetadata } from "@/lib/automation/registries/action-registry";

/**
 * PROFEA-707 -- caracterizacion del ciclo de reunion de apoderados.
 * Fija lo que SI esta garantizado hoy (minuta = borrador con aprobacion humana
 * obligatoria, nunca inventa acuerdos) y documenta lo que NO existe todavia
 * (servicio de reuniones, respuestas, persistencia de minuta y acuerdos).
 */
describe("PROFEA-707 ciclo de reunion de apoderados (contrato actual)", () => {
  it("RF07 exige aprobacion humana en la minuta y no es automatica", () => {
    const rf07 = getFlowTemplate("RF07")!;
    expect(rf07.approval_preference).toBe("ALWAYS_HUMAN_APPROVAL");
    const summary = rf07.action_steps.find((s) => s.action_type === "meeting.generate_summary")!;
    expect(summary.approval_preference).toBe("ALWAYS_HUMAN_APPROVAL");
    expect(rf07.governance_notes).toMatch(/never invent agreements/i);
  });

  it("la accion de minuta es R2 con aprobacion obligatoria y auditoria de hashes", () => {
    const meta = getActionMetadata("meeting.generate_summary")!;
    expect(meta.minimum_approval_policy).toBe("ALWAYS_HUMAN_APPROVAL");
    expect(meta.risk_level).toBe("R2_MANDATORY_APPROVAL");
    expect(meta.audit_requirements).toEqual(expect.arrayContaining(["INPUT_HASH", "OUTPUT_HASH", "PROPOSAL_HASH"]));
  });

  it("MF12 solo convoca y agenda seguimiento: no cubre respuestas ni minuta", () => {
    const mf12 = getFlowTemplate("MF12")!;
    expect(mf12.action_steps.map((s) => s.action_type)).toEqual([
      "communication.draft_course_message",
      "meeting.schedule_followup",
    ]);
  });

  it("el servicio de dominio existe; las acciones de automatizacion siguen DEFERRED_V2 (cableado pendiente)", () => {
    for (const t of ["meeting.generate_summary", "meeting.schedule_followup"]) {
      const meta = getActionMetadata(t)!;
      expect(meta.V1_status).toBe("DEFERRED_V2");
      expect(meta.current_source_support).toBe("NONE");
    }
    expect(existsSync("src/lib/domains/meetings/meeting-service.ts")).toBe(true);
  });
});
