import { describe, expect, it } from "vitest";
import { existsSync } from "node:fs";
import { getFlowTemplate } from "@/lib/automation/registries/flow-template-registry";
import { getActionMetadata } from "@/lib/automation/registries/action-registry";

/**
 * PROFEA-708 -- caracterizacion de convivencia/derivacion.
 * Fija las salvaguardas declaradas (aprobacion docente obligatoria, sin
 * diagnostico clinico, sin sancion automatica) y la brecha conocida
 * (sin servicio de dominio: el registro docente persistido y el alcance
 * multirrol requieren confirmacion del Owner).
 */
describe("PROFEA-708 convivencia y derivacion (contrato actual)", () => {
  it.each(["MF10", "RF11"])("%s exige aprobacion docente en la derivacion", (id) => {
    const t = getFlowTemplate(id)!;
    expect(t.approval_preference).toBe("ALWAYS_HUMAN_APPROVAL");
    expect(t.risk_tier).toBe("R2");
    const step = t.action_steps.find((s) => s.action_type === "wellbeing.create_referral")!;
    expect(step.approval_preference).toBe("ALWAYS_HUMAN_APPROVAL");
  });

  it("MF10 prohibe diagnostico clinico y protege privacidad", () => {
    const t = getFlowTemplate("MF10")!;
    expect(t.governance_notes).toMatch(/No diagn[oó]stico cl[ií]nico/i);
    expect(t.governance_notes).toMatch(/Privacidad estricta/i);
  });

  it("ningun paso de MF10/RF11 aplica sanciones ni acciones externas automaticas", () => {
    for (const id of ["MF10", "RF11"]) {
      for (const s of getFlowTemplate(id)!.action_steps) {
        const meta = getActionMetadata(s.action_type)!;
        expect(meta.external_side_effect).toBe(false);
        expect(meta.uses_ai).toBe(false);
      }
    }
  });

  it("la derivacion requiere aprobacion y auditoria con hash de aprobacion", () => {
    const meta = getActionMetadata("wellbeing.create_referral")!;
    expect(meta.minimum_approval_policy).toBe("ALWAYS_HUMAN_APPROVAL");
    expect(meta.risk_level).toBe("R2_MANDATORY_APPROVAL");
    expect(meta.audit_requirements).toContain("APPROVAL_HASH");
    expect(meta.retryable).toBe(false);
  });

  it("el servicio de dominio existe; la accion de automatizacion sigue DEFERRED_V2 (alcance multirrol pendiente del Owner)", () => {
    const meta = getActionMetadata("wellbeing.create_referral")!;
    expect(meta.V1_status).toBe("DEFERRED_V2");
    expect(meta.current_source_support).toBe("NONE");
    expect(existsSync("src/lib/domains/wellbeing/wellbeing-service.ts")).toBe(true);
  });
});
