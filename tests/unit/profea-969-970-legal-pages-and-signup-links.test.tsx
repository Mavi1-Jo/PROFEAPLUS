// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";

vi.mock("@/app/actions/auth", () => ({ signup: vi.fn(), signInWithGoogle: vi.fn(), resendConfirmationEmail: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/signup",
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("@/components/auth/auth-modal-provider", () => ({ useAuthModal: () => ({ openModal: vi.fn() }) }));

import { SignupForm } from "@/components/auth/signup-form";
import TerminosPage from "@/app/terminos/page";
import PoliticaPage from "@/app/politica-de-privacidad/page";
import ResponsabilidadPage from "@/app/responsabilidad-docente/page";
import PrivacidadPage from "@/app/privacidad/page";

afterEach(cleanup);

describe("PROFEA-970: enlaces legales del registro", () => {
  it("abren en pestaña nueva, sin cerrar el modal ni perder lo escrito", () => {
    const onSuccess = vi.fn();
    const { container } = render(<SignupForm isModal onSuccess={onSuccess} />);
    const email = container.querySelector('input[name="email"]') as HTMLInputElement;
    fireEvent.change(email, { target: { value: "docente@ejemplo.cl" } });

    for (const href of ["/terminos", "/politica-de-privacidad", "/responsabilidad-docente"]) {
      const link = screen.getAllByRole("link").find((a) => a.getAttribute("href") === href)!;
      expect(link.getAttribute("target")).toBe("_blank");
      expect(link.getAttribute("rel")).toContain("noopener");
      fireEvent.click(link);
    }
    expect(onSuccess).not.toHaveBeenCalled();
    expect(email.value).toBe("docente@ejemplo.cl");
  });
});

describe("PROFEA-969: el fondo de las páginas legales sigue el tema", () => {
  const pages = [TerminosPage, PoliticaPage, ResponsabilidadPage, PrivacidadPage];
  it.each(pages)("%o declara fondo y tarjeta oscuros", (Page) => {
    const { container } = render(<Page />);
    expect((container.firstChild as HTMLElement).className).toContain("dark:from-slate-950");
    expect(container.querySelector('[class*="bg-white/80"]')!.className).toContain("dark:bg-card/80");
  });
});
