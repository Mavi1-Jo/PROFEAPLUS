// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import React from "react";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";

// PROFEA-691: visitor notice + AuthRequiredDialog behavior (synthetic, no network).
const openModal = vi.fn();
vi.mock("@/components/auth/auth-modal-provider", () => ({
  useAuthModal: () => ({ openModal, closeModal: vi.fn(), setMode: vi.fn(), isOpen: false, mode: "login" }),
}));

vi.mock("next/link", () => ({
  default: ({ children, href, onClick, className }: { children: React.ReactNode; href: string; onClick?: () => void; className?: string }) => (
    <a href={href} onClick={onClick} className={className}>
      {children}
    </a>
  ),
}));

import { UnauthenticatedSessionNotice } from "@/components/auth/unauthenticated-session-notice";
import { AuthRequiredDialog } from "@/components/auth/auth-required-dialog";

describe("PROFEA-691 session notice and access dialog", () => {
  beforeEach(() => openModal.mockClear());
  afterEach(() => cleanup());

  it("visitors see the notice and can start a voluntary login from it", () => {
    render(<UnauthenticatedSessionNotice isAuthenticated={false} />);
    expect(screen.getAllByText(/sin sesión/i).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("button", { name: /iniciar sesión/i }));
    expect(openModal).toHaveBeenCalledWith("login");
  });

  it("an authenticated session sees no notice and no call to sign up", () => {
    const { container } = render(<UnauthenticatedSessionNotice isAuthenticated />);
    expect(container.firstChild).toBeNull();
    expect(screen.queryByText(/sin sesión/i)).toBeNull();
    expect(screen.queryByRole("button", { name: /iniciar sesión/i })).toBeNull();
  });

  it("the access dialog offers signup, login and the demo, and routes to the auth modal after closing itself", () => {
    const onOpenChange = vi.fn();
    render(<AuthRequiredDialog open onOpenChange={onOpenChange} featureName="guardar este plan" />);
    expect(screen.getByText(/Inicia sesión para guardar este plan/)).toBeTruthy();
    expect(screen.getByRole("link", { name: /ver demo/i }).getAttribute("href")).toBe("/app/demo-piloto");

    fireEvent.click(screen.getByRole("button", { name: /crear cuenta gratis/i }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(openModal).toHaveBeenCalledWith("signup");

    fireEvent.click(screen.getByRole("button", { name: /^iniciar sesión$/i }));
    expect(openModal).toHaveBeenCalledWith("login");
  });

  it("cancelling (closing) the dialog opens no auth modal and keeps the exploration", () => {
    const onOpenChange = vi.fn();
    render(<AuthRequiredDialog open onOpenChange={onOpenChange} />);
    fireEvent.click(screen.getByRole("button", { name: /close|cerrar/i }));
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    expect(onOpenChange.mock.calls[0][0]).toBe(false);
    expect(openModal).not.toHaveBeenCalled();
  });

  it("the demo link closes the dialog and navigates without opening the auth modal", () => {
    const onOpenChange = vi.fn();
    render(<AuthRequiredDialog open onOpenChange={onOpenChange} />);
    fireEvent.click(screen.getByRole("link", { name: /ver demo/i }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(openModal).not.toHaveBeenCalled();
  });
});
