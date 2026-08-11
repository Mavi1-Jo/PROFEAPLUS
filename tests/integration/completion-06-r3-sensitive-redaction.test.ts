import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { redactPrivatePii, performResidualSafetyScan } from "@/lib/multimodal/pii-redactor";
import { checkFreeTextDataSafety } from "@/lib/ai-safety/data-safety-check";

describe("COMPLETION-06-R3 Comprehensive PII & Sensitive Redaction Suite", () => {
  it("1. redacta RUT chileno con puntos", () => {
    const res = redactPrivatePii({ text: "El RUT del apoderado es 12.345.678-9." });
    expect(res.sanitizedText).not.toContain("12.345.678-9");
    expect(res.sanitizedText).toContain("[RUT_REDACTADO]");
    expect(res.detectedCategories).toContain("RUT");
  });

  it("2. redacta RUT chileno sin puntos", () => {
    const res = redactPrivatePii({ text: "RUT del estudiante: 12345678-K" });
    expect(res.sanitizedText).not.toContain("12345678-K");
    expect(res.sanitizedText).toContain("[RUT_REDACTADO]");
  });

  it("3. redacta correo electrónico", () => {
    const res = redactPrivatePii({ text: "Contacto: juan.perez@escuela.cl en el informe" });
    expect(res.sanitizedText).not.toContain("juan.perez@escuela.cl");
    expect(res.sanitizedText).toContain("[EMAIL_REDACTADO]");
  });

  it("4. redacta teléfono chileno +56", () => {
    const res = redactPrivatePii({ text: "Llamar al +56 9 1234 5678 urgente" });
    expect(res.sanitizedText).not.toContain("+56 9 1234 5678");
    expect(res.sanitizedText).toContain("[TELEFONO_REDACTADO]");
  });

  it("5. redacta teléfono sin prefijo", () => {
    const res = redactPrivatePii({ text: "Teléfono 987654321 del apoderado" });
    expect(res.sanitizedText).not.toContain("987654321");
    expect(res.sanitizedText).toContain("[TELEFONO_REDACTADO]");
  });

  it("6. redacta dirección explícita", () => {
    const res = redactPrivatePii({ text: "Vive en Av. Providencia #1234 Santiago" });
    expect(res.sanitizedText).not.toContain("Av. Providencia #1234");
    expect(res.sanitizedText).toContain("[DIRECCION_REDACTADA]");
  });

  it("7. redacta fecha de nacimiento explícita", () => {
    const res = redactPrivatePii({ text: "Fecha de nacimiento: 12/05/2014 del estudiante" });
    expect(res.sanitizedText).not.toContain("12/05/2014");
    expect(res.sanitizedText).toContain("[FECHA_NACIMIENTO_REDACTADA]");
  });

  it("8. redacta nombre con encabezado explícito", () => {
    const res = redactPrivatePii({ text: "Alumno: Carlos Eduardo Silva presentó desarrollo" });
    expect(res.sanitizedText).not.toContain("Carlos Eduardo Silva");
    expect(res.sanitizedText).toContain("[NOMBRE_ESTUDIANTE]");
  });

  it("9. reemplaza nombre no etiquetado del roster por alias seguro", () => {
    const rosterAliases = [
      { realName: "María Gómez Soto", safeAlias: "Estudiante 4B-001" },
      { realName: "Juan Pérez", safeAlias: "Estudiante 4B-002" },
    ];

    const res = redactPrivatePii({
      text: "La prueba de María Gómez Soto estuvo excelente, mientras que Juan Pérez requiere apoyo.",
      rosterAliases,
    });

    expect(res.sanitizedText).not.toContain("María Gómez Soto");
    expect(res.sanitizedText).not.toContain("Juan Pérez");
    expect(res.sanitizedText).toContain("Estudiante 4B-001");
    expect(res.sanitizedText).toContain("Estudiante 4B-002");
  });

  it("10. preserva nombres no asociados al roster sin reemplazos arbitrarios", () => {
    const rosterAliases = [{ realName: "María Gómez", safeAlias: "Estudiante 4B-001" }];
    const res = redactPrivatePii({
      text: "La teoría de Gabriela Mistral fue discutida en clase.",
      rosterAliases,
    });
    expect(res.sanitizedText).toContain("Gabriela Mistral");
  });

  it("11. bloquea documento con diagnóstico clínico (TDAH / TEA / autismo)", () => {
    const safety = checkFreeTextDataSafety("El alumno tiene diagnóstico de TDAH y TEA severo.");
    expect(safety.shouldBlock).toBe(true);
    expect(safety.blockedReason).toBe("health_or_diagnosis");
  });

  it("12. bloquea documento con salud mental / psicólogo clínico / medicación", () => {
    const safety = checkFreeTextDataSafety("Atendido por psiquiatra en tratamiento médico por depresión.");
    expect(safety.shouldBlock).toBe(true);
    expect(safety.blockedReason).toBe("health_or_diagnosis");
  });

  it("13. bloquea información familiar sensible / tribunal / vulneración / SENAME", () => {
    const safety = checkFreeTextDataSafety("El apoderado tiene medida de protección en tribunal por vulneración y SENAME.");
    expect(safety.shouldBlock).toBe(true);
    expect(safety.blockedReason).toBe("family_or_judicial");
  });

  it("14. bloquea ranking de riesgo conductual o clasificación de alumnos por riesgo", () => {
    const safety = checkFreeTextDataSafety("Informe que genera un ranking de riesgo conductual para clasificar alumnos.");
    expect(safety.shouldBlock).toBe(true);
    expect(safety.blockedReason).toBe("ranking_or_prediction");
  });

  it("15. bloquea decisiones automáticas de sanción / expulsión / repitencia", () => {
    const safety = checkFreeTextDataSafety("Se decide la expulsión y sanción automática del estudiante.");
    expect(safety.shouldBlock).toBe(true);
    expect(safety.blockedReason).toBe("automatic_decision");
  });

  it("16. residual scan detecta RUT restante y falla", () => {
    const scan = performResidualSafetyScan("Texto con RUT 11.111.111-1 no redactado");
    expect(scan.passed).toBe(false);
    expect(scan.residualRawIdentifierCount).toBeGreaterThan(0);
  });

  it("17. residual scan detecta nombre del roster restante y falla", () => {
    const scan = performResidualSafetyScan("Texto que aún menciona a Pedro Pascal", ["Pedro Pascal"]);
    expect(scan.passed).toBe(false);
    expect(scan.residualRosterNameCount).toBe(1);
  });

  it("18. residual scan detecta Base64 largo o Data URL y falla", () => {
    const scan = performResidualSafetyScan("data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==");
    expect(scan.passed).toBe(false);
    expect(scan.residualBase64Count).toBeGreaterThan(0);
  });

  it("19. residual scan detecta rutas locales o URLs firmadas y falla", () => {
    const scan = performResidualSafetyScan("Archivo cargado en C:\\Users\\Jorge\\file.png con storage/v1/object/sign/abc");
    expect(scan.passed).toBe(false);
  });

  it("20. texto pedagógico legítimo redactado pasa residual scan limpiamente", () => {
    const text = "El desarrollo de la ecuación de segundo grado demuestra buena aplicación de la fórmula general.";
    const scan = performResidualSafetyScan(text, ["Juan Pérez"]);
    expect(scan.passed).toBe(true);
    expect(scan.residualSensitiveCount).toBe(0);
  });
});
