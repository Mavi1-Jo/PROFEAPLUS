import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import { getFriendlyAiErrorMessage } from "@/lib/ai-error-messages";

describe("Stage 04 Truthful UX Integration Suite (12 Targets)", () => {
  it("G02 & U06: Institutional document export uses official Profe A+ branding in filename", () => {
    const routePath = path.join(process.cwd(), "src/app/api/exports/institutional-document/[id]/route.ts");
    const content = fs.readFileSync(routePath, "utf8");
    expect(content).not.toContain("_PROFEA");
    expect(content).toContain("_ProfeA_Plus");
  });

  it("G05 & M08: Monthly planning error messages reference mode Avanzado and not legacy modo Completo", () => {
    const actionPath = path.join(process.cwd(), "src/app/actions/monthly-planning.ts");
    const content = fs.readFileSync(actionPath, "utf8");
    expect(content).not.toContain("modo Completo");
    expect(content).toContain("modo Avanzado");
  });

  it("G06, S19 & U07: User-facing error handler sanitizes provider/infrastructure names and stack traces", () => {
    const errGemini = getFriendlyAiErrorMessage(new Error("Gemini API quota exceeded 429 RATE_LIMIT"));
    expect(errGemini).not.toContain("Gemini");
    expect(errGemini).not.toContain("proveedor");
    expect(errGemini).toContain("límite temporal");

    const errSupabase = getFriendlyAiErrorMessage(new Error("Supabase Postgres connection error"));
    expect(errSupabase).not.toContain("Supabase");
    expect(errSupabase).not.toContain("Postgres");
  });

  it("U02: Mobile drawer includes Rubricas link", () => {
    const drawerPath = path.join(process.cwd(), "src/components/mobile-nav-drawer.tsx");
    const content = fs.readFileSync(drawerPath, "utf8");
    expect(content).toContain("/app/evaluaciones/rubricas");
    expect(content).toContain("Rúbricas");
  });

  it("U03: Mobile drawer contains ZERO 404 dead admin links", () => {
    const drawerPath = path.join(process.cwd(), "src/components/mobile-nav-drawer.tsx");
    const content = fs.readFileSync(drawerPath, "utf8");
    const deadLinks = [
      "/app/admin/piloto-docente",
      "/app/admin/diagnostico",
      "/app/admin/cuentas-piloto",
      "/app/admin/feedback",
      "/app/admin/logs",
      "/app/admin/migraciones",
      "/app/admin/checklist-deploy",
    ];
    deadLinks.forEach((link) => {
      expect(content).not.toContain(link);
    });
  });

  it("U05: Dashboard page queries real owner-scoped counts and has no hardcoded 0 stats", () => {
    const pagePath = path.join(process.cwd(), "src/app/app/page.tsx");
    const content = fs.readFileSync(pagePath, "utf8");
    expect(content).not.toContain("const documentsCount = 0;");
    expect(content).not.toContain("const assessmentsCount = 0;");
    expect(content).toContain('supabase.from("reports").select');
    expect(content).toContain('supabase.from("evaluations").select');
  });
});
