// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import React from "react";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { WhatsAppDeepLinkButton } from "@/components/messages/whatsapp-deeplink-button";

const mocks = vi.hoisted(() => ({
  record: vi.fn(),
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() },
}));

vi.mock("@/app/actions/students", () => ({ updateStudentGuardianContact: vi.fn() }));
vi.mock("@/app/actions/messages", () => ({ recordWhatsAppDeepLinkOpened: mocks.record }));
vi.mock("sonner", () => ({ toast: mocks.toast }));

function confirmOpen(onSuccess: () => void) {
  render(
    <WhatsAppDeepLinkButton
      messageText="Estimada familia"
      studentName="Lucas Ficticio"
      initialPhone="56987654321"
      initialConsentStatus="GRANTED"
      messageId="m1"
      onSuccess={onSuccess}
    />
  );
  fireEvent.click(screen.getByRole("button", { name: /Abrir en WhatsApp/i }));
  fireEvent.click(screen.getByRole("button", { name: /Continuar a WhatsApp/i }));
}

describe("PROFEA-296: una ventana bloqueada no cuenta como mensaje abierto", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.record.mockResolvedValue({ success: true });
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("si el navegador bloquea la ventana, no registra ni informa la apertura y deja reintentar", async () => {
    vi.stubGlobal("open", vi.fn().mockReturnValue(null));
    const onSuccess = vi.fn();
    confirmOpen(onSuccess);
    await waitFor(() => expect(mocks.toast.warning).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(mocks.record).not.toHaveBeenCalled();
    expect(onSuccess).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: /Continuar a WhatsApp/i })).toBeDefined();
  });

  it("si la ventana abre, registra la apertura como antes", async () => {
    vi.stubGlobal("open", vi.fn().mockReturnValue({ opener: null }));
    const onSuccess = vi.fn();
    confirmOpen(onSuccess);
    await waitFor(() => expect(onSuccess).toHaveBeenCalledTimes(1));
    expect(mocks.record).toHaveBeenCalledWith("m1", "+56 9 **** 4321");
  });
});
