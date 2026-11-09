// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import React from "react";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { AppSidebar } from "@/components/app-sidebar";
import { MobileNavDrawer } from "@/components/mobile-nav-drawer";

let currentPathname = "/app";

vi.mock("next/navigation", () => ({
  usePathname: () => currentPathname,
}));

vi.mock("next/link", () => ({
  default: ({
    children,
    href,
    className,
    onClick,
    ...props
  }: {
    children: React.ReactNode;
    href: string;
    className?: string;
    onClick?: () => void;
  }) => (
    <a href={href} className={className} onClick={onClick} {...props}>
      {children}
    </a>
  ),
}));

vi.mock("@/components/brand-logo", () => ({
  BrandLogo: () => <div data-testid="brand-logo">Profe A+</div>,
}));

vi.mock("@/components/auth/logout-button", () => ({
  LogoutButton: () => <button data-testid="logout-button">Salir</button>,
}));

vi.mock("@/app/actions/navigation-preferences", () => ({
  updateNavigationGroupPreference: vi.fn().mockResolvedValue({ success: true }),
}));

describe("Navigation Components Regression Suite", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    currentPathname = "/app";
  });

  afterEach(() => {
    cleanup();
  });

  describe("Desktop AppSidebar", () => {
    it("preserves exactly one active leaf on initial load on /app", () => {
      currentPathname = "/app";
      render(
        <AppSidebar
          isAdmin={false}
          isAuthenticated={false}
          initialExpandedGroups={null}
        />
      );

      const inicioLink = screen.getByRole("link", { name: /inicio/i });
      expect(inicioLink.className).toContain("bg-primary/10");

      const corregirLink = screen.getByRole("link", { name: /corregir con ia/i });
      expect(corregirLink.className).not.toContain("bg-primary/10");

      const notasLink = screen.getByRole("link", { name: /notas y resultados/i });
      expect(notasLink.className).not.toContain("bg-primary/10");
    });

    it("route group opens correctly and exactly one leaf is active on /app/evaluar", () => {
      currentPathname = "/app/evaluar";
      render(
        <AppSidebar
          isAdmin={false}
          isAuthenticated={false}
          initialExpandedGroups={null}
        />
      );

      // Check group button aria-expanded is true
      const evalGroupBtn = screen.getByRole("button", { name: /evaluaciones/i });
      expect(evalGroupBtn.getAttribute("aria-expanded")).toBe("true");

      // Corregir con IA is the single active leaf
      const corregirLink = screen.getByRole("link", { name: /corregir con ia/i });
      expect(corregirLink.className).toContain("bg-primary/10");

      // Notas y resultados must NOT be active
      const notasLink = screen.getByRole("link", { name: /notas y resultados/i });
      expect(notasLink.className).not.toContain("bg-primary/10");

      // Crear evaluaciones must NOT be active
      const crearLink = screen.getByRole("link", { name: /crear evaluaciones/i });
      expect(crearLink.className).not.toContain("bg-primary/10");

      // Inicio must NOT be active
      const inicioLink = screen.getByRole("link", { name: /inicio/i });
      expect(inicioLink.className).not.toContain("bg-primary/10");
    });

    it("manual toggle remains usable on active group", () => {
      currentPathname = "/app/evaluar";
      render(
        <AppSidebar
          isAdmin={false}
          isAuthenticated={false}
          initialExpandedGroups={null}
        />
      );

      const evalGroupBtn = screen.getByRole("button", { name: /evaluaciones/i });
      expect(evalGroupBtn.getAttribute("aria-expanded")).toBe("true");

      // User manually collapses active group
      fireEvent.click(evalGroupBtn);
      expect(evalGroupBtn.getAttribute("aria-expanded")).toBe("false");

      // User manually expands it back
      fireEvent.click(evalGroupBtn);
      expect(evalGroupBtn.getAttribute("aria-expanded")).toBe("true");
    });

    it("auto-opens group with false default (materiales) when navigating to /app/recursos", () => {
      currentPathname = "/app/recursos";
      render(
        <AppSidebar
          isAdmin={false}
          isAuthenticated={false}
          initialExpandedGroups={null}
        />
      );

      const materialesBtn = screen.getByRole("button", { name: /materiales/i });
      expect(materialesBtn.getAttribute("aria-expanded")).toBe("true");

      const recursosLink = screen.getByRole("link", { name: /recursos pedagógicos/i });
      expect(recursosLink.className).toContain("bg-primary/10");
    });

    it("route transition updates visible group and preserves single active leaf", () => {
      currentPathname = "/app/cursos";
      const { rerender } = render(
        <AppSidebar
          isAdmin={false}
          isAuthenticated={false}
          initialExpandedGroups={null}
        />
      );

      const cursosLink = screen.getByRole("link", { name: /mis cursos/i });
      expect(cursosLink.className).toContain("bg-primary/10");

      // Transition route to /app/evaluar
      currentPathname = "/app/evaluar";
      rerender(
        <AppSidebar
          isAdmin={false}
          isAuthenticated={false}
          initialExpandedGroups={null}
        />
      );

      const evalGroupBtn = screen.getByRole("button", { name: /evaluaciones/i });
      expect(evalGroupBtn.getAttribute("aria-expanded")).toBe("true");

      const corregirLink = screen.getByRole("link", { name: /corregir con ia/i });
      expect(corregirLink.className).toContain("bg-primary/10");

      const cursosLinkAfter = screen.getByRole("link", { name: /mis cursos/i });
      expect(cursosLinkAfter.className).not.toContain("bg-primary/10");
    });
  });

  describe("Mobile MobileNavDrawer", () => {
    it("preserves exactly one active leaf and exposes group inside drawer", () => {
      currentPathname = "/app/evaluar";
      render(
        <MobileNavDrawer
          isAdmin={false}
          isAuthenticated={false}
          initialExpandedGroups={null}
        />
      );

      // Open drawer
      const openBtn = screen.getByRole("button", { name: /abrir menú/i });
      fireEvent.click(openBtn);

      // Group Evaluaciones is open
      const evalGroupBtn = screen.getByRole("button", { name: /evaluaciones/i });
      expect(evalGroupBtn.getAttribute("aria-expanded")).toBe("true");

      // Corregir con IA is single active leaf
      const corregirLink = screen.getByRole("link", { name: /corregir con ia/i });
      expect(corregirLink.className).toContain("bg-primary/10");

      const notasLink = screen.getByRole("link", { name: /notas y resultados/i });
      expect(notasLink.className).not.toContain("bg-primary/10");
    });

    it("mobile manual toggle remains usable", () => {
      currentPathname = "/app/evaluar";
      render(
        <MobileNavDrawer
          isAdmin={false}
          isAuthenticated={false}
          initialExpandedGroups={null}
        />
      );

      // Open drawer
      const openBtn = screen.getByRole("button", { name: /abrir menú/i });
      fireEvent.click(openBtn);

      const evalGroupBtn = screen.getByRole("button", { name: /evaluaciones/i });
      expect(evalGroupBtn.getAttribute("aria-expanded")).toBe("true");

      // Collapse
      fireEvent.click(evalGroupBtn);
      expect(evalGroupBtn.getAttribute("aria-expanded")).toBe("false");

      // Re-expand
      fireEvent.click(evalGroupBtn);
      expect(evalGroupBtn.getAttribute("aria-expanded")).toBe("true");
    });
  });
});
