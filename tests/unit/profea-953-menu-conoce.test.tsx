// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import React from "react";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";

// PROFEA-953: la pestaña "Demo" sale del menú y "Conoce Profe A+" sube; la demo sigue desde esa página.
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

describe.each(menus)("PROFEA-953 menú %s", (vista, menu) => {
  afterEach(() => cleanup());

  it.each([false, true])("sin pestaña Demo y con Conoce Profe A+ antes de los módulos (sesión: %s)", (auth) => {
    render(menu(auth));
    if (vista === "móvil") fireEvent.click(screen.getByRole("button", { name: /abrir/i }));
    expect(screen.queryByRole("link", { name: "Demo" })).toBeNull();
    const hrefs = screen.getAllByRole("link").map((l) => l.getAttribute("href"));
    expect(hrefs.filter((h) => h === "/conoce-profea")).toHaveLength(1);
    expect(hrefs.indexOf("/conoce-profea")).toBeLessThan(hrefs.indexOf("/app/cursos"));
  });
});
