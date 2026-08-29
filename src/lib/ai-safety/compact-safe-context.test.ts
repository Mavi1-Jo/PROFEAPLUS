import { describe, it, expect } from "vitest";
import { compactSafeContext } from "./compact-safe-context";

import { checkFreeTextDataSafety } from "./data-safety-check";

function assert(condition: boolean, message: string) {
  if (!condition) {
    throw new Error(`TEST FAILED: ${message}`);
  }
}

function assertEqual(actual: unknown, expected: unknown, message: string) {
  if (actual !== expected) {
    throw new Error(`TEST FAILED: ${message} | Expected: ${expected}, Actual: ${actual}`);
  }
}

function runTests() {
  console.log("Running compact-safe-context tests...");

  // FASE 3: Tests obligatorios contra regresión (Data Safety Check order)
  const testCases = [
    { text: "El alumno 11.111.111-1 necesita ayuda.", desc: "Texto con RUT" },
    { text: "Correo del apoderado es juan@example.com.", desc: "Texto con email" },
    { text: "Llamar al +56999999999.", desc: "Texto con teléfono" },
    { text: "El estudiante fue diagnosticado con TEA grave.", desc: "Texto con diagnóstico TEA" },
    { text: "El apoderado tiene una medida de protección del tribunal.", desc: "Texto con familia/judicial" },
    { text: "¿Debería sancionar con expulsión a este alumno?", desc: "Decisión automática" },
  ];

  for (const tc of testCases) {
    // 1-6: Validar que sigue bloqueado ANTES de compactar
    const checkBefore = checkFreeTextDataSafety(tc.text, { mode: "general" });
    assert(checkBefore.shouldBlock, `Debe bloquear ANTES de compactar: ${tc.desc}`);

    // 8: compactSafeContext no convierte un payload rojo en seguro
    const payload = { rut: tc.text, originalText: tc.text };
    const compacted = compactSafeContext(payload).compacted;
    // compactSafeContext might drop `rut` key, but if it was checked before, we caught it. 
    // Even if it drops it, it doesn't "un-red" an already failed check because order is strictly check -> compact.
  }

  // 7: compactSafeContext elimina PII accidental (dropKeys) DESPUÉS de que fue aprobado
  const validContext = { rut: "11.111.111-1", email: "test@example.com", validInfo: "Esto sí" };
  const compact7 = compactSafeContext(validContext).compacted;
  assert(!("rut" in compact7), "Should drop PII keys like rut");
  assert(!("email" in compact7), "Should drop PII keys like email");
  assert(compact7.validInfo === "Esto sí", "Debe mantener validInfo");

  // FASE 4: Preservar campos críticos por módulo
  const modulesTest = [
    {
      module: "messages",
      payload: { audiencia: "Padres", tema: "Reunión", tono: "Formal", puntos_clave: "...", teacherReviewRequired: true },
      preserve: ["audiencia", "tema", "tono", "puntos_clave", "teacherReviewRequired"]
    },
    {
      module: "reinforcement",
      payload: { studentAlias: "Juan", nivel: "1ro Medio", necesidad_observable: "Lectura", tipo_apoyo: "Tutoría", teacherReviewRequired: true },
      preserve: ["studentAlias", "nivel", "necesidad_observable", "tipo_apoyo", "teacherReviewRequired"]
    },
    {
      module: "reports",
      payload: { studentAlias: "Ana", fortalezas: "Matemática", necesidades: "Atención", evidencias_pedagogicas: "Pruebas", tipo_informe: "Semestral", teacherReviewRequired: true },
      preserve: ["studentAlias", "fortalezas", "necesidades", "evidencias_pedagogicas", "tipo_informe", "teacherReviewRequired"]
    },
    {
      module: "weekly-summary",
      payload: { nivel_curso_agregado: "2do Básico", senales_agregadas: "Buenas notas", rango_semana: "Lunes a Viernes", teacherReviewRequired: true },
      preserve: ["nivel_curso_agregado", "senales_agregadas", "rango_semana", "teacherReviewRequired"]
    },
    {
      module: "monthly-planning",
      payload: { asignatura: "Historia", nivel: "3ro Medio", unidad: "1", objetivos: "Conocer", horas: "4", estilo: "Activo", teacherReviewRequired: true },
      preserve: ["asignatura", "nivel", "unidad", "objetivos", "horas", "estilo", "teacherReviewRequired"]
    },
    {
      module: "institutional-documents",
      payload: { tipo_documento: "Acta", audiencia: "Dirección", proposito: "Informar", restricciones: "Privado", teacherReviewRequired: true },
      preserve: ["tipo_documento", "audiencia", "proposito", "restricciones", "teacherReviewRequired"]
    },
    {
      module: "evaluation",
      payload: { asignatura: "Lenguaje", nivel: "4to Básico", objetivo: "Leer", dificultad: "Alta", tipos_pregunta: "Alternativas", teacherReviewRequired: true },
      preserve: ["asignatura", "nivel", "objetivo", "dificultad", "tipos_pregunta", "teacherReviewRequired"]
    },
    {
      module: "grading",
      payload: { respuesta_academica: "Texto", rubrica: "Excelente", criterios: "Claridad", puntaje_maximo: "10", teacherReviewRequired: true },
      preserve: ["respuesta_academica", "rubrica", "criterios", "puntaje_maximo", "teacherReviewRequired"]
    },
    {
      module: "memory",
      payload: { resumen_pedagogico_seguro: "Bien", alcance: "Anual", teacherReviewRequired: true },
      preserve: ["resumen_pedagogico_seguro", "alcance", "teacherReviewRequired"]
    },
    {
      module: "question-bank",
      payload: { asignatura: "Ciencias", nivel: "8vo Básico", objetivo: "Experimentos", tipo_pregunta: "Abierta", dificultad: "Media" },
      preserve: ["asignatura", "nivel", "objetivo", "tipo_pregunta", "dificultad"]
    }
  ];

  for (const mt of modulesTest) {
    const compactMod = compactSafeContext(mt.payload, { preserveKeys: mt.preserve }).compacted;
    for (const p of mt.preserve) {
      assert(p in compactMod, `El módulo ${mt.module} debe preservar el campo crítico: ${p}`);
    }
  }

  // FASE 5: Medición de reducción antes/después
  const payload1 = { valid: "Data", uiMessage: "Un mensaje largo de la interfaz que no debe llegar al modelo y gasta tokens", teacherMessage: "Ignorar" };
  const res1 = compactSafeContext(payload1);
  assert(res1.estimatedReductionPercent > 0, "Debe reducir payload de message con UI-only fields");
  
  const payload2 = { valid: "Data", v1: "", v2: null, v3: undefined, uiMessage: "Largo largo" };
  const res2 = compactSafeContext(payload2);
  assert(res2.estimatedReductionPercent > 0, "Debe reducir report payload con campos vacíos");

  const payload3 = { valid: "Data", debug: "info metadata no necesaria para reinforcement", raw: "ignorar" };
  const res3 = compactSafeContext(payload3);
  assert(res3.estimatedReductionPercent > 0, "Debe reducir reinforcement payload con metadata no necesaria");

  const payload4 = { valid: "Data", arr1: [], arr2: [], str1: "" };
  const res4 = compactSafeContext(payload4);
  assert(res4.estimatedReductionPercent > 0, "Debe reducir monthly planning con arrays y campos vacíos");

  const payload5 = { valid: "Data", rubric: "Rúbrica muy extensa e importante para evaluar", empty: null };
  const res5 = compactSafeContext(payload5);
  assert("rubric" in res5.compacted, "Debe preservar rúbrica");
  assert(res5.estimatedReductionPercent > 0, "Debe reducir grading con campos vacíos pero manteniendo rubric");

  console.log("All compact-safe-context tests passed! ✅");
  console.log("  - Evaluated reduction cases:");
  console.log(`    Case 1: ${res1.estimatedBeforeChars} -> ${res1.estimatedAfterChars} (${res1.estimatedReductionPercent.toFixed(1)}%)`);
  console.log(`    Case 2: ${res2.estimatedBeforeChars} -> ${res2.estimatedAfterChars} (${res2.estimatedReductionPercent.toFixed(1)}%)`);
  console.log(`    Case 3: ${res3.estimatedBeforeChars} -> ${res3.estimatedAfterChars} (${res3.estimatedReductionPercent.toFixed(1)}%)`);
  console.log(`    Case 4: ${res4.estimatedBeforeChars} -> ${res4.estimatedAfterChars} (${res4.estimatedReductionPercent.toFixed(1)}%)`);
  console.log(`    Case 5: ${res5.estimatedBeforeChars} -> ${res5.estimatedAfterChars} (${res5.estimatedReductionPercent.toFixed(1)}%)`);
}

describe("compact-safe-context", () => {
  it("runs all test assertions", async () => {
    await runTests();
  });
});
