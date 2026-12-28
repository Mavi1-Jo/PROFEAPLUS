// @vitest-environment jsdom
/**
 * PROFEA-293 — el historial distingue un borrador aprobado de uno abierto en WhatsApp,
 * sin darlo por enviado, y muestra la hora de Chile aunque el servidor esté en UTC.
 */
import React from "react";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

const messages = vi.hoisted(() => ({ rows: [] as Record<string, unknown>[] }));

vi.mock("@/app/actions/courses", () => ({ getCourses: async () => [] }));
vi.mock("@/app/actions/messages", () => ({ getMessages: async () => messages.rows }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { getUser: async () => ({ data: { user: { id: "u1" } } }) } }),
}));
vi.mock("@/components/messages/message-wizard", () => ({ MessageWizard: () => null }));
vi.mock("@/components/auth/auth-modal-trigger", () => ({ AuthModalTrigger: () => null }));

import ComunicacionesPage from "@/app/app/comunicaciones/page";

const originalTz = process.env.TZ;
beforeAll(() => {
  process.env.TZ = "UTC";
});
afterAll(() => {
  process.env.TZ = originalTz;
});
afterEach(cleanup);

const row = (over: Record<string, unknown>) => ({
  id: "m1",
  message_type: "aviso",
  tone: "neutral",
  output_text: "Texto",
  edited_text: null,
  created_at: "2026-12-28T02:30:00Z",
  source_type: "manual",
  draft_status: "approved",
  whatsapp_opened_at: null,
  courses: null,
  students: null,
  ...over,
});

async function show(rows: Record<string, unknown>[]) {
  messages.rows = rows;
  const { container } = render(await ComunicacionesPage({}));
  return container.textContent ?? "";
}

describe("PROFEA-293: estado y hora en el historial de mensajes", () => {
  it("indica cuándo se abrió en WhatsApp, sin darlo por enviado", async () => {
    const text = await show([row({ whatsapp_opened_at: "2026-12-28T15:05:00Z" })]);

    expect(screen.getByText(/Abierto en WhatsApp/).textContent).toMatch(/28 (de )?dic.*12:05/);
    expect(text).not.toMatch(/Enviado|Entregado/);
  });

  it("un mensaje aprobado y nunca abierto no menciona WhatsApp en el historial", async () => {
    await show([row({})]);

    expect(screen.queryByText(/Abierto en WhatsApp/)).toBeNull();
  });

  it("muestra la fecha y hora de Chile, no la del servidor", async () => {
    const text = await show([row({})]);

    // es-CL muestra 12 o 24 horas según la versión de ICU.
    expect(text).toMatch(/27 (de )?dic.*(23:30|11:30\s*p)/);
  });
});
