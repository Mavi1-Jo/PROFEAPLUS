// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";

const BODY = [
  "Asunto: Apoyo en Matemática",
  "",
  "Estimado apoderado:",
  "Queremos coordinar un apoyo para este mes.",
  "Las sesiones serían los martes.",
  "",
  "Por favor confirme si puede asistir.",
].join("\n");

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { getUser: async () => ({ data: { user: { id: "u1" } } }) } }),
}));
vi.mock("@/app/actions/courses", () => ({ getCourses: async () => [{ id: "c1", name: "5°A", level: "5° básico" }] }));
vi.mock("@/app/actions/messages", () => ({
  getMessages: async () => [
    {
      id: "m1",
      message_type: "refuerzo",
      tone: "neutral",
      output_text: "Texto original de la IA",
      edited_text: BODY,
      created_at: "2026-12-20T12:00:00Z",
      source_type: "task",
      draft_status: "draft",
      alert_id: null,
      teacher_task_id: "t1",
      courses: { name: "5°A" },
      students: { first_name: "Alumno", last_name: "Ficticio" },
    },
  ],
}));
vi.mock("@/components/messages/message-wizard", () => ({ MessageWizard: () => null }));

import ComunicacionesPage from "@/app/app/comunicaciones/page";

afterEach(cleanup);

async function renderPage() {
  return render(await ComunicacionesPage({}));
}

describe("PROFEA-285: revisar un borrador desde el historial", () => {
  it("permite ver el mensaje completo y volver a contraerlo", async () => {
    await renderPage();
    const text = screen.getByTestId("message-history-text");
    expect(text.textContent).toBe(BODY);
    expect(text.className).toContain("line-clamp-3");

    const toggle = screen.getByRole("button", { name: "Ver mensaje completo" });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(toggle);

    expect(text.className).not.toContain("line-clamp-3");
    expect(text.className).toContain("whitespace-pre-line");
    fireEvent.click(screen.getByRole("button", { name: "Ver menos" }));
    expect(text.className).toContain("line-clamp-3");
  });

  it("copia el texto vigente completo, no la versión original", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });

    await renderPage();
    fireEvent.click(screen.getByRole("button", { name: "Copiar" }));

    expect(writeText).toHaveBeenCalledWith(BODY);
  });
});
