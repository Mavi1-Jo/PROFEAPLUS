// @vitest-environment jsdom
/**
 * PROFEA-291 — lo que queda en el historial es lo último que el docente guardó o abrió
 * en WhatsApp, sin copias duplicadas del mismo mensaje.
 */
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const actions = vi.hoisted(() => ({
  generateMessage: vi.fn(),
  saveMessage: vi.fn(),
  updateMessageDraftStatus: vi.fn(),
}));

vi.mock("@/app/actions/messages", () => actions);
vi.mock("@/hooks/use-auth", () => ({ useAuth: () => ({ isAuthenticated: true, isLoading: false }) }));
vi.mock("@/components/auth/auth-required-dialog", () => ({ AuthRequiredDialog: () => null }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));
vi.mock("@/components/messages/whatsapp-deeplink-button", () => ({
  WhatsAppDeepLinkButton: ({ onSuccess }: { onSuccess?: () => void }) => (
    <button type="button" onClick={() => onSuccess?.()}>
      abrir-whatsapp
    </button>
  ),
}));

import { MessageWizard } from "@/components/messages/message-wizard";

beforeEach(() => {
  actions.generateMessage.mockResolvedValue({ subject: "Asunto", body: "Cuerpo", call_to_action: "Confirmar" });
  actions.saveMessage.mockResolvedValue({ success: true, messageId: "m1" });
  actions.updateMessageDraftStatus.mockResolvedValue({ success: true });
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

async function generated() {
  render(<MessageWizard courses={[]} />);
  fireEvent.click(screen.getByRole("button", { name: "Siguiente" }));
  fireEvent.click(screen.getByRole("button", { name: /Generar Mensaje/ }));
  await screen.findByText("Mensaje Generado");
  return screen.getByRole("textbox") as HTMLTextAreaElement;
}

async function save() {
  const button = screen.getByRole("button", { name: /Guardar/ }) as HTMLButtonElement;
  await waitFor(() => expect(button.disabled).toBe(false));
  fireEvent.click(button);
}

describe("PROFEA-291: consistencia al editar un mensaje guardado", () => {
  it("guardar otra vez actualiza el mismo mensaje, sin duplicarlo", async () => {
    const textbox = await generated();
    await save();
    await waitFor(() => expect(actions.saveMessage).toHaveBeenCalledTimes(1));

    fireEvent.change(textbox, { target: { value: "Texto corregido" } });
    await save();

    await waitFor(() =>
      expect(actions.updateMessageDraftStatus).toHaveBeenCalledWith("m1", "draft", "Texto corregido"),
    );
    expect(actions.saveMessage).toHaveBeenCalledTimes(1);
  });

  it("al abrir WhatsApp queda registrado el texto que se abrió", async () => {
    const textbox = await generated();
    await save();
    await waitFor(() => expect(actions.saveMessage).toHaveBeenCalledTimes(1));

    fireEvent.change(textbox, { target: { value: "Texto final" } });
    fireEvent.click(screen.getByRole("button", { name: "abrir-whatsapp" }));

    await waitFor(() =>
      expect(actions.updateMessageDraftStatus).toHaveBeenCalledWith("m1", "approved", "Texto final"),
    );
  });

  it("sin guardar, abrir WhatsApp no crea ni modifica registros", async () => {
    await generated();
    fireEvent.click(screen.getByRole("button", { name: "abrir-whatsapp" }));

    expect(actions.saveMessage).not.toHaveBeenCalled();
    expect(actions.updateMessageDraftStatus).not.toHaveBeenCalled();
  });
});
