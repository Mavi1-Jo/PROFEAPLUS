import type { TestPrepDocumentStatus, TestPrepSourceType } from "@/app/actions/test-prep";

const STATUS_LABELS: Record<TestPrepDocumentStatus, string> = {
  draft: "Borrador",
  blueprint_ready: "Estructura lista",
  generated: "Generado",
  reviewed: "Revisado",
  published: "Publicado",
  archived: "Archivado",
};

const STATUS_COLORS: Record<TestPrepDocumentStatus, string> = {
  draft: "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400",
  blueprint_ready: "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300",
  generated: "bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300",
  reviewed: "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300",
  published: "bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300",
  archived: "bg-gray-100 text-gray-400 dark:bg-gray-800 dark:text-gray-500",
};

export const SOURCE_LABELS: Record<TestPrepSourceType | string, string> = {
  manual: "Manual",
  monthly_plan: "Planificación mensual",
  reinforcement: "Apoyo a estudiantes",
  evaluation: "Evaluación",
};

export const DIFFICULTY_LABELS: Record<string, string> = {
  easy: "Fácil",
  mixed: "Mixta",
  hard: "Difícil",
};

export const DIFFICULTY_COLORS: Record<string, string> = {
  easy: "bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300",
  mixed: "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300",
  hard: "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300",
};

export const QUESTION_TYPE_LABELS: Record<string, string> = {
  alternatives: "Alternativas",
  true_false: "Verdadero o falso",
  matching: "Términos pareados",
  fill_blank: "Completar oraciones",
  short_answer: "Desarrollo breve",
  long_answer: "Desarrollo largo",
  problem_solving: "Resolución de problemas",
  calculation: "Cálculo matemático",
  reading_comprehension: "Comprensión lectora",
  case_analysis: "Análisis de caso",
  mixed: "Mixto",
};

interface TestPrepStatusBadgeProps {
  status: TestPrepDocumentStatus;
}

export function TestPrepStatusBadge({ status }: TestPrepStatusBadgeProps) {
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${
        STATUS_COLORS[status] ?? STATUS_COLORS.draft
      }`}
    >
      {STATUS_LABELS[status] ?? status}
    </span>
  );
}
