import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderToString } from "react-dom/server";

const mockGetRubrics = vi.fn();
const mockGetRubric = vi.fn();

vi.mock("@/app/actions/rubrics", () => ({
  getRubrics: () => mockGetRubrics(),
  getRubric: (id: string) => mockGetRubric(id),
}));

import RubricsLibraryPage from "../../src/app/app/evaluaciones/rubricas/page";
import RubricDetailPage from "../../src/app/app/evaluaciones/rubricas/[id]/page";

describe("COMPLETION-03-R2 Open/Load Rubric Detail Integration Test", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("1. Biblioteca enlaza cada rúbrica usando su ID real", async () => {
    mockGetRubrics.mockResolvedValue([
      {
        id: "real-rubric-id-999",
        name: "Rúbrica de Ciencias",
        criteria_json: [{ name: "Hipótesis", maxPoints: 5 }],
      },
    ]);

    const element = await RubricsLibraryPage();
    const html = renderToString(element);

    expect(html).toContain('href="/app/evaluaciones/rubricas/real-rubric-id-999"');
    expect(html).toContain("Rúbrica de Ciencias");
  });

  it("2. La página [id] invoca getRubric exclusivamente con params.id", async () => {
    mockGetRubric.mockResolvedValue({
      success: true,
      rubric: {
        id: "target-rubric-456",
        name: "Rúbrica de Lenguaje",
        criteria_json: [],
      },
    });

    const params = Promise.resolve({ id: "target-rubric-456" });
    const element = await RubricDetailPage({ params });
    renderToString(element);

    expect(mockGetRubric).toHaveBeenCalledTimes(1);
    expect(mockGetRubric).toHaveBeenCalledWith("target-rubric-456");
  });

  it("3. Respuesta exitosa renderiza nombre, criterios persistidos y botón de retorno", async () => {
    mockGetRubric.mockResolvedValue({
      success: true,
      rubric: {
        id: "rubric-101",
        name: "Rúbrica de Debate",
        criteria_json: [
          {
            name: "Argumentación",
            description: "Claridad y solidez en las ideas",
            maxPoints: 8,
          },
        ],
      },
    });

    const params = Promise.resolve({ id: "rubric-101" });
    const element = await RubricDetailPage({ params });
    const html = renderToString(element);

    expect(html).toContain("Rúbrica de Debate");
    expect(html).toContain("Argumentación");
    expect(html).toContain("Claridad y solidez en las ideas");
    expect(html).toMatch(/8.*pts/);
    expect(html).toContain('href="/app/evaluaciones/rubricas"');
  });

  it("4. Respuesta exitosa con criterios vacíos renderiza estado 'Sin criterios definidos'", async () => {
    mockGetRubric.mockResolvedValue({
      success: true,
      rubric: {
        id: "rubric-empty-202",
        name: "Rúbrica Vacía",
        criteria_json: [],
      },
    });

    const params = Promise.resolve({ id: "rubric-empty-202" });
    const element = await RubricDetailPage({ params });
    const html = renderToString(element);

    expect(html).toContain("Rúbrica Vacía");
    expect(html).toContain("Sin criterios definidos");
    expect(html).toContain('href="/app/evaluaciones/rubricas"');
  });

  it("5. Respuesta notFound o acceso inválido renderiza estado seguro 'Rúbrica no encontrada'", async () => {
    mockGetRubric.mockResolvedValue({
      success: false,
      error: "Rúbrica no encontrada",
      notFound: true,
    });

    const params = Promise.resolve({ id: "non-existent-id" });
    const element = await RubricDetailPage({ params });
    const html = renderToString(element);

    expect(html).toContain("Rúbrica no encontrada");
    expect(html).not.toContain("Criterios de evaluación");
    expect(html).toContain('href="/app/evaluaciones/rubricas"');
  });

  it("6. Error técnico renderiza mensaje seguro sin exponer información interna y conserva retorno", async () => {
    mockGetRubric.mockResolvedValue({
      success: false,
      error: "Database error: RLS violation on table teacher_rubrics",
    });

    const params = Promise.resolve({ id: "error-id-555" });
    const element = await RubricDetailPage({ params });
    const html = renderToString(element);

    expect(html).toContain("No pudimos cargar la rúbrica");
    expect(html).not.toContain("Database error");
    expect(html).not.toContain("RLS violation");
    expect(html).not.toContain("teacher_rubrics");
    expect(html).toContain('href="/app/evaluaciones/rubricas"');
  });
});
