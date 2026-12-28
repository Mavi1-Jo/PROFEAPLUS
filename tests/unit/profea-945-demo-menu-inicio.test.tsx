// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import React from "react";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";

// PROFEA-945: "Inicio" (/app) también es privado; sin sesión debe avisar en vez de redirigir a /login.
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
vi.mock("@/components/brand-logo", () => ({ BrandLogo: ({ href }: { href: string }) => <a href={href}>logo</a> }));
vi.mock("@/components/auth/logout-button", () => ({ LogoutButton: () => <button>Salir</button> }));
vi.mock("@/app/actions/navigation-preferences", () => ({
  updateNavigationGroupPreference: vi.fn().mockResolvedValue({ success: true }),
}));

import { AppSidebar } from "@/components/app-sidebar";
import { MobileNavDrawer } from "@/components/mobile-nav-drawer";

const menus = [
  ["escritorio", (auth: boolean) => <AppSidebar isAdmin={false} isAuthenticated={auth} initialExpandedGroups={null} />],
  ["móvil", (auth: boolean) => <MobileNavDrawer isAdmin={false} isAuthenticated={auth} initialExpandedGroups={null} />],
] as const;

function inicio(vista: string) {
  if (vista === "móvil") fireEvent.click(screen.getByRole("button", { name: /abrir/i }));
  return screen.getByRole("link", { name: "Inicio" });
}

describe.each(menus)("PROFEA-945 Inicio en el menú %s", (vista, menu) => {
  afterEach(() => cleanup());

  it("sin sesión abre el aviso y no sigue el enlace", () => {
    render(menu(false));
    expect(fireEvent.click(inicio(vista))).toBe(false);
    expect(screen.getByText(/Inicia sesión para Inicio/)).toBeTruthy();
  });

  it("el logo lleva a la demo sin sesión y al inicio con sesión", () => {
    for (const [auth, destino] of [[false, "/app/demo-piloto"], [true, "/app"]] as const) {
      render(menu(auth));
      if (vista === "móvil") fireEvent.click(screen.getByRole("button", { name: /abrir/i }));
      expect(screen.getByRole("link", { name: "logo" }).getAttribute("href")).toBe(destino);
      cleanup();
    }
  });

  it("con sesión navega normal y no hay aviso", () => {
    render(menu(true));
    expect(fireEvent.click(inicio(vista))).toBe(true);
    expect(screen.queryByText(/Inicia sesión para/)).toBeNull();
  });
});
