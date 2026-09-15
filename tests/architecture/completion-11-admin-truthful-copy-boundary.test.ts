import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import * as tsmorph from "ts-morph";

const PROJECT_ROOT = path.resolve(__dirname, "../../");
const ADMIN_APP_DIR = path.join(PROJECT_ROOT, "src/app/app/admin");
const SIDEBAR_PATH = path.join(PROJECT_ROOT, "src/components/app-sidebar.tsx");

const OPERATIONAL_ROUTES = [
  "ai-diagnostics",
  "aiorch",
  "configuracion",
  "usage",
];

const RETIRED_ROUTES = [
  "diagnostico",
  "cuentas-piloto",
  "migraciones",
  "feedback",
  "logs",
  "piloto-docente",
  "checklist-deploy",
];

const FORBIDDEN_COPY = [
  "Panel en preparación",
  "próximamente",
  "estaré disponible aquí",
  "en construcción",
];

describe("COMPLETION-11: Admin Truthful Copy Boundary", () => {
  it("las tres rutas operativas permanecen en el manifiesto de archivos", () => {
    OPERATIONAL_ROUTES.forEach((route) => {
      const pagePath = path.join(ADMIN_APP_DIR, route, "page.tsx");
      expect(fs.existsSync(pagePath)).toBe(true);
    });
  });

  it("las siete rutas retiradas ya no existen como archivos", () => {
    RETIRED_ROUTES.forEach((route) => {
      const dirPath = path.join(ADMIN_APP_DIR, route);
      const pagePath = path.join(dirPath, "page.tsx");
      expect(fs.existsSync(pagePath)).toBe(false);
      expect(fs.existsSync(dirPath)).toBe(false);
    });
  });

  it("el manifiesto de páginas admin detecta rutas nuevas sin clasificación", () => {
    const adminDirs = fs.readdirSync(ADMIN_APP_DIR, { withFileTypes: true })
      .filter((dirent) => dirent.isDirectory())
      .map((dirent) => dirent.name);

    adminDirs.forEach((dirName) => {
      const isKnown = OPERATIONAL_ROUTES.includes(dirName);
      expect(isKnown).toBe(true);
    });
  });

  it("ninguna superficie admin activa contiene texto engañoso 'próximamente' o 'en preparación'", () => {
    const project = new tsmorph.Project();
    project.addSourceFilesAtPaths(path.join(ADMIN_APP_DIR, "**/*.tsx"));

    const files = project.getSourceFiles();
    expect(files.length).toBeGreaterThan(0);

    files.forEach((file) => {
      const text = file.getFullText().toLowerCase();
      FORBIDDEN_COPY.forEach((phrase) => {
        expect(text).not.toContain(phrase.toLowerCase());
      });
    });
  });

  it("las métricas operativas (usage, configuracion, ai-diagnostics) no usan fixtures simulados sino Server Actions reales", () => {
    const project = new tsmorph.Project();
    
    const usageFile = project.addSourceFileAtPath(path.join(ADMIN_APP_DIR, "usage/page.tsx"));
    expect(usageFile.getFullText()).toContain("getAdminUsageDashboardData(");

    const configFile = project.addSourceFileAtPath(path.join(ADMIN_APP_DIR, "configuracion/page.tsx"));
    expect(configFile.getFullText()).toContain("getDataRetentionDryRun(");
    expect(configFile.getFullText()).toContain("previewMonthlyUsageAggregation(");

    const aiDiagFile = project.addSourceFileAtPath(path.join(ADMIN_APP_DIR, "ai-diagnostics/page.tsx"));
    expect(aiDiagFile.getFullText()).toContain("runAdminAiDiagnostics(");
  });

  it("la navegación lateral incluye exactamente las rutas operativas permitidas, sin enlaces huérfanos", () => {
    const project = new tsmorph.Project();
    const sidebarFile = project.addSourceFileAtPath(SIDEBAR_PATH);
    
    // Check that there is an adminGroup object
    const varDecl = sidebarFile.getVariableDeclaration("adminGroup");
    expect(varDecl).toBeDefined();

    const initializer = varDecl?.getInitializerIfKind(tsmorph.SyntaxKind.ObjectLiteralExpression);
    expect(initializer).toBeDefined();

    const itemsProp = initializer?.getProperty("items");
    expect(itemsProp).toBeDefined();
    
    const text = itemsProp?.getFullText() || "";
    
    OPERATIONAL_ROUTES.forEach((route) => {
      expect(text).toContain(`/app/admin/${route}`);
    });

    RETIRED_ROUTES.forEach((route) => {
      expect(text).not.toContain(`/app/admin/${route}`);
    });
    
    // Ensure all links in adminGroup correspond to physical files
    const matches = text.match(/href:\s*["'](\/app\/admin\/[^"']+)["']/g) || [];
    expect(matches.length).toBeGreaterThan(0);

    matches.forEach(match => {
      const href = match.match(/["'](.*)["']/)?.[1] || "";
      const routePath = href.replace("/app/admin/", "");
      
      const pagePath = path.join(ADMIN_APP_DIR, routePath, "page.tsx");
      expect(fs.existsSync(pagePath)).toBe(true);
    });
  });

  it("la página de detalle del alumno no contiene terminología clínica ('historial clínico') y describe su función pedagógicamente", () => {
    const studentPagePath = path.join(PROJECT_ROOT, "src/app/app/cursos/[id]/alumno/[studentId]/page.tsx");
    expect(fs.existsSync(studentPagePath)).toBe(true);
    const content = fs.readFileSync(studentPagePath, "utf-8");

    // Must not contain false clinical framing
    expect(content.toLowerCase()).not.toContain("historial clínico");
    expect(content.toLowerCase()).not.toContain("diagnóstico clínico");

    // Must contain truthful pedagogical terminology
    expect(content).toContain("historial pedagógico");
    expect(content).toContain("antecedentes de aprendizaje");
  });
});
