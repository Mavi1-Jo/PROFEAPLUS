// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, cleanup } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { RubricEditor } from "@/components/rubrics/rubric-editor";
import RubricsLibraryPage from "@/app/app/evaluaciones/rubricas/page";
import * as rubricsActions from "@/app/actions/rubrics";
import React from "react";

const mockPush = vi.fn();
const mockRefresh = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: mockPush,
    refresh: mockRefresh,
  }),
}));

vi.mock("@/app/actions/rubrics", () => ({
  createRubric: vi.fn(),
  getRubrics: vi.fn(),
}));

describe("COMPLETION-03 Rubric Create", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });


  describe("Caso 1: renderizado y edición", () => {
    it("muestra valores vacíos, permite edición y bloquea guardado sin nombre", async () => {
      const user = userEvent.setup();
      render(React.createElement(RubricEditor, null));

      const nameInput = screen.getByLabelText(/nombre de la rúbrica/i) as HTMLInputElement;
      expect(nameInput.value).toBe("");

      const saveBtn = screen.getByRole("button", { name: /guardar rúbrica/i });
      await user.click(saveBtn);

      expect(screen.getByText(/el nombre de la rúbrica es obligatorio/i)).toBeDefined();
      expect(rubricsActions.createRubric).not.toHaveBeenCalled();

      await user.type(nameInput, "Ensayo");
      expect(nameInput.value).toBe("Ensayo");
    });
  });

  describe("Caso 2: pending y doble envío", () => {
    it("deshabilita controles y previene doble envío mientras espera", async () => {
      const user = userEvent.setup();
      
      let resolvePromise: (val: { success?: true; error?: string; id?: string }) => void;
      vi.mocked(rubricsActions.createRubric).mockImplementation(() => {
        return new Promise((resolve) => {
          resolvePromise = resolve;
        });
      });

      render(React.createElement(RubricEditor, null));

      const nameInput = screen.getByLabelText(/nombre de la rúbrica/i) as HTMLInputElement;
      await user.type(nameInput, "Rúbrica válida");
      
      const criterionName = screen.getByLabelText(/nombre del criterio/i) as HTMLInputElement;
      await user.type(criterionName, "Criterio 1");
      
      const criterionDesc = screen.getByLabelText(/descripción/i) as HTMLInputElement;
      await user.type(criterionDesc, "Desc 1");

      const ptsInput = screen.getByLabelText(/puntos/i) as HTMLInputElement;
      await user.clear(ptsInput);
      await user.type(ptsInput, "10");

      const saveBtn = screen.getByRole("button", { name: /guardar rúbrica/i }) as HTMLButtonElement;
      await user.click(saveBtn);

      expect(screen.getByText(/guardando/i)).toBeDefined();
      expect(nameInput.disabled).toBe(true);
      expect(saveBtn.disabled).toBe(true);
      expect(rubricsActions.createRubric).toHaveBeenCalledTimes(1);
      expect(rubricsActions.createRubric).toHaveBeenCalledWith(
        "Rúbrica válida",
        [{ name: "Criterio 1", description: "Desc 1", maxPoints: 10 }]
      );

      expect(mockPush).not.toHaveBeenCalled();

      resolvePromise!({ success: true, id: "real-id-123" });

      await waitFor(() => {
        expect(mockPush).toHaveBeenCalledWith("/app/evaluaciones/rubricas?created=real-id-123");
      });
    });
  });

  describe("Caso 3: éxito con ID real", () => {
    it("navega usando el ID devuelto por el servidor", async () => {
      const user = userEvent.setup();
      vi.mocked(rubricsActions.createRubric).mockResolvedValue({ success: true, id: "controlled-uuid-999" });

      render(React.createElement(RubricEditor, null));

      await user.type(screen.getByLabelText(/nombre de la rúbrica/i), "Test ID");
      await user.type(screen.getByLabelText(/nombre del criterio/i), "Crit 1");
      await user.type(screen.getByLabelText(/descripción/i), "D1");
      
      const pts = screen.getByLabelText(/puntos/i);
      await user.clear(pts);
      await user.type(pts, "5");

      await user.click(screen.getByRole("button", { name: /guardar rúbrica/i }));

      await waitFor(() => {
        expect(mockPush).toHaveBeenCalledWith("/app/evaluaciones/rubricas?created=controlled-uuid-999");
        expect(mockRefresh).toHaveBeenCalled();
      });
    });
  });

  describe("Caso 4: error seguro y reintento", () => {
    it("oculta detalles técnicos, permite reintentar y conserva datos", async () => {
      const user = userEvent.setup();
      
      vi.mocked(rubricsActions.createRubric).mockRejectedValueOnce(new Error("Database connection timeout at 10.0.0.1"));
      
      render(React.createElement(RubricEditor, null));

      const nameInput = screen.getByLabelText(/nombre de la rúbrica/i) as HTMLInputElement;
      await user.type(nameInput, "Mi rúbrica");
      await user.type(screen.getByLabelText(/nombre del criterio/i), "Crit A");
      await user.type(screen.getByLabelText(/descripción/i), "Desc A");

      await user.click(screen.getByRole("button", { name: /guardar rúbrica/i }));

      await waitFor(() => {
        expect(screen.getByText(/Database connection timeout/)).toBeDefined();
      });

      expect(mockPush).not.toHaveBeenCalled();
      expect(nameInput.disabled).toBe(false);
      expect(nameInput.value).toBe("Mi rúbrica");

      vi.mocked(rubricsActions.createRubric).mockResolvedValueOnce({ success: true, id: "retry-id" });
      await user.click(screen.getByRole("button", { name: /guardar rúbrica/i }));

      await waitFor(() => {
        expect(mockPush).toHaveBeenCalledWith("/app/evaluaciones/rubricas?created=retry-id");
      });
    });
  });

  describe("Caso 5: respuesta exitosa sin ID", () => {
    it("se comporta como error seguro si el ID real no está presente", async () => {
      const user = userEvent.setup();
      
      vi.mocked(rubricsActions.createRubric).mockResolvedValue({ success: true }); 
      
      render(React.createElement(RubricEditor, null));

      await user.type(screen.getByLabelText(/nombre de la rúbrica/i), "Test no ID");
      await user.type(screen.getByLabelText(/nombre del criterio/i), "Crit");
      await user.type(screen.getByLabelText(/descripción/i), "Desc");

      await user.click(screen.getByRole("button", { name: /guardar rúbrica/i }));

      await waitFor(() => {
        expect(screen.getByText(/no se recibió el id/i)).toBeDefined();
      });

      expect(mockPush).not.toHaveBeenCalled();
    });
  });

  describe("Caso 6: biblioteca y query param", () => {
    it("muestra confirmación de creación solo si el ID de created coincide con una rúbrica en la lista devuelta", async () => {
      vi.mocked(rubricsActions.getRubrics).mockResolvedValue([
        { id: "owner-id", name: "Owner Rubric", criteria_json: [] }
      ]);

      const PageWithMatch = await RubricsLibraryPage({ searchParams: { created: "owner-id" } });
      render(PageWithMatch);

      expect(screen.getByText(/rúbrica creada correctamente/i)).toBeDefined();

      cleanup();

      const PageNoMatch = await RubricsLibraryPage({ searchParams: { created: "random-id" } });
      render(PageNoMatch);

      expect(screen.queryByText(/rúbrica creada correctamente/i)).toBeNull();
    });
  });
});
