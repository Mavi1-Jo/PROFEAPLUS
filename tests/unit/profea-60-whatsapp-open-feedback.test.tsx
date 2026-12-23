// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import React from "react";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { WhatsAppDeepLinkButton } from "@/components/messages/whatsapp-deeplink-button";

const mocks = vi.hoisted(() => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() },
}));

vi.mock("@/app/actions/students", () => ({ updateStudentGuardianContact: vi.fn() }));
vi.mock("@/app/actions/messages", () => ({ recordWhatsAppDeepLinkOpened: vi.fn().mockResolvedValue(undefined) }));
vi.mock("sonner", () => ({ toast: mocks.toast }));

function openConfirmedDialog() {
  render(
    <WhatsAppDeepLinkButton
      messageText="Estimada familia"
      studentId="s1"
      studentName="Lucas Ficticio"
      initialPhone="56987654321"
      initialGuardianName="Marta Ficticia"
      initialConsentStatus="GRANTED"
      messageId="m1"
    />
  );
  fireEvent.click(screen.getByRole("button", { name: /Abrir en WhatsApp/i }));
  fireEvent.click(screen.getByRole("button", { name: /Continuar a WhatsApp/i }));
}

describe("PROFEA-60: aviso al abrir WhatsApp", () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("abre sin la opción noopener (con ella el navegador siempre devuelve null) y aísla la ventana nueva", async () => {
    const popup = { opener: "pagina-del-docente" as unknown };
    const open = vi.fn().mockReturnValue(popup);
    vi.stubGlobal("open", open);
    openConfirmedDialog();
    await waitFor(() => expect(mocks.toast.success).toHaveBeenCalledWith("WhatsApp abierto. Recuerda presionar Enviar en la app."));
    expect(open.mock.calls[0][0]).toContain("https://wa.me/56987654321?text=");
    expect(open.mock.calls[0][2]).toBeUndefined();
    expect(popup.opener).toBeNull();
    expect(mocks.toast.warning).not.toHaveBeenCalled();
  });

  it("si el navegador no devuelve ventana, avisa que fue bloqueada", async () => {
    vi.stubGlobal("open", vi.fn().mockReturnValue(null));
    openConfirmedDialog();
    await waitFor(() => expect(mocks.toast.warning).toHaveBeenCalled());
    expect(mocks.toast.success).not.toHaveBeenCalled();
  });
});
