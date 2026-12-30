// @vitest-environment jsdom
/**
 * PROFEA-676: en la lista de exportaciones se distingue la versión docente de la del estudiante,
 * para no repartir por error el archivo que lleva las respuestas.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { testPrepExportAudience } from "@/lib/test-prep/export-audience";
import { TestPrepExportPanel } from "@/components/test-prep/test-prep-export-panel";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {} }) }));
vi.mock("@/app/actions/test-prep", () => ({ exportTestPrepDocumentDocx: vi.fn() }));

afterEach(cleanup);

const base = { format: "docx" as const, status: "ready" as const, file_size_bytes: 9000, created_at: "2026-12-30T00:00:00Z", expires_at: null };

describe("PROFEA-676 — versión docente o estudiante", () => {
  it("se reconoce por el nombre con que se guardó el archivo", () => {
    expect(testPrepExportAudience("u/d/preparacion-prueba-Repaso-docente-202612300011-087e43.docx")).toBe("teacher");
    expect(testPrepExportAudience("u/d/preparacion-prueba-Repaso-estudiante-202612300011-087e43.docx")).toBe("student");
    expect(testPrepExportAudience("u/d/preparacion-prueba-Repaso-estudiante-202612300011.pdf")).toBe("student");
  });

  it("no adivina en archivos antiguos ni confunde un título que diga estudiante", () => {
    expect(testPrepExportAudience("u/d/preparacion-prueba-Guia-estudiante.docx")).toBeNull();
    expect(testPrepExportAudience(null)).toBeNull();
  });

  it("la lista muestra a quién corresponde cada archivo", () => {
    render(
      <TestPrepExportPanel
        documentId="doc-1"
        status="generated"
        hasQuestions
        exports={[
          { ...base, id: "aaaaaaaa-1", audience: "teacher" },
          { ...base, id: "bbbbbbbb-2", audience: "student" },
        ]}
      />,
    );

    expect(screen.getByText("Versión docente")).toBeTruthy();
    expect(screen.getByText("Versión estudiante, sin respuestas")).toBeTruthy();
  });
});
