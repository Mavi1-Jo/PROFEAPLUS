// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, cleanup, screen, fireEvent, waitFor } from "@testing-library/react";

const actions = vi.hoisted(() => ({ getRubric: vi.fn(), getRubrics: vi.fn(), getRubricStatus: vi.fn(), changeRubricStatus: vi.fn() }));
const refresh = vi.hoisted(() => vi.fn());
vi.mock("@/app/actions/rubrics", () => actions);
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh }) }));
vi.mock("@/components/rubrics/rubric-delete-control", () => ({ RubricDeleteControl: () => <button>Eliminar borrador</button> }));

import { RubricStatusControl } from "@/components/rubrics/rubric-status-control";
import RubricDetailPage from "@/app/app/evaluaciones/rubricas/[id]/page";
import RubricsLibraryPage from "@/app/app/evaluaciones/rubricas/page";

const rubric = (status: string) => ({ id: "r1", name: "Ensayo", status, criteria_json: [{ name: "Tildes", description: "Uso", maxPoints: 5 }] });
const detail = async (status: string) => {
  actions.getRubric.mockResolvedValue({ success: true, rubric: rubric(status) });
  actions.getRubricStatus.mockResolvedValue(status);
  render(await RubricDetailPage({ params: Promise.resolve({ id: "r1" }) }));
};

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

describe("PROFEA-948: activar y archivar rúbricas", () => {
  it("un borrador ofrece Activar y no Archivar; una activa, al revés; una archivada, ninguno", () => {
    const { rerender } = render(<RubricStatusControl rubricId="r1" rubricName="Ensayo" status="draft" />);
    expect(screen.queryByRole("button", { name: "Activar" })).not.toBeNull();
    expect(screen.queryByRole("button", { name: "Archivar" })).toBeNull();
    rerender(<RubricStatusControl rubricId="r1" rubricName="Ensayo" status="active" />);
    expect(screen.queryByRole("button", { name: "Archivar" })).not.toBeNull();
    expect(screen.queryByRole("button", { name: "Activar" })).toBeNull();
    rerender(<RubricStatusControl rubricId="r1" rubricName="Ensayo" status="archived" />);
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("pide confirmación y recién entonces cambia el estado", async () => {
    actions.changeRubricStatus.mockResolvedValue({ success: true });
    render(<RubricStatusControl rubricId="r1" rubricName="Ensayo" status="active" />);
    fireEvent.click(screen.getByRole("button", { name: "Archivar" }));
    expect(actions.changeRubricStatus).not.toHaveBeenCalled();
    fireEvent.click(await screen.findByRole("button", { name: "Sí, archivar" }));
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(actions.changeRubricStatus).toHaveBeenCalledWith("r1", "archived");
  });

  it("muestra en español el motivo cuando el cambio se rechaza", async () => {
    actions.changeRubricStatus.mockResolvedValue({ success: false, error: "Solo se pueden activar borradores." });
    render(<RubricStatusControl rubricId="r1" rubricName="Ensayo" status="draft" />);
    fireEvent.click(screen.getByRole("button", { name: "Activar" }));
    fireEvent.click(await screen.findByRole("button", { name: "Sí, activar" }));
    expect(await screen.findByText("Solo se pueden activar borradores.")).toBeTruthy();
    expect(refresh).not.toHaveBeenCalled();
  });

  it("el detalle de una activa no ofrece eliminar borrador", async () => {
    await detail("active");
    expect(screen.queryByRole("button", { name: "Eliminar borrador" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Guardar cambios" })).not.toBeNull();
  });

  it("el detalle de una archivada es de solo lectura", async () => {
    await detail("archived");
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.getByText("Tildes")).toBeTruthy();
  });

  it("la biblioteca muestra el estado de cada rúbrica", async () => {
    actions.getRubrics.mockResolvedValue([rubric("draft"), { ...rubric("active"), id: "r2" }, { ...rubric("archived"), id: "r3" }]);
    render(await RubricsLibraryPage({}));
    for (const label of ["Borrador", "Activa", "Archivada"]) expect(screen.getByText(label)).toBeTruthy();
  });
});
