// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, cleanup, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import React from "react";
import { RubricDeleteControl } from "@/components/rubrics/rubric-delete-control";
import * as rubricsActions from "@/app/actions/rubrics";
import * as persistenceActions from "@/app/actions/rubrics-persistence";

const mockPush = vi.fn();
const mockRefresh = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: mockPush,
    refresh: mockRefresh,
  }),
}));

vi.mock("@/app/actions/rubrics-persistence", () => ({
  getTeacherRubric: vi.fn(),
  deleteTeacherRubricDraft: vi.fn(),
  listTeacherRubrics: vi.fn(),
  createTeacherRubric: vi.fn(),
  updateTeacherRubric: vi.fn(),
  archiveTeacherRubric: vi.fn(),
}));

describe("COMPLETION-03-R3 Safe Delete Remainder Implementation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it("1. consulta elegibilidad con el ID real y no muestra el control durante carga", async () => {
    const eligibilitySpy = vi
      .spyOn(rubricsActions, "getRubricDeleteEligibility")
      .mockImplementation(() => new Promise(() => {}));

    render(React.createElement(RubricDeleteControl, { rubricId: "real-rubric-id-001", rubricName: "Rúbrica Test" }));

    expect(eligibilitySpy).toHaveBeenCalledTimes(1);
    expect(eligibilitySpy).toHaveBeenCalledWith("real-rubric-id-001");
    expect(screen.queryByRole("button", { name: /eliminar borrador/i })).toBeNull();
  });

  it("2. canDelete=true muestra el control y canDelete=false lo oculta", async () => {
    vi.spyOn(rubricsActions, "getRubricDeleteEligibility").mockResolvedValueOnce({
      success: true,
      canDelete: true,
    });

    const { unmount } = render(
      React.createElement(RubricDeleteControl, { rubricId: "real-rubric-id-002", rubricName: "Rúbrica Visible" })
    );

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /eliminar borrador/i })).toBeDefined();
    });

    unmount();

    vi.spyOn(rubricsActions, "getRubricDeleteEligibility").mockResolvedValueOnce({
      success: true,
      canDelete: false,
    });

    render(React.createElement(RubricDeleteControl, { rubricId: "real-rubric-id-003", rubricName: "Rúbrica Oculta" }));

    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByRole("button", { name: /eliminar borrador/i })).toBeNull();
  });

  it("3. el trigger abre el diálogo sin llamar deleteRubric", async () => {
    const user = userEvent.setup();
    vi.spyOn(rubricsActions, "getRubricDeleteEligibility").mockResolvedValue({
      success: true,
      canDelete: true,
    });
    const deleteSpy = vi.spyOn(rubricsActions, "deleteRubric").mockResolvedValue();

    render(React.createElement(RubricDeleteControl, { rubricId: "real-rubric-id-003", rubricName: "Rúbrica Ensayo" }));

    const triggerBtn = await screen.findByRole("button", { name: /eliminar borrador/i });
    await user.click(triggerBtn);

    expect(screen.getByRole("heading", { name: /eliminar borrador de rúbrica/i })).toBeDefined();
    expect(screen.getByText(/Rúbrica Ensayo/i)).toBeDefined();
    expect(deleteSpy).not.toHaveBeenCalled();
  });

  it("4. cancelar cierra sin mutación", async () => {
    const user = userEvent.setup();
    vi.spyOn(rubricsActions, "getRubricDeleteEligibility").mockResolvedValue({
      success: true,
      canDelete: true,
    });
    const deleteSpy = vi.spyOn(rubricsActions, "deleteRubric").mockResolvedValue();

    render(React.createElement(RubricDeleteControl, { rubricId: "real-rubric-id-004", rubricName: "Rúbrica Cancelar" }));

    const triggerBtn = await screen.findByRole("button", { name: /eliminar borrador/i });
    await user.click(triggerBtn);

    const cancelBtn = screen.getByRole("button", { name: /cancelar/i });
    await user.click(cancelBtn);

    await waitFor(() => {
      expect(screen.queryByRole("heading", { name: /eliminar borrador de rúbrica/i })).toBeNull();
    });
    expect(deleteSpy).not.toHaveBeenCalled();
  });

  it("5. confirmar llama una vez a deleteRubric con el ID real", async () => {
    const user = userEvent.setup();
    vi.spyOn(rubricsActions, "getRubricDeleteEligibility").mockResolvedValue({
      success: true,
      canDelete: true,
    });
    const deleteSpy = vi.spyOn(rubricsActions, "deleteRubric").mockResolvedValue();

    render(React.createElement(RubricDeleteControl, { rubricId: "target-id-555", rubricName: "Rúbrica Confirmar" }));

    const triggerBtn = await screen.findByRole("button", { name: /eliminar borrador/i });
    await user.click(triggerBtn);

    const dialog = screen.getByRole("dialog");
    const confirmBtn = within(dialog).getByRole("button", { name: /eliminar borrador/i });
    await user.click(confirmBtn);

    expect(deleteSpy).toHaveBeenCalledTimes(1);
    expect(deleteSpy).toHaveBeenCalledWith("target-id-555");
  });

  it("6. pending deshabilita controles e impide doble envío", async () => {
    const user = userEvent.setup();
    vi.spyOn(rubricsActions, "getRubricDeleteEligibility").mockResolvedValue({
      success: true,
      canDelete: true,
    });

    let resolveDelete: () => void;
    const deletePromise = new Promise<void>((resolve) => {
      resolveDelete = resolve;
    });
    const deleteSpy = vi.spyOn(rubricsActions, "deleteRubric").mockReturnValue(deletePromise);

    render(React.createElement(RubricDeleteControl, { rubricId: "real-rubric-id-006", rubricName: "Rúbrica Pending" }));

    const triggerBtn = await screen.findByRole("button", { name: /eliminar borrador/i });
    await user.click(triggerBtn);

    const dialog = screen.getByRole("dialog");
    const confirmBtn = within(dialog).getByRole("button", { name: /eliminar borrador/i }) as HTMLButtonElement;
    const cancelBtn = within(dialog).getByRole("button", { name: /cancelar/i }) as HTMLButtonElement;

    await user.click(confirmBtn);

    expect(confirmBtn.disabled).toBe(true);
    expect(cancelBtn.disabled).toBe(true);
    expect(within(dialog).getByText(/eliminando\.\.\./i)).toBeDefined();

    // Intentar segundo clic en confirm disabled
    await user.click(confirmBtn);

    expect(deleteSpy).toHaveBeenCalledTimes(1);

    resolveDelete!();
  });

  it("7. éxito navega y refresca solo después de resolver el servidor", async () => {
    const user = userEvent.setup();
    vi.spyOn(rubricsActions, "getRubricDeleteEligibility").mockResolvedValue({
      success: true,
      canDelete: true,
    });

    let resolveDelete: () => void;
    const deletePromise = new Promise<void>((resolve) => {
      resolveDelete = resolve;
    });
    vi.spyOn(rubricsActions, "deleteRubric").mockReturnValue(deletePromise);

    render(React.createElement(RubricDeleteControl, { rubricId: "real-rubric-id-007", rubricName: "Rúbrica Éxito" }));

    const triggerBtn = await screen.findByRole("button", { name: /eliminar borrador/i });
    await user.click(triggerBtn);

    const dialog = screen.getByRole("dialog");
    const confirmBtn = within(dialog).getByRole("button", { name: /eliminar borrador/i });
    await user.click(confirmBtn);

    expect(mockPush).not.toHaveBeenCalled();
    expect(mockRefresh).not.toHaveBeenCalled();

    resolveDelete!();

    await waitFor(() => {
      expect(mockPush).toHaveBeenCalledWith("/app/evaluaciones/rubricas");
      expect(mockRefresh).toHaveBeenCalledTimes(1);
    });
  });

  it("8. error muestra copy seguro, mantiene contexto y permite reintento con el mismo ID", async () => {
    const user = userEvent.setup();
    vi.spyOn(rubricsActions, "getRubricDeleteEligibility").mockResolvedValue({
      success: true,
      canDelete: true,
    });

    const deleteSpy = vi
      .spyOn(rubricsActions, "deleteRubric")
      .mockRejectedValueOnce(new Error("Database connection error stack details"))
      .mockResolvedValueOnce();

    render(React.createElement(RubricDeleteControl, { rubricId: "retry-rubric-uuid-888", rubricName: "Rúbrica Reintento" }));

    const triggerBtn = await screen.findByRole("button", { name: /eliminar borrador/i });
    await user.click(triggerBtn);

    const dialog = screen.getByRole("dialog");
    const confirmBtn = within(dialog).getByRole("button", { name: /eliminar borrador/i });
    await user.click(confirmBtn);

    const errorMsg = await screen.findByText("No se pudo eliminar el borrador. Inténtalo nuevamente.");
    expect(errorMsg).toBeDefined();

    // El diálogo permanece abierto con su contexto
    expect(screen.getByRole("heading", { name: /eliminar borrador de rúbrica/i })).toBeDefined();

    // Reintento con el mismo ID
    const retryConfirmBtn = within(dialog).getByRole("button", { name: /eliminar borrador/i });
    await user.click(retryConfirmBtn);

    expect(deleteSpy).toHaveBeenCalledTimes(2);
    expect(deleteSpy).toHaveBeenLastCalledWith("retry-rubric-uuid-888");

    await waitFor(() => {
      expect(mockPush).toHaveBeenCalledWith("/app/evaluaciones/rubricas");
    });
  });

  it("9. deleteRubric conserva not-found indistinguible y restricción draft-only sin owner input", async () => {
    vi.mocked(persistenceActions.deleteTeacherRubricDraft).mockResolvedValueOnce({
      ok: false,
      error: { code: "NOT_FOUND", message: "Rúbrica no encontrada" },
    });

    await expect(rubricsActions.deleteRubric("foreign-or-missing-id")).rejects.toThrow(
      "Rúbrica no encontrada"
    );

    expect(persistenceActions.deleteTeacherRubricDraft).toHaveBeenCalledTimes(1);
    expect(persistenceActions.deleteTeacherRubricDraft).toHaveBeenCalledWith("foreign-or-missing-id");
    expect(rubricsActions.deleteRubric.length).toBe(1);
  });

  it("10. un doble local stateful elimina el registro y una llamada independiente posterior a getRubric(deletedId) retorna not-found", async () => {
    interface RubricRecord {
      id: string;
      user_id: string;
      course_id: string | null;
      title: string;
      criteria: unknown[];
      total_score: number;
      status: "draft" | "active" | "archived";
      archived_at: string | null;
      created_at: string;
      updated_at: string;
    }

    const localStore = new Map<string, RubricRecord>();

    localStore.set("stateful-rubric-101", {
      id: "stateful-rubric-101",
      user_id: "teacher-123",
      course_id: null,
      title: "Rúbrica Demo Stateful",
      criteria: [{ name: "C1", description: "D1", maxPoints: 10 }],
      total_score: 10,
      status: "draft",
      archived_at: null,
      created_at: "2026-07-26T00:00:00Z",
      updated_at: "2026-07-26T00:00:00Z",
    });

    vi.mocked(persistenceActions.getTeacherRubric).mockImplementation(async (id: string) => {
      const found = localStore.get(id);
      if (!found) {
        return { ok: false, error: { code: "NOT_FOUND", message: "Rúbrica no encontrada" } };
      }
      return { ok: true, data: found };
    });

    vi.mocked(persistenceActions.deleteTeacherRubricDraft).mockImplementation(async (id: string) => {
      const found = localStore.get(id);
      if (!found) {
        return { ok: false, error: { code: "NOT_FOUND", message: "Rúbrica no encontrada" } };
      }
      localStore.delete(id);
      return { ok: true, data: undefined };
    });

    // 1. Verificar lectura previa
    const initialGet = await rubricsActions.getRubric("stateful-rubric-101");
    expect(initialGet).toEqual({
      success: true,
      rubric: {
        id: "stateful-rubric-101",
        name: "Rúbrica Demo Stateful",
        criteria_json: [{ name: "C1", description: "D1", maxPoints: 10 }],
      },
    });

    // 2. Ejecutar eliminación
    await rubricsActions.deleteRubric("stateful-rubric-101");

    // 3. Ejecutar lectura independiente posterior
    const subsequentGet = await rubricsActions.getRubric("stateful-rubric-101");
    expect(subsequentGet).toEqual({
      success: false,
      error: "Rúbrica no encontrada",
      notFound: true,
    });
  });
});
