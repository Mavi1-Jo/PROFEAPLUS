// @vitest-environment jsdom
import React from "react";
import { readFileSync } from "fs";
import { join } from "path";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, cleanup } from "@testing-library/react";

vi.mock("@/app/actions/evaluations", () => ({ updateEvaluationStudentStatus: vi.fn() }));
vi.mock("@/hooks/use-auth", () => ({ useAuth: () => ({ user: { id: "u1" }, isLoading: false }) }));
vi.mock("@/components/auth/auth-required-dialog", () => ({ AuthRequiredDialog: () => null }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));

import { EvaluationRoster } from "@/components/evaluations/evaluation-roster";

afterEach(cleanup);

describe("PROFEA-973: estados de evaluaciones en español", () => {
  it("el desplegable cerrado muestra la etiqueta y no el valor interno", () => {
    const row = {
      id: "r1", student_id: "s1", attendance_status: "expected", submission_status: "pending",
      grading_status: "not_started", makeup_date: null,
      students: { id: "s1", first_name: "Ana", last_name: "Ficticia" },
    };
    const { container } = render(<EvaluationRoster evaluationId="e1" roster={[row]} />);
    const value = container.querySelector('[data-slot="select-value"]')!;
    expect(value.textContent).toBe("Esperado");
  });
});

describe("PROFEA-972: versión mejorada legible en modo oscuro", () => {
  it("el recuadro declara fondo oscuro", () => {
    const source = readFileSync(join(process.cwd(), "src/components/quality-checks/quality-check-list.tsx"), "utf8");
    expect(source).toContain("dark:bg-green-950/30");
  });
});
