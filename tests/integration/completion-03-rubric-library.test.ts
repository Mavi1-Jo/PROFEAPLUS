// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import React from "react";

const mockAuthGetUser = vi.fn();
const mockRepoList = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: mockAuthGetUser },
  }),
}));

vi.mock("@/lib/supabase/repositories/persistence", () => ({
  createPersistenceRepository: () => ({
    rubrics: { list: mockRepoList },
  }),
}));

import { listTeacherRubrics } from "@/app/actions/rubrics-persistence";

const mockGetRubrics = vi.fn();
vi.mock("@/app/actions/rubrics", () => ({
  getRubrics: () => mockGetRubrics(),
}));

import RubricsLibraryPage from "@/app/app/evaluaciones/rubricas/page";
import { AppSidebar } from "@/components/app-sidebar";

vi.mock("next/navigation", () => ({
  usePathname: () => "/app/evaluaciones/rubricas",
}));

describe("COMPLETION-03 Rubric Library", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  describe("Caso 1: listado owner-scoped", () => {
    it("obtiene el usuario autenticado y delega a la frontera protegida sin aceptar owner suministrado", async () => {
      mockAuthGetUser.mockResolvedValue({ data: { user: { id: "teacher-123" } }, error: null });
      mockRepoList.mockResolvedValue([]);

      const result = await listTeacherRubrics();
      
      expect(mockAuthGetUser).toHaveBeenCalledTimes(1);
      expect(mockRepoList).toHaveBeenCalledTimes(1);
      
      // Aseguramos que la llamada al repositorio no acepta un owner desde listTeacherRubrics
      // porque el repositorio ya se instancia con supabase auth de forma segura
      expect(mockRepoList).toHaveBeenCalledWith({ courseId: undefined, status: undefined });
      expect(result.ok).toBe(true);
    });
  });

  describe("UI de la Biblioteca", () => {
    it("Caso 2: UI con resultados", async () => {
      mockGetRubrics.mockResolvedValue([
        { id: "rubric-1", name: "Rúbrica de Ensayo", criteria_json: [{ maxPoints: 10 }, { maxPoints: 10 }] },
        { id: "rubric-2", name: "Rúbrica de Matemáticas", criteria_json: [{ maxPoints: 5 }] },
      ]);

      const ui = await RubricsLibraryPage();
      render(ui);

      expect(mockGetRubrics).toHaveBeenCalledTimes(1);
      
      expect(screen.getByText("Rúbrica de Ensayo")).toBeDefined();
      expect(screen.getByText("Rúbrica de Matemáticas")).toBeDefined();
      expect(screen.getByText("Puntaje máximo: 20 pts")).toBeDefined();
      expect(screen.getByText("Puntaje máximo: 5 pts")).toBeDefined();

      expect(screen.queryByRole("button", { name: /crear/i })).toBeNull();
      expect(screen.queryByRole("button", { name: /editar/i })).toBeNull();
      expect(screen.queryByRole("button", { name: /eliminar/i })).toBeNull();
    });

    it("Caso 3: lista vacía", async () => {
      mockGetRubrics.mockResolvedValue([]);

      const ui = await RubricsLibraryPage();
      render(ui);

      expect(screen.getByText("Aún no tienes rúbricas guardadas.")).toBeDefined();
      expect(screen.queryByText("Rúbrica de Ensayo")).toBeNull();
      expect(screen.queryByRole("button", { name: /crear/i })).toBeNull();
    });

    it("Caso 4: error seguro", async () => {
      mockGetRubrics.mockRejectedValue(new Error("Database connection failed (FATAL_ERROR)"));

      const ui = await RubricsLibraryPage();
      render(ui);

      expect(screen.getByText(/No pudimos cargar tus rúbricas. Intenta nuevamente/i)).toBeDefined();
      expect(screen.queryByText(/FATAL_ERROR/)).toBeNull();
      expect(screen.queryByText(/Database connection failed/i)).toBeNull();
    });
  });

  describe("Caso 5: sidebar", () => {
    it("Renderiza un único enlace Rúbricas y no altera otros", () => {
      render(
        React.createElement(AppSidebar, {
          isAdmin: false,
          isAuthenticated: true,
          initialExpandedGroups: { evaluaciones: true },
        })
      );

      const rubricsLinks = screen.getAllByRole("link", { name: /Rúbricas/i });
      expect(rubricsLinks).toHaveLength(1);
      expect(rubricsLinks[0].getAttribute("href")).toBe("/app/evaluaciones/rubricas");

      expect(screen.getByRole("link", { name: /Banco de preguntas/i })).toBeDefined();
    });
  });
});
