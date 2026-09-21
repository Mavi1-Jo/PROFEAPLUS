// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import React from "react";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { WhatsAppDeepLinkButton } from "@/components/messages/whatsapp-deeplink-button";

const mocks = vi.hoisted(() => ({
  updateStudentGuardianContact: vi.fn(),
  recordWhatsAppDeepLinkOpened: vi.fn(),
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    warning: vi.fn(),
  },
}));

vi.mock("@/app/actions/students", () => ({
  updateStudentGuardianContact: mocks.updateStudentGuardianContact,
}));

vi.mock("@/app/actions/messages", () => ({
  recordWhatsAppDeepLinkOpened: mocks.recordWhatsAppDeepLinkOpened,
}));

vi.mock("sonner", () => ({
  toast: mocks.toast,
}));

describe("WhatsAppDeepLinkButton Component", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.assign(navigator, {
      clipboard: {
        writeText: vi.fn().mockResolvedValue(undefined),
      },
    });
    vi.stubGlobal("open", vi.fn().mockReturnValue({}));
  });

  afterEach(() => {
    cleanup();
  });

  it("renders the 'Abrir en WhatsApp' button", () => {
    render(
      <WhatsAppDeepLinkButton
        messageText="Hola apoderado"
        initialPhone="56912345678"
      />
    );

    const btn = screen.getByRole("button", { name: /Abrir en WhatsApp/i });
    expect(btn).toBeDefined();
  });

  it("opens confirmation dialog when phone is present and validates wa.me URI on confirm", async () => {
    const windowOpenSpy = vi.spyOn(window, "open");

    render(
      <WhatsAppDeepLinkButton
        messageText="Estimada Sra. María: Le informamos sobre la actividad escolar."
        studentId="student-123"
        studentName="Lucas Pérez"
        initialPhone="+56 9 1234 5678"
        initialGuardianName="María Pérez"
        messageId="msg-456"
      />
    );

    // Initial click on Abrir en WhatsApp
    const mainBtn = screen.getByRole("button", { name: /Abrir en WhatsApp/i });
    fireEvent.click(mainBtn);

    // Modal should be visible
    expect(screen.getByText(/Confirmar Envío por WhatsApp/i)).toBeDefined();
    expect(screen.getByText(/Lucas Pérez/i)).toBeDefined();
    expect(screen.getByText(/\+56 9 1234 5678/i)).toBeDefined();

    // Verify window.open was NOT called automatically (No auto-send)
    expect(windowOpenSpy).not.toHaveBeenCalled();

    // Click confirm button
    const confirmBtn = screen.getByRole("button", { name: /Continuar a WhatsApp/i });
    fireEvent.click(confirmBtn);

    // Now window.open should have been called with valid wa.me URL
    expect(windowOpenSpy).toHaveBeenCalledTimes(1);
    const calledUrl = windowOpenSpy.mock.calls[0][0] as string;
    expect(calledUrl).toContain("https://wa.me/56912345678?text=");
    expect(calledUrl).toContain(encodeURIComponent("Estimada Sra. María: Le informamos sobre la actividad escolar."));

    // Verify audit action was dispatched
    await waitFor(() => {
      expect(mocks.recordWhatsAppDeepLinkOpened).toHaveBeenCalledWith("msg-456", "+56 9 **** 5678");
    });
  });

  it("opens phone capture dialog when phone is missing, with copy fallback", async () => {
    render(
      <WhatsAppDeepLinkButton
        messageText="Aviso de reunión"
        studentId="student-789"
        studentName="Sofía Castro"
        initialPhone={null}
      />
    );

    const mainBtn = screen.getByRole("button", { name: /Abrir en WhatsApp/i });
    fireEvent.click(mainBtn);

    // Missing phone dialog should be visible
    expect(screen.getByText(/Teléfono de Contacto del Apoderado/i)).toBeDefined();
    expect(screen.getByText(/Sofía Castro/i)).toBeDefined();

    // Verify copy fallback button is available
    const copyFallbackBtn = screen.getByRole("button", { name: /Copiar texto en vez/i });
    expect(copyFallbackBtn).toBeDefined();

    fireEvent.click(copyFallbackBtn);
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith("Aviso de reunión");
  });

  it("saves contact to student profile and proceeds to WhatsApp preview when phone is entered", async () => {
    mocks.updateStudentGuardianContact.mockResolvedValue({ success: true });

    render(
      <WhatsAppDeepLinkButton
        messageText="Aviso importante"
        studentId="student-999"
        studentName="Carlos Díaz"
        initialPhone={null}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: /Abrir en WhatsApp/i }));

    const phoneInput = screen.getByLabelText(/WhatsApp del Apoderado/i);
    fireEvent.change(phoneInput, { target: { value: "987654321" } });

    const continueBtn = screen.getByRole("button", { name: /Continuar/i });
    fireEvent.click(continueBtn);

    await waitFor(() => {
      expect(mocks.updateStudentGuardianContact).toHaveBeenCalledWith("student-999", {
        guardian_name: null,
        guardian_phone: "56987654321",
        guardian_relationship: "apoderado",
        consent_status: "GRANTED",
      });
    });

    // Should now show confirmation modal
    expect(screen.getByText(/Confirmar Envío por WhatsApp/i)).toBeDefined();
  });

  it("fails closed when guardian_consent_status is REVOKED", () => {
    const windowOpenSpy = vi.spyOn(window, "open");

    render(
      <WhatsAppDeepLinkButton
        messageText="Aviso"
        studentId="student-revoked"
        studentName="Alumno Consent Revoked"
        initialPhone="+56 9 1234 5678"
        initialConsentStatus="REVOKED"
      />
    );

    const mainBtn = screen.getByRole("button", { name: /Abrir en WhatsApp/i });
    fireEvent.click(mainBtn);

    expect(mocks.toast.error).toHaveBeenCalledWith(
      expect.stringContaining("el apoderado ha revocado el consentimiento")
    );
    expect(windowOpenSpy).not.toHaveBeenCalled();
    expect(screen.queryByText(/Confirmar Envío por WhatsApp/i)).toBeNull();
  });

  it("requires explicit consent when guardian_consent_status is PENDING", () => {
    render(
      <WhatsAppDeepLinkButton
        messageText="Aviso"
        studentId="student-pending"
        studentName="Alumno Consent Pending"
        initialPhone="+56 9 1234 5678"
        initialConsentStatus="PENDING"
      />
    );

    const mainBtn = screen.getByRole("button", { name: /Abrir en WhatsApp/i });
    fireEvent.click(mainBtn);

    // Should open the missing/consent dialog rather than directly opening confirmation
    expect(screen.getByText(/Teléfono de Contacto del Apoderado/i)).toBeDefined();
  });

  it("fails closed on invalid phone number format", () => {
    render(
      <WhatsAppDeepLinkButton
        messageText="Aviso"
        initialPhone="12345"
      />
    );

    const mainBtn = screen.getByRole("button", { name: /Abrir en WhatsApp/i });
    fireEvent.click(mainBtn);

    // Opens capture dialog with error
    expect(screen.getByText(/Teléfono de Contacto del Apoderado/i)).toBeDefined();
    expect(screen.getByText(/El número es demasiado corto/i)).toBeDefined();
  });
});
