// @vitest-environment jsdom
/**
 * PROFEA-297 — antes de abrir WhatsApp el docente ve la vista previa, y cancelarla
 * no abre ni registra nada.
 */
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { WhatsAppDeepLinkButton } from "@/components/messages/whatsapp-deeplink-button";

const actions = vi.hoisted(() => ({ recordWhatsAppDeepLinkOpened: vi.fn() }));

vi.mock("@/app/actions/students", () => ({ updateStudentGuardianContact: vi.fn() }));
vi.mock("@/app/actions/messages", () => actions);
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("PROFEA-297: vista previa y cancelación", () => {
  it("muestra el texto antes de abrir y, al cancelar, no hace nada", () => {
    const open = vi.fn();
    const onSuccess = vi.fn();
    vi.stubGlobal("open", open);
    render(
      <WhatsAppDeepLinkButton
        messageText="Estimada familia, texto de prueba."
        studentId="s1"
        studentName="Alumno Ficticio"
        initialPhone="56987654321"
        initialConsentStatus="GRANTED"
        messageId="m1"
        onSuccess={onSuccess}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /Abrir en WhatsApp/i }));
    expect(screen.getByText("Estimada familia, texto de prueba.")).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: /Cancelar/i }));
    expect(screen.queryByRole("button", { name: /Continuar a WhatsApp/i })).toBeNull();
    expect(open).not.toHaveBeenCalled();
    expect(actions.recordWhatsAppDeepLinkOpened).not.toHaveBeenCalled();
    expect(onSuccess).not.toHaveBeenCalled();
  });
});
