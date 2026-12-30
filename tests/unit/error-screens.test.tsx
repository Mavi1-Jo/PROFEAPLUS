// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import Error from "@/app/error";
import NotFound from "@/app/not-found";

afterEach(cleanup);

describe("PROFEA-100: pantallas de error para docentes", () => {
  it("error: lenguaje docente, sin detalle técnico, y Reintentar llama a retry", () => {
    const retry = vi.fn();
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const boom = Object.assign(new globalThis.Error("relation public.secret_table does not exist"), { digest: "abc123" });
    render(<Error error={boom} retry={retry} />);
    expect(screen.getByText("Algo no salió como esperábamos")).toBeTruthy();
    expect(screen.queryByText(/secret_table/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(retry).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("link", { name: "Ir al inicio" }).getAttribute("href")).toBe("/app");
    spy.mockRestore();
  });

  it("not-found: mensaje claro y vuelta al inicio", () => {
    render(<NotFound />);
    expect(screen.getByText("No encontramos esta página")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Ir al inicio" })).toBeTruthy();
  });
});
