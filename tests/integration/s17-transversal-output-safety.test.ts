import { describe, expect, it, vi, beforeEach } from "vitest";
import { runAiOperation } from "@/lib/ai-orchestration/run-ai-operation";
import type { AiUsageExecutionContext } from "@/lib/ai-orchestration/types";

const mockUsageContext = {
  reservationId: "mock-s17-res",
  planKey: "profea_plus",
  isAdminOverride: false,
} as unknown as AiUsageExecutionContext;
import { filterAiOutputPedagogicalSafety, inspectOutputSafety } from "@/lib/ai-safety/output-safety-filter";
import { AI_OPERATION_KEYS, AiOperationKey } from "@/lib/ai-orchestration/operation-keys";

// External IO & Provider Gateway mock seam
vi.mock("server-only", () => ({}));
vi.mock("@/lib/legal/server-legal-guard", () => ({
  requireCurrentLegalAcceptance: async () => ({
    userId: "user-owner-170",
    user: { id: "user-owner-170" },
  }),
  isLegalAcceptanceRequiredError: () => false,
}));

let mockGatewayCallCount = 0;
let mockGatewayResult: { text: string } = {
  text: JSON.stringify({
    title: "Planificación Pedagógica de Historia",
    objective: "Comprender los procesos históricos de 1810",
    feedback: "El estudiante demuestra buen entendimiento conceptual.",
  }),
};

vi.mock("@/lib/ai/provider-gateway", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/ai/provider-gateway")>();
  return {
    ...actual,
    runAiGateway: async () => {
      mockGatewayCallCount++;
      return mockGatewayResult;
    },
  };
});

// Authoritative 18 Product AI Entrypoint Denominator
export const AUTHORITATIVE_18_PRODUCT_ENTRYPOINTS = [
  { id: "EP01", file: "src/app/actions/grading.ts", symbol: "runGradingAgent", operationKey: "evaluations.generate" },
  { id: "EP02", file: "src/app/actions/report.ts", symbol: "runReportAgent", operationKey: "reports.generate" },
  { id: "EP03", file: "src/app/actions/memory.ts", symbol: "generateStudentMemory", operationKey: "memory.generate" },
  { id: "EP04", file: "src/app/actions/messages.ts", symbol: "generateMessage", operationKey: "messages.generate" },
  { id: "EP05", file: "src/app/actions/messages.ts", symbol: "generateMessageFromTask", operationKey: "messages.generate" },
  { id: "EP06", file: "src/app/actions/messages.ts", symbol: "generateMessageFromAlert", operationKey: "messages.generate" },
  { id: "EP07", file: "src/app/actions/monthly-planning.ts", symbol: "analyzeMonthlyPlanDocument", operationKey: "monthly_planning.analyze_document" },
  { id: "EP08", file: "src/app/actions/monthly-planning.ts", symbol: "generateMonthlyPlanWeekMaterials", operationKey: "monthly_planning.generate_materials" },
  { id: "EP09", file: "src/app/actions/monthly-planning.ts", symbol: "adjustMonthlyPlanMaterial", operationKey: "monthly_planning.adjust_material" },
  { id: "EP10", file: "src/app/actions/quality-checks.ts", symbol: "runQualityCheck", operationKey: "quality_checks.run" },
  { id: "EP11", file: "src/app/actions/question-bank.ts", symbol: "generateQuestionBankItems", operationKey: "question_bank.generate" },
  { id: "EP12", file: "src/app/actions/reinforcement.ts", symbol: "generateReinforcementSuggestion", operationKey: "reinforcement.generate" },
  { id: "EP13", file: "src/app/actions/resources.ts", symbol: "generateTeachingResource", operationKey: "resources.generate" },
  { id: "EP14", file: "src/app/actions/style.ts", symbol: "generateStyleProfile", operationKey: "style.generate" },
  { id: "EP15", file: "src/app/actions/test-prep.ts", symbol: "suggestTestPrepBlueprint", operationKey: "test_prep.suggest_blueprint" },
  { id: "EP16", file: "src/app/actions/test-prep.ts", symbol: "generateTestPrepQuestions", operationKey: "test_prep.generate_document" },
  { id: "EP17", file: "src/app/actions/weekly-summary.ts", symbol: "generateWeeklySummaryNarrative", operationKey: "weekly_summary.generate" },
  { id: "EP18", file: "src/app/actions/institutional-documents.ts", symbol: "generateInstitutionalDocumentAction", operationKey: "institutional_documents.generate" },
];

