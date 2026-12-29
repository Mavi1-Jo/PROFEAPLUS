// @vitest-environment jsdom
/** PROFEA-298: la vista previa y la apertura usan el contacto que el docente acaba de confirmar. */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import React from "react";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { WhatsAppDeepLinkButton } from "@/components/messages/whatsapp-deeplink-button";

const mocks = vi.hoisted(() => ({
  update: vi.fn(),
  record: vi.fn(),
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() },
}));

vi.mock("@/app/actions/students", () => ({ updateStudentGuardianContact: mocks.update }));
vi.mock("@/app/actions/messages", () => ({ recordWhatsAppDeepLinkOpened: mocks.record }));
vi.mock("sonner", () => ({ toast: mocks.toast }));

function correctContact(storedPhone: string, typedPhone: string) {
  render(
    <WhatsAppDeepLinkButton
      messageText="Estimada familia"
      studentId="s1"
      studentName="Lucas Ficticio"
      initialGuardianName="Nombre Anterior"
      initialPhone={storedPhone}
      initialConsentStatus="PENDING"
    />
  );
  fireEvent.click(screen.getByRole("button", { name: /Abrir en WhatsApp/i }));
  fireEvent.change(screen.getByLabelText(/WhatsApp del Apoderado/i), { target: { value: typedPhone } });
  fireEvent.change(screen.getByLabelText(/Nombre del Apoderado/i), { target: { value: "Nombre Corregido" } });
  fireEvent.click(screen.getByLabelText(/Cuento con autorización/i));
  fireEvent.click(screen.getByRole("button", { name: /Guardar y Continuar|Continuar/i }));
}

describe("PROFEA-298: contacto corregido antes de abrir WhatsApp", () => {
  const open = vi.fn();
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.update.mockResolvedValue({ success: true });
    open.mockReturnValue({ opener: null });
    vi.stubGlobal("open", open);
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it.each([
    ["un número guardado válido", "56987654321"],
    ["un número guardado mal escrito", "123"],
  ])("con %s, muestra y abre el número y nombre confirmados", async (_caso, stored) => {
    correctContact(stored, "911112222");
    const preview = await screen.findByRole("button", { name: /Continuar a WhatsApp/i });
    expect(document.body.textContent).toContain("+56 9 1111 2222");
    expect(document.body.textContent).toContain("Nombre Corregido");
    expect(document.body.textContent).not.toContain("Nombre Anterior");
    fireEvent.click(preview);
    await waitFor(() => expect(open).toHaveBeenCalledTimes(1));
    expect(open.mock.calls[0][0]).toContain("56911112222");
  });
});
