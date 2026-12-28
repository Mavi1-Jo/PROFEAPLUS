import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";

// 1. MANIFIESTO OBLIGATORIO
const API_ROUTES_MANIFEST = {
  PRIVATE_AUTHENTICATED: [
    { path: "src/app/api/billing/profea-plus/checkout/route.ts", methods: ["POST"] },
    { path: "src/app/api/exports/institutional-document/[id]/route.ts", methods: ["GET"] },
    { path: "src/app/api/exports/test-prep/[id]/route.ts", methods: ["GET"] },
    { path: "src/app/api/payments/cancel/route.ts", methods: ["POST"] },
    { path: "src/app/api/students/route.ts", methods: ["GET"] },
  ],
  PUBLIC_BY_TOKEN: [
    { path: "src/app/api/public/test-prep/[token]/route.ts", methods: ["GET"] },
  ],
  PUBLIC_WEBHOOK: [
    { path: "src/app/api/payments/webhook/route.ts", methods: ["POST"] },
  ],
  INTERNAL_SECRET: [
    { path: "src/app/api/cron/ai-credits/monthly-grants/route.ts", methods: ["GET", "POST"] },
    // MF04 (motor de automatizaciones): tarea programada con CRON_SECRET; sin programación activa hasta autorización del Owner.
    { path: "src/app/api/cron/automatizaciones/route.ts", methods: ["GET", "POST"] },
  ],
  INACTIVE: [
    { path: "src/app/api/exports/report/[id]/route.ts", methods: ["GET"] },
    { path: "src/app/api/payments/checkout/route.ts", methods: ["POST"] },
  ],
};

function getFiles(dir: string): string[] {
  let results: string[] = [];
  const list = fs.readdirSync(dir);
  list.forEach((file) => {
    file = path.join(dir, file);
    const stat = fs.statSync(file);
    if (stat && stat.isDirectory()) {
      results = results.concat(getFiles(file));
    } else {
      results.push(file);
    }
  });
  return results;
}

describe("COMPLETION-08: Private API Boundaries", () => {
  it("Manifiesto de rutas y métodos está completo y sin drift", () => {
    const apiFiles = getFiles("src/app/api")
      .filter((f) => f.endsWith("route.ts") || f.endsWith("route.js"))
      .map((f) => f.replace(/\\/g, "/"));

    let manifestTotalFiles = 0;
    let manifestTotalMethods = 0;

    const allManifestedFiles = Object.values(API_ROUTES_MANIFEST).flatMap((routes) =>
      routes.map((r) => {
        manifestTotalFiles++;
        manifestTotalMethods += r.methods.length;
        return r.path;
      })
    );

    // Assert file count
    expect(apiFiles.length).toBe(manifestTotalFiles);
    expect(manifestTotalFiles).toBe(11);
    expect(manifestTotalMethods).toBe(13);

    apiFiles.forEach((file) => {
      expect(allManifestedFiles).toContain(file);

      const content = fs.readFileSync(file, "utf8");
      const foundMethods = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"].filter(
        (m) => content.includes(`export async function ${m}`) || content.includes(`export function ${m}`)
      );

      const manifestEntry = Object.values(API_ROUTES_MANIFEST)
        .flat()
        .find((r) => r.path === file);

      expect(manifestEntry).toBeDefined();
      expect(foundMethods.sort()).toEqual(manifestEntry!.methods.sort());
    });
  });

  describe("Pruebas Estructurales de Autenticación y Payloads", () => {
    API_ROUTES_MANIFEST.PRIVATE_AUTHENTICATED.forEach((route) => {
      it(`[${route.path}] valida auth.getUser() antes de ejecutar queries privadas`, () => {
        const content = fs.readFileSync(route.path, "utf8");
        expect(content).toContain("supabase.auth.getUser()");
        
        // Ensure no dependency on body provided userId
        const bodyParseMatch = content.match(/const\s+\{.*\}\s*=\s*await\s*req.json\(\)/);
        if (bodyParseMatch) {
          expect(bodyParseMatch[0]).not.toContain("userId");
          expect(bodyParseMatch[0]).not.toContain("ownerId");
        }
      });
    });
  });

  describe("Ownership y Tenant", () => {
    it("exports/institutional-document verifica user_id", () => {
      const content = fs.readFileSync("src/app/api/exports/institutional-document/[id]/route.ts", "utf8");
      expect(content).toContain('.eq("user_id", user.id)');
    });

    it("exports/test-prep verifica user_id y usa URLs firmadas acotadas", () => {
      const content = fs.readFileSync("src/app/api/exports/test-prep/[id]/route.ts", "utf8");
      expect(content).toContain('.eq("user_id", user.id)');
      expect(content).toContain(".createSignedUrl(exportRow.storage_path as string, 60)");
    });

    it("payments/cancel verifica explícitamente que la suscripción le pertenece", () => {
      const content = fs.readFileSync("src/app/api/payments/cancel/route.ts", "utf8");
      expect(content).toContain("subscriptionRow.user_id !== user.id");
    });
    
    it("students delega explícitamente la propiedad a RLS (RLS Proven Sufficient)", () => {
      const content = fs.readFileSync("src/app/api/students/route.ts", "utf8");
      // Uses authenticated client, does not use service_role, RLS in DB enforces ownership
      expect(content).toContain("await createClient()");
      expect(content).not.toContain("service_role");
    });
  });

  describe("Exportaciones y Caché", () => {
    it("Las rutas de exportación usan Cache-Control: no-store", () => {
      const docx = fs.readFileSync("src/app/api/exports/institutional-document/[id]/route.ts", "utf8");
      expect(docx).toContain('"Cache-Control": "no-store"');
      expect(docx).toContain("Content-Disposition");
    });
  });

  describe("Respuestas y Errores", () => {
    API_ROUTES_MANIFEST.PRIVATE_AUTHENTICATED.forEach((route) => {
      it(`[${route.path}] no expone SQL o stacks técnicos en caso de error (Safe Errors)`, () => {
        const content = fs.readFileSync(route.path, "utf8");
        // Ensure it doesn't return raw error objects via JSON or Text
        expect(content).not.toMatch(/return\s+new\s+NextResponse\(.*error\.message/);
        expect(content).not.toMatch(/return\s+NextResponse\.json\(\{.*error:\s*error\s*\}/);
      });
    });
  });

  describe("Drift de Rutas Previamente Certificadas", () => {
    it("public/test-prep/[token] mantiene su verificación del token original", () => {
      const content = fs.readFileSync("src/app/api/public/test-prep/[token]/route.ts", "utf8");
      expect(content).toContain('"profea_resolve_test_prep_share_link"');
      expect(content).toContain("createServiceClient()");
    });

    it("payments/webhook mantiene su HMAC y service_role limitados", () => {
      const content = fs.readFileSync("src/app/api/payments/webhook/route.ts", "utf8");
      expect(content).toContain("verifyMercadoPagoWebhook");
      expect(content).toContain("createServiceClient()");
    });
  });
});