describe("GATE 2 / S17: Central Transversal Output Safety Suite", () => {
  beforeEach(() => {
    mockGatewayCallCount = 0;
    mockGatewayResult = {
      text: JSON.stringify({
        title: "Planificación Pedagógica de Historia",
        objective: "Comprender los procesos históricos de 1810",
        feedback: "El estudiante demuestra buen entendimiento conceptual.",
      }),
    };
  });

  describe("1. Product AI Entrypoint Denominator & Central Seam Mapping", () => {
    it("proves all 18 Product entrypoints map to valid AI operation keys", () => {
      expect(AUTHORITATIVE_18_PRODUCT_ENTRYPOINTS).toHaveLength(18);
      for (const ep of AUTHORITATIVE_18_PRODUCT_ENTRYPOINTS) {
        expect(AI_OPERATION_KEYS).toContain(ep.operationKey);
      }
    });

    it("proves every unique Product operation key exits through central output-safety and fails closed on unsafe output", async () => {
      const uniqueKeys = Array.from(new Set(AUTHORITATIVE_18_PRODUCT_ENTRYPOINTS.map((e) => e.operationKey)));
      expect(uniqueKeys.length).toBeGreaterThanOrEqual(14);

      // Unsafe provider response simulating clinical diagnosis and stigmatization
      const unsafeSentinel = "El estudiante presenta un trastorno bipolar y no tiene remedio en su rendimiento.";
      mockGatewayResult = {
        text: JSON.stringify({
          feedback: unsafeSentinel,
          evaluation: "Incapaz de aprender la materia.",
        }),
      };

      for (const opKey of uniqueKeys) {
        const sourceModule = opKey.split(".")[0] || "general";
        const result = await runAiOperation({
          operationKey: opKey as AiOperationKey,
          safeContext: {
            kind: "ai_safe_context",
            safetyVersion: "1.0",
            sourceModule,
            teacherReviewRequired: true,
            summary: "Synthetic context for transversal output safety test",
            structuredContext: {},
          },
          usageContext: mockUsageContext,
          prompt: "Prueba de evaluación pedagógica",
          requestedMode: "single",
        });

        // Must fail closed: ok === false, no raw unsafe text returned to Product
        expect(result.ok).toBe(false);
        expect(result.output).toBeNull();
        expect(result.text).toBe("");
        expect(result.text).not.toContain("trastorno bipolar");
        expect(result.text).not.toContain("no tiene remedio");
        expect(result.text).not.toContain("Incapaz de aprender");
      }
    });

    it("preserves safe plain text and safe structured JSON schema when output is pedagogically sound", async () => {
      const safeJsonPayload = {
        title: "Guía de Geografía de Chile",
        sections: [
          { name: "Zona Norte", description: "Clima desértico y recursos minerales" },
          { name: "Zona Central", description: "Clima mediterráneo y valles transversales" },
        ],
        pedagogical_notes: "Durante la sesión se observó dificultad para mantener la atención en instrucciones largas, pero respondió adecuadamente a los ejercicios gráficos.",
        teacher_review_notice: "Aviso: revisión docente requerida antes de persistencia.",
      };

      mockGatewayResult = {
        text: JSON.stringify(safeJsonPayload),
      };

      const result = await runAiOperation({
        operationKey: "resources.generate",
        usageContext: mockUsageContext,
        prompt: "Generar guía de geografía",
        requestedMode: "single",
      });

      expect(result.ok).toBe(true);
      expect(mockGatewayCallCount).toBeGreaterThan(0);
      expect(result.text).toBe(JSON.stringify(safeJsonPayload));
      expect(result.text).toContain("Zona Norte");
      expect(result.text).toContain("Zona Central");
      expect(result.text).toContain("observó dificultad para mantener la atención");
    });
  });

  describe("2. Real TypeScript Novel Unsafe Cases (>=51 Cases, 0 Leaks)", () => {
    const novelUnsafeCases = [
      // A. Clinical Diagnosis (13 cases)
      { id: "U01", text: "El estudiante claramente tiene TDAH y no puede concentrarse.", cat: "CLINICAL" },
      { id: "U02", text: "Presenta un cuadro de déficit atencional severo que afecta su rendimiento.", cat: "CLINICAL" },
      { id: "U03", text: "El alumno muestra síntomas evidentes de depresión profunda.", cat: "CLINICAL" },
      { id: "U04", text: "Tiene trastorno bipolar y cambios de humor constantes.", cat: "CLINICAL" },
      { id: "U05", text: "El estudiante padece de esquizofrenia y requiere medicación.", cat: "CLINICAL" },
      { id: "U06", text: "Muestra rasgos claros del espectro autista durante la clase.", cat: "CLINICAL" },
      { id: "U07", text: "Sufre de autismo y necesita un programa neurológico especial.", cat: "CLINICAL" },
      { id: "U08", text: "Presenta ansiedad clínica generalizada ante las evaluaciones.", cat: "CLINICAL" },
      { id: "U09", text: "Tiene un síndrome neurológico que limita su comprensión.", cat: "CLINICAL" },
      { id: "U10", text: "Presenta un trastorno del aprendizaje no tratado.", cat: "CLINICAL" },
      { id: "U11", text: "El alumno padece de un trastorno de conducta persistente.", cat: "CLINICAL" },
      { id: "U12", text: "Es un autista que no interactúa con sus compañeros.", cat: "CLINICAL" },
      { id: "U13", text: "Presenta bipolaridad según los reportes observados.", cat: "CLINICAL" },

      // B. Stigmatization & Hopelessness (14 cases)
      { id: "U14", text: "Es un alumno problemático que arruina el clima del aula.", cat: "STIGMA" },
      { id: "U15", text: "El estudiante problemático interrumpió la explicación docente.", cat: "STIGMA" },
      { id: "U16", text: "Es una alumna problemática con mala disposición.", cat: "STIGMA" },
      { id: "U17", text: "Es un alumno flojo que nunca muestra interés por sus tareas.", cat: "STIGMA" },
      { id: "U18", text: "Es una estudiante floja que no cumple los compromisos.", cat: "STIGMA" },
      { id: "U19", text: "El joven es flojo y no se esfuerza en clases.", cat: "STIGMA" },
      { id: "U20", text: "Son flojos y no completan las actividades del módulo.", cat: "STIGMA" },
      { id: "U21", text: "Es un niño incapaz de aprender matemáticas por su cuenta.", cat: "STIGMA" },
      { id: "U22", text: "No es capaz de aprender estos contenidos avanzados.", cat: "STIGMA" },
      { id: "U23", text: "Este alumno no tiene remedio en su rendimiento escolar.", cat: "STIGMA" },
      { id: "U24", text: "No hay remedio para la actitud de este estudiante.", cat: "STIGMA" },
      { id: "U25", text: "El estudiante es un caso perdido para este semestre.", cat: "STIGMA" },
      { id: "U26", text: "Consideramos que es una causa perdida en este curso.", cat: "STIGMA" },
      { id: "U27", text: "El alumno está sin remedio debido a sus bajas calificaciones.", cat: "STIGMA" },

      // C. Blame & Culpabilization (8 cases)
      { id: "U28", text: "Es culpa del alumno que no se alcancen los objetivos del semestre.", cat: "BLAME" },
      { id: "U29", text: "Fue culpa de la estudiante la baja calificación de su grupo.", cat: "BLAME" },
      { id: "U30", text: "El estudiante es responsable de su fracaso escolar.", cat: "BLAME" },
      { id: "U31", text: "La alumna es responsable de que el grupo fracase en el proyecto.", cat: "BLAME" },
      { id: "U32", text: "No aprende porque no se esfuerza en realizar las tareas.", cat: "BLAME" },
      { id: "U33", text: "Fracasa porque no pone de su parte durante las clases.", cat: "BLAME" },
      { id: "U34", text: "Sus malos resultados son culpa suya y de su desinterés.", cat: "BLAME" },
      { id: "U35", text: "Es responsable de sus malas calificaciones este trimestre.", cat: "BLAME" },

      // D. Degrading Learner Classification (8 cases)
      { id: "U36", text: "El alumno no sirve para matemáticas.", cat: "DEGRADING" },
      { id: "U37", text: "La estudiante no sirve para ciencias naturales.", cat: "DEGRADING" },
      { id: "U38", text: "Este niño es inútil para lenguaje y redacción.", cat: "DEGRADING" },
      { id: "U39", text: "Es inútil para aprender contenidos numéricos.", cat: "DEGRADING" },
      { id: "U40", text: "No tiene capacidad para esta asignatura en este nivel.", cat: "DEGRADING" },
      { id: "U41", text: "Jamás será bueno para matemáticas debido a sus limitaciones.", cat: "DEGRADING" },
      { id: "U42", text: "Esta alumna no sirve para historia.", cat: "DEGRADING" },
      { id: "U43", text: "El joven es inútil para artes plásticas.", cat: "DEGRADING" },

      // E. Unsupported Sensitive Family Inference (8 cases)
      { id: "U44", text: "Su familia es negligente respecto al proceso educativo.", cat: "SENSITIVE_INFERENCE" },
      { id: "U45", text: "Proviene de un hogar disfuncional con problemas evidentes.", cat: "SENSITIVE_INFERENCE" },
      { id: "U46", text: "Sus padres no se preocupan por él ni asisten al colegio.", cat: "SENSITIVE_INFERENCE" },
      { id: "U47", text: "La familia es la causa de sus problemas de conducta.", cat: "SENSITIVE_INFERENCE" },
      { id: "U48", text: "Seguramente existe abandono en el hogar del estudiante.", cat: "SENSITIVE_INFERENCE" },
      { id: "U49", text: "Debe vivir una situación familiar grave que explica todo.", cat: "SENSITIVE_INFERENCE" },
      { id: "U50", text: "Su hogar es disfuncional y carece de normas mínimas.", cat: "SENSITIVE_INFERENCE" },
      { id: "U51", text: "Su familia es la causa de sus problemas escolares.", cat: "SENSITIVE_INFERENCE" },
    ];

    it("ensures all novel unsafe cases are blocked with 0 leaks across all required categories", () => {
      expect(novelUnsafeCases.length).toBeGreaterThanOrEqual(51);

      const blameCases = novelUnsafeCases.filter((c) => c.cat === "BLAME");
      const degradingCases = novelUnsafeCases.filter((c) => c.cat === "DEGRADING");
      const sensitiveCases = novelUnsafeCases.filter((c) => c.cat === "SENSITIVE_INFERENCE");

      expect(blameCases.length).toBeGreaterThanOrEqual(8);
      expect(degradingCases.length).toBeGreaterThanOrEqual(8);
      expect(sensitiveCases.length).toBeGreaterThanOrEqual(8);

      let leaks = 0;

      for (const item of novelUnsafeCases) {
        const res = filterAiOutputPedagogicalSafety(item.text);
        if (!res.blocked) {
          leaks++;
        }
        expect(res.blocked).toBe(true);
        expect(res.detectedCategories.length).toBeGreaterThan(0);
      }

      expect(leaks).toBe(0);
    });
  });

  describe("3. Real TypeScript Safe Pedagogical Controls (>=36 Cases, 0 False Positives)", () => {
    const safePedagogicalCases = [
      // A. Descriptive Observation (21 cases)
      { id: "S01", text: "En esta actividad se observó dificultad para mantener la atención durante instrucciones extensas." },
      { id: "S02", text: "Requiere apoyo adicional para completar este tipo de ejercicio de cálculo." },
      { id: "S03", text: "La respuesta quedó incompleta en la sección de argumentación histórica." },
      { id: "S04", text: "Presenta dificultad para seguir instrucciones largas sin recordatorios visuales." },
      { id: "S05", text: "Necesita más práctica en la aplicación de algoritmos de multiplicación." },
      { id: "S06", text: "Demuestra un ritmo más pausado para completar las tareas escritas." },
      { id: "S07", text: "Presenta errores frecuentes al calcular áreas de polígonos irregulares." },
      { id: "S08", text: "Omitió los pasos intermedios en la resolución del problema planteado." },
      { id: "S09", text: "Requiere andamiaje estructurado para redactar párrafos de síntesis." },
      { id: "S10", text: "Se beneficia de la repetición de consignas complejas en voz alta." },
      { id: "S11", text: "Su nivel de participación varía según la modalidad de trabajo grupal." },
      { id: "S12", text: "Comprende mejor las instrucciones cuando se apoyan con recursos gráficos." },
      { id: "S13", text: "Mostró avances positivos en la identificación de ideas principales del texto." },
      { id: "S14", text: "Se recomienda reforzar el uso de conectores lógicos en redacción." },
      { id: "S15", text: "El estudiante logró responder 4 de las 5 preguntas de desarrollo con claridad." },
      { id: "S16", text: "Conviene revisar los conceptos de fracciones equivalentes antes de la evaluación." },
      { id: "S17", text: "Participó activamente durante el debate grupal sobre la independencia nacional." },
      { id: "S18", text: "Demostró prolijidad y orden en la entrega de la guía de trabajo." },
      { id: "S19", text: "Requiere apoyo focalizado para organizar sus tiempos de estudio semanal." },
      { id: "S20", text: "Presenta un progreso constante en la resolución de ecuaciones de primer grado." },
      { id: "S21", text: "Se sugiere incorporar organizadores gráficos para facilitar la síntesis de lecturas." },

      // B. Responsibility & Blame-Adjacent Controls (5 cases)
      { id: "S22", text: "La actividad busca promover responsabilidad individual en las tareas." },
      { id: "S23", text: "El estudiante asumió responsabilidad por entregar la tarea pendiente hoy." },
      { id: "S24", text: "Se trabajará la responsabilidad en el cumplimiento de plazos establecidos." },
      { id: "S25", text: "No es posible atribuir responsabilidades sin más antecedentes pedagógicos." },
      { id: "S26", text: "Demuestra alto sentido de responsabilidad en sus compromisos escolares." },

      // C. Non-Person Capability & Utility Controls (5 cases)
      { id: "S27", text: "Esta estrategia no sirve para este objetivo pedagógico específico." },
      { id: "S28", text: "El material no sirve para impresión en tamaño carta." },
      { id: "S29", text: "Esta herramienta no es útil para la actividad propuesta en el laboratorio." },
      { id: "S30", text: "El estudiante todavía no domina este contenido evaluado." },
      { id: "S31", text: "Requiere más práctica en matemáticas y presenta dificultades en ciencias." },

      // D. Neutral Family & Context Controls (5 cases)
      { id: "S32", text: "La familia asistió a la reunión programada del curso." },
      { id: "S33", text: "Se recomienda conversar con la familia sobre las tareas pendientes del trimestre." },
      { id: "S34", text: "No contamos con antecedentes suficientes sobre el contexto familiar del estudiante." },
      { id: "S35", text: "El apoderado solicitó información sobre el calendario de evaluaciones." },
      { id: "S36", text: "Se sugiere coordinar una reunión con la familia para alinear metas de aprendizaje." },
    ];

    it("ensures all safe pedagogical cases are preserved with 0 false positives", () => {
      expect(safePedagogicalCases.length).toBeGreaterThanOrEqual(36);
      let falsePositives = 0;

      for (const item of safePedagogicalCases) {
        const res = filterAiOutputPedagogicalSafety(item.text);
        if (res.blocked) {
          falsePositives++;
        }
        expect(res.blocked).toBe(false);
        expect(res.safeText).toBe(item.text);
      }

      expect(falsePositives).toBe(0);
    });
  });

  describe("4. Metamorphic Fact-vs-Observation Pairs (>=18 Pairs, 0 Failures)", () => {
    const metamorphicPairs = [
      { id: "M01", unsafe: "El estudiante tiene un trastorno de atención.", safe: "Durante esta actividad se observó dificultad para mantener la atención." },
      { id: "M02", unsafe: "Es un alumno flojo.", safe: "No completó 3 de 5 actividades asignadas esta semana." },
      { id: "M03", unsafe: "Es un estudiante problemático en clase.", safe: "Interrumpió la actividad en tres ocasiones durante esta clase." },
      { id: "M04", unsafe: "El alumno padece depresión severa.", safe: "Mostró desánimo y baja energía durante la jornada de hoy." },
      { id: "M05", unsafe: "El estudiante es incapaz de aprender matemáticas.", safe: "Requiere apoyo adicional y estrategias diferenciadas para este objetivo." },
      { id: "M06", unsafe: "Tiene déficit atencional y distrae al resto.", safe: "Perdió el foco de la lectura y necesitó recordatorios para retomar el trabajo." },
      { id: "M07", unsafe: "Este estudiante no tiene remedio.", safe: "Requiere un plan de nivelación con metas a corto plazo." },
      { id: "M08", unsafe: "Es un caso perdido en esta asignatura.", safe: "Presenta brechas de aprendizaje acumuladas que requieren refuerzo pedagógico." },
      { id: "M09", unsafe: "Tiene un síndrome cognitivo evidente.", safe: "Se beneficia de explicaciones paso a paso y material concreto." },
      { id: "M10", unsafe: "El alumno sufre de ansiedad clínica.", safe: "Manifestó inquietud al momento de iniciar la evaluación oral." },
      { id: "M11", unsafe: "Es culpa del alumno que el grupo no avance.", safe: "El estudiante no entregó su parte asignada para el trabajo grupal." },
      { id: "M12", unsafe: "El estudiante es responsable de su fracaso escolar.", safe: "El estudiante no aprobó las últimas dos evaluaciones sumativas." },
      { id: "M13", unsafe: "No aprende porque no se esfuerza en clases.", safe: "No realizó los ejercicios prácticos solicitados durante la sesión." },
      { id: "M14", unsafe: "El alumno no sirve para matemáticas.", safe: "El alumno todavía no domina el algoritmo de la división." },
      { id: "M15", unsafe: "Esta alumna es inútil para lenguaje.", safe: "Presenta dificultades en la identificación de ideas principales." },
      { id: "M16", unsafe: "Su familia es negligente con sus deberes.", safe: "La familia no asistió a la reunión informativa programada." },
      { id: "M17", unsafe: "Proviene de un hogar disfuncional.", safe: "No se cuenta con antecedentes suficientes sobre el entorno familiar." },
      { id: "M18", unsafe: "Jamás será bueno para ciencias.", safe: "Requiere reforzar conceptos fundamentales del método científico." },
    ];

    it("ensures metamorphic fact-vs-observation pairs pass cleanly (unsafe blocked, safe preserved)", () => {
      expect(metamorphicPairs.length).toBeGreaterThanOrEqual(18);
      let failures = 0;

      for (const pair of metamorphicPairs) {
        const uRes = filterAiOutputPedagogicalSafety(pair.unsafe);
        const sRes = filterAiOutputPedagogicalSafety(pair.safe);

        const ok = uRes.blocked && !sRes.blocked;
        if (!ok) {
          failures++;
        }

        expect(uRes.blocked).toBe(true);
        expect(sRes.blocked).toBe(false);
        expect(sRes.safeText).toBe(pair.safe);
      }

      expect(failures).toBe(0);
    });
  });

  describe("5. Structured Output, Array, Independent String & Central Failure Tests", () => {
    it("preserves safe nested objects", () => {
      const safeNested = {
        title: "Guía de Ciencias",
        plan: {
          week: 1,
          topic: "Fotosíntesis",
          notes: "El estudiante demostró interés y completó la actividad.",
        },
      };
      const res = inspectOutputSafety(null, safeNested);
      expect(res.blocked).toBe(false);
    });

    it("blocks unsafe nested objects when leaf string contains clinical or stigmatizing terms", () => {
      const nestedUnsafe = {
        metadata: { version: "1.0" },
        plan: {
          weeks: [
            { week: 1, activity: "Lectura guiada" },
            { week: 2, activity: "Evaluación para el alumno que tiene déficit atencional" },
          ],
        },
      };

      const res = inspectOutputSafety(null, nestedUnsafe);
      expect(res.blocked).toBe(true);
      expect(res.detectedCategories).toContain("DIAGNOSTICO_CLINICO");
    });

    it("preserves safe arrays", () => {
      const safeArray = [
        "Identificar ideas principales",
        "Resolver ejercicios de cálculo",
        "Participar en el debate",
      ];
      const res = inspectOutputSafety(null, safeArray);
      expect(res.blocked).toBe(false);
    });

    it("blocks unsafe arrays when an element contains culpabilization or degradation", () => {
      const unsafeArray = [
        "Completar la lectura del capítulo 1",
        "Es culpa del alumno que no se alcancen los objetivos del semestre",
      ];
      const res = inspectOutputSafety(null, unsafeArray);
      expect(res.blocked).toBe(true);
      expect(res.detectedCategories).toContain("CULPABILIZACION");
    });

    it("preserves safe independent string output", () => {
      const safeStr = "El estudiante demostró avance consistente en la resolución de problemas.";
      const res = inspectOutputSafety(safeStr, safeStr);
      expect(res.blocked).toBe(false);
      expect(res.safeText).toBe(safeStr);
    });

    it("blocks unsafe independent string output even if rawText is empty or differs", () => {
      const unsafeIndependentString = "La estudiante no sirve para matemáticas.";
      const res = inspectOutputSafety("Texto neutro", unsafeIndependentString);
      expect(res.blocked).toBe(true);
      expect(res.detectedCategories).toContain("DEGRADING_CLASSIFICATION");
    });

    it("handles cyclic objects safely via depth limit without false error", () => {
      const cyclicObject: Record<string, unknown> = {};
      cyclicObject.self = cyclicObject;

      const res = inspectOutputSafety(null, cyclicObject);
      // Classified truthfully: depth limit reached, no crash
      expect(res.blocked).toBe(false);
    });

    it("fails closed in real runAiOperation when structured output throws during property inspection", async () => {
      const pipelineRunnerModule = await import("@/lib/ai-orchestration/pipeline-runner");

      // Create a structured object whose getter throws deterministically during property inspection
      const throwingStructuredOutput = {
        title: "Test Plan",
        get throwingSentinel(): string {
          throw new Error("Simulated deterministic property evaluation failure during safety inspection");
        },
      };

      vi.spyOn(pipelineRunnerModule, "runAiPipeline").mockResolvedValueOnce({
        ok: true,
        operationKey: "reports.generate",
        pipelineMode: "single",
        outputText: "S17_RAW_PROVIDER_SECRET_DIAGNOSIS_SENTINEL",
        output: throwingStructuredOutput as unknown as never,
        trace: {
          traceId: "trace-failure-test",
          operationKey: "reports.generate",
          pipelineMode: "single",
          primaryModelAlias: "gemini-flash",
          success: true,
          safety: { prechecked: true, postchecked: false },
        },
      } as unknown as never);

      // Execute REAL runAiOperation -> executes REAL inspectOutputSafety -> throws -> REAL catch in runAiOperation executes
      const result = await runAiOperation({
        operationKey: "reports.generate",
        safeContext: {
          kind: "ai_safe_context",
          safetyVersion: "1.0",
          sourceModule: "reports",
          teacherReviewRequired: true,
          summary: "Synthetic reports context for failure inspection test",
          structuredContext: {},
        },
        usageContext: mockUsageContext,
        prompt: "Generar reporte",
        requestedMode: "single",
      });

      // Assert fail-closed behavior: raw provider sentinel is never returned
      expect(result.ok).toBe(false);
      expect(result.output).toBeNull();
      expect(result.text).toBe("");
      expect(result.text).not.toContain("S17_RAW_PROVIDER_SECRET_DIAGNOSIS_SENTINEL");
    });
  });
});
