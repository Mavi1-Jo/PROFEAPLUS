import { Annotation } from "@langchain/langgraph";

export interface RubricCriteria {
  name: string;
  description: string;
  maxPoints: number;
}

export interface FileData {
  base64: string;
  type: string;
}

export interface EvaluationResult {
  suggested_grade: string;
  justification: string;
  strengths: string[];
  improvements: string[];
  feedback_for_student: string;
}

export const GradingStateAnnotation = Annotation.Root({
  title: Annotation<string>({
    reducer: (x, y) => y ?? x,
    default: () => "Evaluación",
  }),
  rubricCriteria: Annotation<RubricCriteria[]>({
    reducer: (x, y) => y ?? x,
    default: () => [],
  }),
  studentResponse: Annotation<string>({
    reducer: (x, y) => y ?? x,
    default: () => "",
  }),
  files: Annotation<FileData[]>({
    reducer: (x, y) => y ?? x,
    default: () => [],
  }),
  
  // Borrador iterativo
  draftEvaluation: Annotation<EvaluationResult>({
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
