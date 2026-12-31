// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { ThemeMenuItem } from "@/components/theme-menu-item";

const setTheme = vi.fn();
let resolvedTheme = "dark";
vi.mock("next-themes", () => ({ useTheme: () => ({ resolvedTheme, setTheme }) }));

afterEach(() => { cleanup(); setTheme.mockClear(); });

describe("PROFEA-952 — cambiar de tema desde el menú, con texto", () => {
  it("en modo oscuro ofrece «Modo claro» y lo activa", () => {
    resolvedTheme = "dark";
    render(<ThemeMenuItem />);
    expect(screen.getByText("Modo claro").className).toContain("dark:inline");
    fireEvent.click(screen.getByRole("button"));
    expect(setTheme).toHaveBeenCalledWith("light");
  });

  it("en modo claro ofrece «Modo oscuro» y vuelve", () => {
    resolvedTheme = "light";
    render(<ThemeMenuItem />);
    expect(screen.getByText("Modo oscuro").className).toContain("dark:hidden");
    fireEvent.click(screen.getByRole("button"));
    expect(setTheme).toHaveBeenCalledWith("dark");
  });
});
