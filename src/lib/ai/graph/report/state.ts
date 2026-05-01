import { Annotation } from "@langchain/langgraph";

export interface ReportResult {
  body: string;
}

export const ReportStateAnnotation = Annotation.Root({
  // Inputs del usuario
  docType: Annotation<string>({
    reducer: (x, y) => y ?? x,
    default: () => "informe_semestral",
  }),
  context: Annotation<string>({
    reducer: (x, y) => y ?? x,
    default: () => "",
  }),

  // Datos enriquecidos (fetched desde Supabase antes de invocar el grafo)
  docTypeLabel: Annotation<string>({
    reducer: (x, y) => y ?? x,
    default: () => "Informe general",
  }),
  courseName: Annotation<string>({
    reducer: (x, y) => y ?? x,
    default: () => "",
  }),
  courseLevel: Annotation<string>({
    reducer: (x, y) => y ?? x,
    default: () => "",
  }),
  studentInfo: Annotation<string>({
    reducer: (x, y) => y ?? x,
    default: () => "",
  }),
  styleInstructions: Annotation<string>({
    reducer: (x, y) => y ?? x,
    default: () => "",
  }),

  // Borrador iterativo
  draftReport: Annotation<ReportResult>({
    reducer: (x, y) => y ?? x,
  }),

  // Feedback interno de los agentes
  revisorStatus: Annotation<"BIEN" | "MAL" | null>({
    reducer: (x, y) => y ?? x,
    default: () => null,
  }),
  revisorFeedback: Annotation<string>({
    reducer: (x, y) => y ?? x,
    default: () => "",
  }),

  // Feedback del usuario (Profesor)
  humanFeedback: Annotation<string>({
    reducer: (x, y) => y ?? x,
    default: () => "",
  }),

  // Contador de iteraciones para prevenir bucles infinitos
  iterationCount: Annotation<number>({
    reducer: (x, y) => y ?? x,
    default: () => 0,
  }),
});
