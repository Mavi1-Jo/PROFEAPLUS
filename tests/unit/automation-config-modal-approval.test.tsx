// @vitest-environment jsdom
/**
 * MF04 piloto (30-12): el modal debe poder activar una plantilla que solo deja borradores (POLICY_OPTIONAL)
 * sin forzar "aprobación siempre", que el motor aún no espera en flujos por evento y bloquearía la activación.
 */
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";

const crear = vi.fn().mockResolvedValue({ definitionId: "d", versionId: "v", status: "ENABLED" });

vi.mock("@/app/actions/automations", () => ({
  createOrActivateAutomationAction: (...a: unknown[]) => crear(...a),
  simulateDryRunAction: vi.fn().mockResolvedValue(null),
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { AutomationConfigModal } from "@/components/automations/automation-config-modal";
import { getAutomationCatalog } from "@/lib/domains/automation/automation-service";

afterEach(() => {
  cleanup();
  crear.mockClear();
});

describe("modal de configuración: preferencia de aprobación", () => {
  it("MF04 se activa con la opción de borradores (POLICY_OPTIONAL), no con aprobación siempre", async () => {
    const mf04 = getAutomationCatalog().find((c) => c.id === "MF04")!;
    expect(mf04.executability).toBe("E2E_EXECUTABLE");
    render(<AutomationConfigModal open onOpenChange={vi.fn()} template={mf04} courses={[{ id: "c1", name: "1° A" }]} />);

    expect((screen.getByTestId("approval-drafts-only") as HTMLInputElement).checked).toBe(true);
    fireEvent.click(screen.getByTestId("btn-activate-automation"));
    await waitFor(() => expect(crear).toHaveBeenCalledTimes(1));
    expect(crear.mock.calls[0][0]).toMatchObject({ templateId: "MF04", approvalPreference: "POLICY_OPTIONAL", status: "ENABLED" });
  });

  it("una plantilla que exige aprobación sigue mostrando solo la opción de aprobación", () => {
    const rf05 = getAutomationCatalog().find((c) => c.requiresApproval)!;
    render(<AutomationConfigModal open onOpenChange={vi.fn()} template={rf05} courses={[]} />);
    expect(screen.queryByTestId("approval-drafts-only")).toBeNull();
    expect(screen.getByText(/Requiere mi aprobación antes de enviar o guardar/)).toBeTruthy();
  });
});
