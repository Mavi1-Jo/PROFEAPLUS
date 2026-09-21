// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import React from "react";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { CurriculumOaPicker } from "@/components/curriculum/curriculum-oa-picker";

describe("CurriculumOaPicker Component (P0-01)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it("renders with suggested mode active and displays header", () => {
    render(
      <CurriculumOaPicker
        value=""
        onChange={vi.fn()}
      />
    );

    expect(screen.getByText(/Objetivos de Aprendizaje \(OA\)/i)).toBeDefined();
    expect(screen.getByText(/Curriculum Engine/i)).toBeDefined();
    expect(screen.getByTestId("oa-mode-suggested")).toBeDefined();
    expect(screen.getByTestId("oa-mode-manual")).toBeDefined();
  });

  it("auto-filters OAs by subject and level props", () => {
    render(
      <CurriculumOaPicker
        subject="Lenguaje y Comunicación"
        level="4° Básico"
        value=""
        onChange={vi.fn()}
      />
    );

    // Should find the 2 Lenguaje 1°-4° básico OAs
    expect(screen.getByTestId("oa-item-cl_len_b14_oa01")).toBeDefined();
    expect(screen.getByTestId("oa-item-cl_len_b14_oa05")).toBeDefined();
    // Should NOT find the math OA
    expect(screen.queryByTestId("oa-item-cl_mat_b14_oa04")).toBeNull();
  });

  it("selecting an OA updates the text with provenance metadata and calls onChange", () => {
    const handleChange = vi.fn();
    render(
      <CurriculumOaPicker
        subject="Lenguaje"
        level="4° Básico"
        value=""
        onChange={handleChange}
      />
    );

    const oa1Btn = screen.getByTestId("oa-item-cl_len_b14_oa01");
    fireEvent.click(oa1Btn);

    expect(handleChange).toHaveBeenCalledTimes(1);
    expect(handleChange).toHaveBeenCalledWith(
      expect.stringContaining("[OA 01 | MINEDUC CL 2018]"),
      expect.arrayContaining([expect.objectContaining({ code: "OA 01" })])
    );
  });

  it("combines multiple selected OAs into formatted bullet points", () => {
    const handleChange = vi.fn();
    render(
      <CurriculumOaPicker
        subject="Lenguaje"
        level="4° Básico"
        value=""
        onChange={handleChange}
      />
    );

    fireEvent.click(screen.getByTestId("oa-item-cl_len_b14_oa01"));
    fireEvent.click(screen.getByTestId("oa-item-cl_len_b14_oa05"));

    expect(handleChange).toHaveBeenLastCalledWith(
      expect.stringMatching(/- \[OA 01 \| MINEDUC CL 2018\][\s\S]*- \[OA 05 \| MINEDUC CL 2018\]/),
      expect.arrayContaining([
        expect.objectContaining({ code: "OA 01" }),
        expect.objectContaining({ code: "OA 05" }),
      ])
    );
  });

  it("displays informative empty state when no OAs match the combination", () => {
    render(
      <CurriculumOaPicker
        subject="Educación Física"
        level="4° Básico"
        value=""
        onChange={vi.fn()}
      />
    );

    expect(screen.getByTestId("oa-empty-state")).toBeDefined();
    expect(
      screen.getByText(/Todavía no tenemos objetivos sugeridos para esta combinación/i)
    ).toBeDefined();
    expect(screen.getByTestId("oa-switch-to-manual")).toBeDefined();
  });

  it("switches to manual mode when clicking 'Escribir manualmente' from empty state", () => {
    render(
      <CurriculumOaPicker
        subject="Educación Física"
        level="4° Básico"
        value=""
        onChange={vi.fn()}
      />
    );

    fireEvent.click(screen.getByTestId("oa-switch-to-manual"));

    expect(
      screen.getByText(/Ingreso libre: escribe o pega tus propios objetivos pedagógicos/i)
    ).toBeDefined();
  });

  it("allows typing custom objectives directly in the final textarea", () => {
    const handleChange = vi.fn();
    render(
      <CurriculumOaPicker
        value=""
        onChange={handleChange}
      />
    );

    const textarea = screen.getByTestId("oa-final-textarea");
    fireEvent.change(textarea, { target: { value: "Objetivo personalizado docente" } });

    expect(handleChange).toHaveBeenCalledWith("Objetivo personalizado docente", expect.any(Array));
  });

  it("allows removing a selected OA via chip", () => {
    const handleChange = vi.fn();
    render(
      <CurriculumOaPicker
        subject="Lenguaje"
        level="4° Básico"
        value="[OA 01 | MINEDUC CL 2018] Reconocer que los textos escritos..."
        onChange={handleChange}
      />
    );

    // Select OA 01
    fireEvent.click(screen.getByTestId("oa-item-cl_len_b14_oa01"));
    expect(screen.getByLabelText(/Eliminar OA 01/i)).toBeDefined();

    // Remove OA 01 via chip
    fireEvent.click(screen.getByLabelText(/Eliminar OA 01/i));
    expect(handleChange).toHaveBeenLastCalledWith("", []);
  });
});
