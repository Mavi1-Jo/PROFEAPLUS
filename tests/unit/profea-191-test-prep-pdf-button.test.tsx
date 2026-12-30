// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";

const { exportDocx, exportPdf } = vi.hoisted(() => ({
  exportDocx: vi.fn(async () => ({ ok: true as const, data: { exportId: "e1", filename: "a.docx" } })),
  exportPdf: vi.fn(async () => ({ ok: true as const, data: { exportId: "e2", filename: "a.pdf" } })),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/app/actions/test-prep", () => ({
  exportTestPrepDocumentDocx: exportDocx,
  exportTestPrepDocumentPdf: exportPdf,
}));

import { TestPrepExportPanel } from "@/components/test-prep/test-prep-export-panel";

afterEach(cleanup);

// PROFEA-191: la prueba preparada también se puede descargar en PDF.
describe("PROFEA-191 exportar a PDF", () => {
  it("genera el PDF y lo lista con su extensión", async () => {
    render(
      <TestPrepExportPanel
        documentId="doc-1"
        status="generated"
        hasQuestions
        exports={[{ id: "abcdef12-0000", format: "pdf", status: "ready", file_size_bytes: 10, created_at: "2026-12-01T12:00:00Z", expires_at: null }]}
      />
    );
    expect(screen.getByText("preparacion-prueba-abcdef12.pdf")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Generar PDF/ }));
    await waitFor(() => expect(exportPdf).toHaveBeenCalledWith("doc-1"));
    expect(exportDocx).not.toHaveBeenCalled();
  });
});
