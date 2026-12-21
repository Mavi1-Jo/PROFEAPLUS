// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import React from "react";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";

// PROFEA-945: sin sesión, los módulos del menú muestran el aviso (con cancelar) y no navegan a /login.
const openModal = vi.fn();
vi.mock("@/components/auth/auth-modal-provider", () => ({
  useAuthModal: () => ({ openModal, closeModal: vi.fn(), setMode: vi.fn(), isOpen: false, mode: "login" }),
}));
vi.mock("next/navigation", () => ({ usePathname: () => "/app/demo-piloto" }));
vi.mock("next/link", () => ({
  default: ({ children, href, onClick, className }: { children: React.ReactNode; href: string; onClick?: (e: React.MouseEvent) => void; className?: string }) => (
    <a href={href} onClick={onClick} className={className}>{children}</a>
  ),
}));
vi.mock("@/components/brand-logo", () => ({ BrandLogo: () => <span /> }));
vi.mock("@/components/auth/logout-button", () => ({ LogoutButton: () => <button>Salir</button> }));
vi.mock("@/app/actions/navigation-preferences", () => ({
  updateNavigationGroupPreference: vi.fn().mockResolvedValue({ success: true }),
}));

import { AppSidebar } from "@/components/app-sidebar";

function openFirstGroupAndGetLink() {
  const links = screen.getAllByRole("link");
  const moduleLink = links.find((l) => l.getAttribute("href") === "/app/cursos");
  if (!moduleLink) throw new Error("module link not found");
  return moduleLink;
}

describe("PROFEA-945 menú de la demo sin sesión", () => {
  afterEach(() => cleanup());

  it("clic en un módulo sin sesión abre el aviso y no se sigue el enlace; cancelar conserva la demo", () => {
    render(<AppSidebar isAdmin={false} isAuthenticated={false} initialExpandedGroups={null} />);
    const link = openFirstGroupAndGetLink();
    const notPrevented = fireEvent.click(link);
    expect(notPrevented).toBe(false); // preventDefault => sin navegación a /login
    expect(screen.getByText(/Inicia sesión para Mis cursos/)).toBeTruthy();
    expect(screen.getByRole("link", { name: /ver demo/i }).getAttribute("href")).toBe("/app/demo-piloto");
    fireEvent.click(screen.getByRole("button", { name: /close|cerrar/i }));
    expect(screen.queryByText(/Inicia sesión para Mis cursos/)).toBeNull();
  });

  it("con sesión el enlace navega normal y no hay aviso", () => {
    render(<AppSidebar isAdmin={false} isAuthenticated initialExpandedGroups={null} />);
    const link = openFirstGroupAndGetLink();
    expect(fireEvent.click(link)).toBe(true);
    expect(screen.queryByText(/Inicia sesión para/)).toBeNull();
  });
});
