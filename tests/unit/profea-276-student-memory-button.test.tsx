// @vitest-environment jsdom
/** PROFEA-276 — el docente ve por qué no se generó la memoria, sin un falso aviso de éxito. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }));

vi.mock("sonner", () => ({ toast }));
vi.mock("@/hooks/use-auth", () => ({ useAuth: () => ({ isAuthenticated: true, isLoading: false }) }));
vi.mock("@/components/auth/auth-required-dialog", () => ({ AuthRequiredDialog: () => null }));
vi.mock("@/app/actions/memory", () => ({
  generateStudentMemory: async () => ({ error: "Aún no hay evidencia suficiente." }),
  approveMemory: async () => ({}),
}));

import { GenerateMemoryButton } from "@/components/memory/generate-memory-button";

afterEach(cleanup);

describe("PROFEA-276 — botón de memoria sin antecedentes", () => {
  it("muestra el motivo y no anuncia un borrador", async () => {
    render(<GenerateMemoryButton studentId="s1" courseId="c1" hasExistingMemory={false} />);

    fireEvent.click(screen.getByRole("button", { name: /Generar con IA/ }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Aún no hay evidencia suficiente."));
    expect(toast.success).not.toHaveBeenCalled();
  });
});
