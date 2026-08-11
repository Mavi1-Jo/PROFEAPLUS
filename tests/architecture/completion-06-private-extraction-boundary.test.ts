import { describe, it, expect, vi } from "vitest";

vi.mock("server-only", () => ({}));

import * as fs from "fs";
import * as path from "path";
import * as pdfExtractorModule from "../../src/lib/multimodal/pdf-extractor";
import * as imageNormalizerModule from "../../src/lib/multimodal/image-normalizer";
import * as imageExtractorModule from "../../src/lib/multimodal/image-ocr-extractor";
import * as scannedPdfOcrModule from "../../src/lib/multimodal/scanned-pdf-ocr-extractor";
import * as piiRedactorModule from "../../src/lib/multimodal/pii-redactor";

describe("C06 Private Extraction Architecture Boundary Suite", () => {
  describe("R1A: Private PDF Extraction Boundary", () => {
    it("1. los módulos se encuentran en capa server-side y declaran server-only", () => {
      const validationFile = fs.readFileSync(
        path.join(process.cwd(), "src/lib/multimodal/file-validation.ts"),
        "utf-8",
      );
      const extractorFile = fs.readFileSync(
        path.join(process.cwd(), "src/lib/multimodal/pdf-extractor.ts"),
        "utf-8",
      );

      expect(validationFile).toContain('import "server-only"');
      expect(extractorFile).toContain('import "server-only"');
    });

    it("2. los módulos R1A no importan provider-gateway, profea-usage ni AI graphs", () => {
      const validationFile = fs.readFileSync(
        path.join(process.cwd(), "src/lib/multimodal/file-validation.ts"),
        "utf-8",
      );
      const extractorFile = fs.readFileSync(
        path.join(process.cwd(), "src/lib/multimodal/pdf-extractor.ts"),
        "utf-8",
      );

      const forbiddenPatterns = [
        /provider-gateway/,
        /profea-usage/,
        /lib\/ai\/graph/,
        /@google\/genai/,
        /@langchain/,
        /@supabase/,
        /supabase\/client/,
        /storage/,
      ];

      for (const pattern of forbiddenPatterns) {
        expect(validationFile).not.toMatch(pattern);
        expect(extractorFile).not.toMatch(pattern);
      }
    });

    it("3. los módulos R1A no usan fetch, HTTP, ni llamadas de red", () => {
      const extractorFile = fs.readFileSync(
        path.join(process.cwd(), "src/lib/multimodal/pdf-extractor.ts"),
        "utf-8",
      );

      expect(extractorFile).not.toMatch(/\bfetch\(/);
      expect(extractorFile).not.toMatch(/https?:\/\//);
    });

    it("4. los módulos R1A no escriben archivos temporales en disco", () => {
      const extractorFile = fs.readFileSync(
        path.join(process.cwd(), "src/lib/multimodal/pdf-extractor.ts"),
        "utf-8",
      );

      expect(extractorFile).not.toMatch(/writeFile/);
      expect(extractorFile).not.toMatch(/mkdtemp/);
      expect(extractorFile).not.toMatch(/createWriteStream/);
    });

    it("5. los módulos exportan únicamente los contratos autorizados de PDF", () => {
      const extractorKeys = Object.keys(pdfExtractorModule).sort();
      expect(extractorKeys).toEqual(["extractPrivatePdf"]);
    });
  });

  describe("R1B-A: Private Image OCR Boundary", () => {
    it("6. los módulos OCR no importan grading, graph, gateway, usage, adapters, Supabase ni SDK de proveedor", () => {
      const ocrFiles = [
        "src/lib/multimodal/image-normalizer.ts",
        "src/lib/multimodal/tesseract-worker-wrapper.ts",
        "src/lib/multimodal/image-ocr-extractor.ts"
      ];

      const forbiddenPatterns = [
        /provider-gateway/,
        /profea-usage/,
        /lib\/ai\/graph/,
        /actions\/grading/,
        /@google\/genai/,
        /@langchain/,
        /@supabase/,
        /supabase\/client/,
        /storage/,
        /GoogleGenerativeAI/,
        /OpenAI/,
        /Anthropic/
      ];

      for (const file of ocrFiles) {
        const content = fs.readFileSync(path.join(process.cwd(), file), "utf-8");
        for (const pattern of forbiddenPatterns) {
          expect(content).not.toMatch(pattern);
        }
      }
    });

    it("7. los módulos OCR no importan APIs de red ni contienen URLs remotas", () => {
      const ocrFiles = [
        "src/lib/multimodal/file-validation.ts",
        "src/lib/multimodal/image-normalizer.ts",
        "src/lib/multimodal/tesseract-worker-wrapper.ts",
        "src/lib/multimodal/image-ocr-extractor.ts"
      ];

      for (const file of ocrFiles) {
        const content = fs.readFileSync(path.join(process.cwd(), file), "utf-8");
        expect(content).not.toMatch(/\bfetch\(/);
        expect(content).not.toMatch(/https?:\/\//);
        expect(content).not.toMatch(/from ["']http["']/);
        expect(content).not.toMatch(/from ["']https["']/);
        expect(content).not.toMatch(/from ["']net["']/);
        expect(content).not.toMatch(/from ["']tls["']/);
      }
    });

    it("8. los módulos OCR no escriben archivos en repo, no persisten buffers y no exponen paths temporales", () => {
      const extractorContent = fs.readFileSync(
        path.join(process.cwd(), "src/lib/multimodal/image-ocr-extractor.ts"),
        "utf-8"
      );
      const normalizerContent = fs.readFileSync(
        path.join(process.cwd(), "src/lib/multimodal/image-normalizer.ts"),
        "utf-8"
      );

      expect(extractorContent).not.toMatch(/writeFileSync/);
      expect(normalizerContent).not.toMatch(/writeFileSync/);
      expect(extractorContent).not.toMatch(/toFile\(/);
      expect(normalizerContent).not.toMatch(/toFile\(/);
    });

    it("9. el resultado público no contiene bytes, Base64, filename, paths, URLs ni metadata", () => {
      const keys = Object.keys(imageExtractorModule).sort();
      expect(keys).toEqual([
        "MAX_PRIVATE_OCR_TEXT_CHARS",
        "OCR_OPERATION_TIMEOUT_MS",
        "PrivateImageOcrError",
        "extractTextFromPrivateImage"
      ]);

      const normalizerKeys = Object.keys(imageNormalizerModule).sort();
      expect(normalizerKeys).toEqual([
        "PrivateImageNormalizationError",
        "normalizePrivateImage"
      ]);
    });

    it("10. dependencias exactas en package.json y capa OCR desconectada del flujo real", () => {
      const pkg = JSON.parse(fs.readFileSync(path.join(process.cwd(), "package.json"), "utf-8"));
      expect(pkg.dependencies["tesseract.js"]).toBe("6.0.0");
      expect(pkg.dependencies["@tesseract.js-data/spa"]).toBe("1.0.0");
      expect(pkg.dependencies["sharp"]).toBe("0.35.3");

      const gradingAction = fs.readFileSync(path.join(process.cwd(), "src/app/actions/grading.ts"), "utf-8");
      expect(gradingAction).not.toMatch(/image-ocr-extractor/);
      expect(gradingAction).not.toMatch(/extractTextFromPrivateImage/);
    });
  });

  describe("R1B-B: Private Scanned PDF Rasterization & OCR Boundary", () => {
    it("11. los módulos R1B-B son server-only y no importan gateway, usage, graph, Supabase ni SDK de proveedor", () => {
      const r1bbFiles = [
        "src/lib/multimodal/scanned-pdf-rasterizer.ts",
        "src/lib/multimodal/scanned-pdf-ocr-extractor.ts"
      ];

      const forbiddenPatterns = [
        /provider-gateway/,
        /profea-usage/,
        /lib\/ai\/graph/,
        /actions\/grading/,
        /@google\/genai/,
        /@langchain/,
        /@supabase/,
        /supabase\/client/,
        /storage/
      ];

      for (const file of r1bbFiles) {
        const content = fs.readFileSync(path.join(process.cwd(), file), "utf-8");
        expect(content).toContain('import "server-only"');
        for (const pattern of forbiddenPatterns) {
          expect(content).not.toMatch(pattern);
        }
      }
    });

    it("12. los módulos R1B-B no usan fetch, red, filesystem temporal ni child_process", () => {
      const r1bbFiles = [
        "src/lib/multimodal/scanned-pdf-rasterizer.ts",
        "src/lib/multimodal/scanned-pdf-ocr-extractor.ts"
      ];

      for (const file of r1bbFiles) {
        const content = fs.readFileSync(path.join(process.cwd(), file), "utf-8");
        expect(content).not.toMatch(/\bfetch\(/);
        expect(content).not.toMatch(/https?:\/\//);
        expect(content).not.toMatch(/writeFileSync/);
        expect(content).not.toMatch(/createWriteStream/);
        expect(content).not.toMatch(/child_process/);
        expect(content).not.toMatch(/\bexec\(/);
        expect(content).not.toMatch(/spawn/);
      }
    });

    it("13. dependencias de rasterización exactamente fijadas en package.json y R1B-B desconectado del flujo real", () => {
      const pkg = JSON.parse(fs.readFileSync(path.join(process.cwd(), "package.json"), "utf-8"));
      expect(pkg.dependencies["pdfjs-dist"]).toBe("6.2.108");
      expect(pkg.dependencies["@napi-rs/canvas"]).toBe("1.0.3");

      const scannedKeys = Object.keys(scannedPdfOcrModule).sort();
      expect(scannedKeys).toEqual([
        "PrivateScannedPdfOcrError",
        "extractTextFromPrivateScannedPdf"
      ]);

      const gradingAction = fs.readFileSync(path.join(process.cwd(), "src/app/actions/grading.ts"), "utf-8");
      expect(gradingAction).not.toMatch(/scanned-pdf-ocr-extractor/);
      expect(gradingAction).not.toMatch(/extractTextFromPrivateScannedPdf/);
    });
  });

  describe("R2: Private PII Redaction Boundary", () => {
    it("14. el módulo R2 es server-only y no importa gateway, usage, graph, Supabase ni SDK de proveedor", () => {
      const r2File = "src/lib/multimodal/pii-redactor.ts";
      const content = fs.readFileSync(path.join(process.cwd(), r2File), "utf-8");

      expect(content).toContain('import "server-only"');

      const forbiddenPatterns = [
        /provider-gateway/,
        /profea-usage/,
        /lib\/ai\/graph/,
        /actions\/grading/,
        /@google\/genai/,
        /@langchain/,
        /@supabase/,
        /supabase\/client/,
      ];

      for (const pattern of forbiddenPatterns) {
        expect(content).not.toMatch(pattern);
      }
    });

    it("15. el módulo R2 no usa fetch, red, filesystem temporal ni child_process", () => {
      const r2File = "src/lib/multimodal/pii-redactor.ts";
      const content = fs.readFileSync(path.join(process.cwd(), r2File), "utf-8");

      expect(content).not.toMatch(/\bfetch\(/);
      expect(content).not.toMatch(/https?:\/\//);
      expect(content).not.toMatch(/writeFileSync/);
      expect(content).not.toMatch(/createWriteStream/);
      expect(content).not.toMatch(/child_process/);
      expect(content).not.toMatch(/\bexec\(/);
      expect(content).not.toMatch(/spawn/);
    });

    it("16. el módulo R2 exporta únicamente los contratos autorizados y no expone PII cruda", () => {
      const piiKeys = Object.keys(piiRedactorModule).sort();
      expect(piiKeys).toEqual([
        "PrivatePiiRedactionError",
        "SAFE_PUBLIC_PII_REDACTION_ERROR",
        "performResidualSafetyScan",
        "redactPrivatePii"
      ]);
    });
  });

  describe("R3: Multimodal Private Attachment Pipeline Boundary", () => {
    it("17. el pipeline R3 es server-only", () => {
      const file = fs.readFileSync(
        path.join(process.cwd(), "src/lib/multimodal/private-attachment-pipeline.ts"),
        "utf-8"
      );
      expect(file).toContain('import "server-only"');
    });

    it("18. el pipeline R3 reutiliza los módulos R1A, R1B-A, R1B-B y R2", () => {
      const file = fs.readFileSync(
        path.join(process.cwd(), "src/lib/multimodal/private-attachment-pipeline.ts"),
        "utf-8"
      );

      expect(file).toContain("./pdf-extractor");
      expect(file).toContain("./image-ocr-extractor");
      expect(file).toContain("./scanned-pdf-ocr-extractor");
      expect(file).toContain("./pii-redactor");
    });

    it("19. el pipeline R3 no importa SDKs de proveedores AI ni Supabase", () => {
      const file = fs.readFileSync(
        path.join(process.cwd(), "src/lib/multimodal/private-attachment-pipeline.ts"),
        "utf-8"
      );

      const forbidden = [
        /provider-gateway/,
        /@google\/genai/,
        /@langchain/,
        /@supabase/,
        /supabase\/client/,
        /storage/
      ];

      for (const pattern of forbidden) {
        expect(file).not.toMatch(pattern);
      }
    });

    it("20. el pipeline R3 no usa fetch ni red", () => {
      const file = fs.readFileSync(
        path.join(process.cwd(), "src/lib/multimodal/private-attachment-pipeline.ts"),
        "utf-8"
      );

      expect(file).not.toMatch(/\bfetch\(/);
      expect(file).not.toMatch(/https?:\/\//);
    });

    it("21. el pipeline R3 no crea archivos temporales en disco", () => {
      const file = fs.readFileSync(
        path.join(process.cwd(), "src/lib/multimodal/private-attachment-pipeline.ts"),
        "utf-8"
      );

      expect(file).not.toMatch(/writeFileSync/);
      expect(file).not.toMatch(/createWriteStream/);
      expect(file).not.toMatch(/child_process/);
    });

    it("22. Graph no acepta objetos File, Base64 ni bytes crudos", () => {
      const stateFile = fs.readFileSync(
        path.join(process.cwd(), "src/lib/ai/graph/grading/state.ts"),
        "utf-8"
      );

      expect(stateFile).not.toMatch(/Uint8Array/);
      expect(stateFile).not.toMatch(/Buffer/);
      expect(stateFile).not.toMatch(/base64/i);
    });

    it("23. provider gateway no recibe archivos ni metadata privada", () => {
      const gatewayFile = fs.readFileSync(
        path.join(process.cwd(), "src/lib/ai/provider-gateway.ts"),
        "utf-8"
      );

      expect(gatewayFile).not.toMatch(/private-attachment-pipeline/);
      expect(gatewayFile).not.toMatch(/pii-redactor/);
    });

    it("24. grading action mantiene runWithProfeaUsage y provider-gateway", () => {
      const gradingAction = fs.readFileSync(
        path.join(process.cwd(), "src/app/actions/grading.ts"),
        "utf-8"
      );

      expect(gradingAction).toContain("runWithProfeaUsage");
      expect(gradingAction).toContain("processPrivateAttachments");
    });

    it("25. R4 (Teacher Review) no fue declarado ni implementado como PROVEN", () => {
      const masterRoute = fs.readFileSync(
        path.join(process.cwd(), "docs/MASTER_COMPLETION_ROUTE_2026-07-23.md"),
        "utf-8"
      );

      expect(masterRoute).toContain("C06_R4_STATUS=NOT_PROVEN");
      expect(masterRoute).toContain("TEACHER_REVIEW_CLASSIFICATION`: MISSING");
    });

    it("26. grading.ts cumple reglas estrictas de Next.js 16 'use server' y no exporta objetos o dependencias no asíncronas", async () => {
      const gradingTsContent = fs.readFileSync(
        path.join(process.cwd(), "src/app/actions/grading.ts"),
        "utf-8"
      );

      // 1. Debe incluir "use server"
      expect(gradingTsContent.startsWith('"use server"') || gradingTsContent.startsWith("'use server'")).toBe(true);

      // 2. No debe exportar _gradingDeps ni objetos/constantes no asíncronos
      expect(gradingTsContent).not.toMatch(/export\s+const\s+_gradingDeps/);
      expect(gradingTsContent).not.toMatch(/export\s+let\s+/);
      expect(gradingTsContent).not.toMatch(/export\s+var\s+/);
      expect(gradingTsContent).not.toMatch(/export\s+default\s+/);
      expect(gradingTsContent).not.toMatch(/export\s+class\s+/);

      // 3. Todos los exports en grading.ts deben ser export async function o export async function*
      const exportLines = gradingTsContent.split("\n").filter((l) => l.trim().startsWith("export "));
      for (const line of exportLines) {
        expect(line.trim()).toMatch(/^export\s+(type|async\s+function|export\s*\{)/);
      }

      // 4. Verificar eliminación demostrada del módulo muerto grading-runtime-dependencies.ts
      const deadModulePath = path.join(
        process.cwd(),
        "src/lib/ai/graph/grading/grading-runtime-dependencies.ts"
      );
      expect(fs.existsSync(deadModulePath)).toBe(false);

      // 5. Verificar ausencias de patrones de mutación sobre objetos runtime globales
      const allSrcAndTestFiles = [
        ...fs.readdirSync(path.join(process.cwd(), "src"), { recursive: true }) as string[],
        ...fs.readdirSync(path.join(process.cwd(), "tests"), { recursive: true }) as string[],
      ];

      let mutationPatternCount = 0;
      for (const relPath of allSrcAndTestFiles) {
        if ((relPath.endsWith(".ts") || relPath.endsWith(".tsx")) && !relPath.includes("completion-06-private-extraction-boundary.test.ts")) {
          const absPath = relPath.startsWith("src") || relPath.startsWith("tests")
            ? path.join(process.cwd(), relPath)
            : path.join(process.cwd(), relPath.startsWith("src") ? "src" : "tests", relPath);
          if (fs.existsSync(absPath) && fs.statSync(absPath).isFile()) {
            const content = fs.readFileSync(absPath, "utf-8");
            if (
              content.includes("gradingRuntimeDependencies.") ||
              content.includes("_gradingDeps.") ||
              content.includes("setGrading")
            ) {
              mutationPatternCount++;
            }
          }
        }
      }
      expect(mutationPatternCount).toBe(0);
    });
  });
});
