// @vitest-environment jsdom
/**
 * PROFE A+ — Courses SSR Boundary Regression Test
 * Guards against importing client-bound buttonVariants in Server Components.
 */

import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { buttonVariants } from "@/components/ui/button-variants";
import CursosPage from "@/app/app/cursos/page";

// Mock Supabase Server Client
vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn().mockResolvedValue({
    auth: {
      getUser: vi.fn().mockResolvedValue({
        data: {
          user: { id: "test-teacher-id", email: "teacher@example.com" },
        },
      }),
    },
  }),
}));

// Mock Actions
vi.mock("@/app/actions/courses", () => ({
  getCourses: vi.fn().mockResolvedValue([
    {
      id: "course-1",
      name: "1° Medio A - Matemáticas",
      level: "Media",
      school_name: "Liceo Experimental",
    },
  ]),
}));

// Mock Modals and Buttons
vi.mock("@/components/courses/new-course-modal", () => ({
  NewCourseModal: () => <button data-testid="new-course-modal-btn">Nuevo Curso</button>,
}));

vi.mock("@/components/courses/edit-course-modal", () => ({
  EditCourseModal: () => <button data-testid="edit-course-btn">Editar</button>,
}));

vi.mock("@/components/courses/delete-course-button", () => ({
  DeleteCourseButton: () => <button data-testid="delete-course-btn">Eliminar</button>,
}));

vi.mock("@/components/auth/auth-modal-trigger", () => ({
  AuthModalTrigger: ({ children }: { children: React.ReactNode }) => <span>{children}</span>,
}));

describe("Courses SSR Boundary & ButtonVariants Server Safety", () => {
  it("buttonVariants evaluates cleanly in server context without client reference errors", () => {
    const classes = buttonVariants({ variant: "outline", size: "sm" });
    expect(typeof classes).toBe("string");
    expect(classes).toContain("border-border");
    expect(classes).toContain("bg-background");
    expect(classes).toContain("h-7");
  });

  it("renders CursosPage async server component with classroom sync shortcut and outline button variant", async () => {
    // Invoke the Server Component as an async function
    const pageJsx = await CursosPage();
    render(pageJsx);

    // Verify title and heading render
    expect(screen.getByRole("heading", { name: /Mis cursos/i })).toBeDefined();

    // Verify classroom import button has buttonVariants classes
    const classroomLink = screen.getByTestId("btn-classroom-sync-shortcut");
    expect(classroomLink).toBeDefined();
    expect(classroomLink.className).toContain("border-border");
    expect(classroomLink.className).toContain("bg-background");

    // Verify course card rendered
    expect(screen.getByText("1° Medio A - Matemáticas")).toBeDefined();
  });
});
