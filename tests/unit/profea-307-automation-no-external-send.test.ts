/**
 * PROFEA-307: las acciones de fábrica que el catálogo marca con efecto externo (recordatorio y aviso
 * a la familia) hoy no envían nada: no hay proveedor de correo ni de mensajería configurado.
 * Ni siquiera al pedir un canal externo y con consentimiento deben salir a la red.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { executeCommunicationActionCommit } from "@/lib/automation/adapters/communication-adapter";
import { getActionMetadata } from "@/lib/automation/registries/action-registry";
import { FLOW_TEMPLATE_REGISTRY } from "@/lib/automation/registries/flow-template-registry";
import type { ActionType, AutomationExecutionPrincipal } from "@/lib/automation/types";

const principal = { teacher_id: "docente" } as unknown as AutomationExecutionPrincipal;

const externalSteps = Object.values(FLOW_TEMPLATE_REGISTRY).flatMap((t) =>
  t.action_steps
    .filter((s) => getActionMetadata(s.action_type)?.external_side_effect)
    .map((s) => ({ template: t.template_id, action: s.action_type as ActionType, input: s.input_mapping })),
);

describe("automatizaciones de fábrica sin integraciones externas configuradas", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("ejecutar sus pasos con efecto externo no hace ninguna llamada de red", async () => {
    expect(externalSteps.length).toBeGreaterThan(0);
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const from = vi.fn();

    for (const step of externalSteps) {
      for (const channel of ["IN_APP", "EMAIL", "WHATSAPP"] as const) {
        await executeCommunicationActionCommit(
          { from } as never,
          principal,
          step.action,
          { ...(step.input as Record<string, unknown>) },
          "paso",
          { channel, consentRecords: [{ recipient_id: "r", channel, status: "GRANTED", consent_scope: "ALL" as never }] },
        );
      }
    }

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(from).not.toHaveBeenCalled();
  });
});
