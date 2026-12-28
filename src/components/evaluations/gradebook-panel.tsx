"use client";
import { getFriendlyAiErrorMessage } from '@/lib/ai-error-messages';


import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Loader2, RefreshCw, Save } from "lucide-react";
import {
  syncEvaluationSubmissions,
  updateSubmission,
  upsertGradebookEntry,
} from "@/app/actions/gradebook";
import { useAuth } from "@/hooks/use-auth";
import { AuthRequiredDialog } from "@/components/auth/auth-required-dialog";
import { isAuthError } from "@/lib/auth-errors";
import { AI_TRUNCATION_MARKER, hasStorageLimitNotice } from "@/lib/data-limits";

interface Student {
  id: string;
  first_name: string;
  last_name: string | null;
}

interface EvalStudent {
  id: string;
  student_id: string;
  attendance_status: string;
  submission_status: string;
  grading_status: string;
}

interface Submission {
  id: string;
  evaluation_student_id: string;
  submission_status: string;
  evidence_text: string | null;
  teacher_feedback: string | null;
  grade_numeric: number | null;
  grade_text: string | null;
  metadata?: Record<string, unknown> | null;
}

interface GradebookEntry {
  id: string;
  evaluation_student_id: string;
  grade_numeric: number | null;
  grade_text: string | null;
  weight: number;
  status: string;
  teacher_feedback: string | null;
  metadata?: Record<string, unknown> | null;
}

export interface GradebookRow {
  evaluationStudent: EvalStudent;
  student: Student | null;
  submission: Submission | null;
  gradebookEntry: GradebookEntry | null;
}

interface GradebookPanelProps {
  evaluationId: string;
  courseId: string;
  rows: GradebookRow[];
  synced: boolean;
}

const SUBMISSION_OPTIONS = [
  { value: "pending", label: "Pendiente" },
  { value: "submitted", label: "Entregada" },
  { value: "missing", label: "No entregó" },
  { value: "excused", label: "Justificada" },
  { value: "late", label: "Atrasada" },
];

const GRADEBOOK_OPTIONS = [
  { value: "draft", label: "Borrador" },
  { value: "pending_review", label: "En revisión" },
  { value: "published", label: "Publicada" },
  { value: "exempted", label: "Eximido" },
  { value: "absent", label: "Ausente" },
];

const ATTENDANCE_LABELS: Record<string, string> = {
  expected: "Esperado",
  present: "Presente",
  absent: "Ausente",
  justified: "Justificado",
  exempted: "Eximido",
  late: "Atrasado",
};

interface RowState {
  submissionStatus: string;
  evidenceText: string;
  gradeNumeric: string;
  gradeText: string;
  teacherFeedback: string;
  gradebookStatus: string;
  saving: boolean;
}

function buildInitialState(row: GradebookRow): RowState {
  // PROFEA-280: el libro de notas es la nota oficial (la importación por lote escribe solo ahí).
  // La nota de la entrega solo se muestra si el libro no tiene ninguna y el alumno sí rindió.
  const entry = row.gradebookEntry;
  const noGrade = entry?.status === "absent" || entry?.status === "exempted";
  const hasEntryGrade = entry?.grade_numeric != null || Boolean(entry?.grade_text);
  const source = hasEntryGrade ? entry : noGrade ? null : row.submission;
  return {
    submissionStatus: row.submission?.submission_status ?? row.evaluationStudent.submission_status ?? "pending",
    evidenceText: row.submission?.evidence_text ?? "",
    gradeNumeric: source?.grade_numeric != null ? String(source.grade_numeric) : "",
    gradeText: source?.grade_text ?? "",
    teacherFeedback: row.submission?.teacher_feedback ?? row.gradebookEntry?.teacher_feedback ?? "",
    gradebookStatus: row.gradebookEntry?.status ?? "draft",
    saving: false,
  };
}

export function GradebookPanel({
  evaluationId,
  courseId,
  rows,
  synced,
}: GradebookPanelProps) {
  const router = useRouter();
  const { isAuthenticated, isLoading } = useAuth();
  const [authDialogOpen, setAuthDialogOpen] = useState(false);
  const [syncing, setSyncing] = useState(false);

  function requireAuth(): boolean {
    if (isLoading) {
      toast.info("Verificando sesión. Intenta nuevamente en un momento.");
      return false;
    }
    if (!isAuthenticated) {
      setAuthDialogOpen(true);
      return false;
    }
    return true;
  }
  const [rowStates, setRowStates] = useState<Record<string, RowState>>(() => {
    const initial: Record<string, RowState> = {};
    for (const row of rows) {
      initial[row.evaluationStudent.id] = buildInitialState(row);
    }
    return initial;
  });

  // Al llegar datos nuevos (importar, sincronizar) se recargan solo las filas que cambiaron,
  // para no perder lo que el docente está escribiendo en las demás.
  const [loadedRows, setLoadedRows] = useState(rows);
  if (rows !== loadedRows) {
    setLoadedRows(rows);
    setRowStates((prev) => {
      const next: Record<string, RowState> = {};
      for (const row of rows) {
        const id = row.evaluationStudent.id;
        const before = loadedRows.find((r) => r.evaluationStudent.id === id);
        const fresh = buildInitialState(row);
        const unchanged = before && JSON.stringify(buildInitialState(before)) === JSON.stringify(fresh);
        next[id] = unchanged && prev[id] ? prev[id] : fresh;
      }
      return next;
    });
  }

  function updateRowField(
    evalStudentId: string,
    field: keyof Omit<RowState, "saving">,
    value: string
  ) {
    setRowStates((prev) => ({
      ...prev,
      [evalStudentId]: { ...prev[evalStudentId], [field]: value },
    }));
  }

  async function handleSync() {
    if (!requireAuth()) return;
    setSyncing(true);
    try {
      const result = await syncEvaluationSubmissions(evaluationId);
      toast.success(
        `Sincronizado: ${result.subsCreated} entregas y ${result.entriesCreated} notas creadas`
      );
      router.refresh();
    } catch (err) {
      if (isAuthError(err)) {
        setAuthDialogOpen(true);
        return;
      }
      toast.error(getFriendlyAiErrorMessage(err));
    } finally {
      setSyncing(false);
    }
  }

  async function handleSaveRow(row: GradebookRow) {
    if (!requireAuth()) return;
    const esId = row.evaluationStudent.id;
    const state = rowStates[esId];
    if (!state || !row.submission || !row.gradebookEntry) {
      toast.error("Sincroniza primero para poder guardar");
      return;
    }

    setRowStates((prev) => ({
      ...prev,
      [esId]: { ...prev[esId], saving: true },
    }));

    try {
      const gradeNum = state.gradeNumeric !== "" ? parseFloat(state.gradeNumeric) : null;

      await updateSubmission({
        submissionId: row.submission.id,
        evaluationId,
        evaluationStudentId: esId,
        submissionStatus: state.submissionStatus,
        evidenceText: state.evidenceText || null,
        teacherFeedback: state.teacherFeedback || null,
        gradeNumeric: gradeNum,
        gradeText: state.gradeText || null,
      });

      await upsertGradebookEntry({
        evaluationStudentId: esId,
        evaluationId,
        courseId,
        studentId: row.evaluationStudent.student_id,
        submissionId: row.submission.id,
        gradeNumeric: gradeNum,
        gradeText: state.gradeText || null,
        status: state.gradebookStatus,
        teacherFeedback: state.teacherFeedback || null,
      });

      toast.success("Guardado");
      router.refresh();
    } catch (err) {
      if (isAuthError(err)) {
        setAuthDialogOpen(true);
        return;
      }
      toast.error(getFriendlyAiErrorMessage(err));
    } finally {
      setRowStates((prev) => ({
        ...prev,
        [esId]: { ...prev[esId], saving: false },
      }));
    }
  }

  return (
    <>
      <AuthRequiredDialog open={authDialogOpen} onOpenChange={setAuthDialogOpen} featureName="registrar notas" />
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm text-muted-foreground">
            {synced
              ? "Entregas y libro de notas sincronizados."
              : "Sincroniza para crear los registros por alumno."}
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="gap-1.5 text-xs"
          onClick={handleSync}
          disabled={syncing}
        >
          {syncing ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <RefreshCw className="w-3.5 h-3.5" />
          )}
          Sincronizar entregas y notas
        </Button>
      </div>

      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground text-center py-6">
          No hay estudiantes en la nómina del curso.
        </p>
      ) : (
        <div className="relative">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border">
                <th className="text-left py-2 px-2 font-semibold text-muted-foreground text-xs">Alumno</th>
                <th className="text-left py-2 px-2 font-semibold text-muted-foreground text-xs">Asistencia</th>
                <th className="text-left py-2 px-2 font-semibold text-muted-foreground text-xs">Entrega</th>
                <th className="text-left py-2 px-2 font-semibold text-muted-foreground text-xs">Evidencia</th>
                <th className="text-left py-2 px-2 font-semibold text-muted-foreground text-xs">Nota N°</th>
                <th className="text-left py-2 px-2 font-semibold text-muted-foreground text-xs">Nota texto</th>
                <th className="text-left py-2 px-2 font-semibold text-muted-foreground text-xs">Feedback</th>
                <th className="text-left py-2 px-2 font-semibold text-muted-foreground text-xs">Libro</th>
                <th className="py-2 px-2"></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const esId = row.evaluationStudent.id;
                const state = rowStates[esId];
                const studentName = row.student
                  ? `${row.student.first_name}${row.student.last_name ? ` ${row.student.last_name}` : ""}`
                  : "—";
                const hasSub = !!row.submission;

                return (
                  <tr
                    key={esId}
                    className="border-b border-border/50 hover:bg-muted/20 transition-colors"
                  >
                    <td className="py-2 px-2 font-medium text-xs">{studentName}</td>
                    <td className="py-2 px-2 text-xs text-muted-foreground">
                      {ATTENDANCE_LABELS[row.evaluationStudent.attendance_status] ??
                        row.evaluationStudent.attendance_status}
                    </td>
                    <td className="py-2 px-2">
                      {hasSub ? (
                        <Select
                          items={SUBMISSION_OPTIONS}
                          value={state?.submissionStatus ?? "pending"}
                          onValueChange={(v) => { if (v) updateRowField(esId, "submissionStatus", v); }}
                        >
                          <SelectTrigger className="w-28 h-7 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {SUBMISSION_OPTIONS.map((o) => (
                              <SelectItem key={o.value} value={o.value} className="text-xs">
                                {o.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </td>
                    <td className="py-2 px-2">
                      {hasSub ? (
                        <Input
                          className="h-7 text-xs w-32"
                          placeholder="Observación"
                          value={state?.evidenceText ?? ""}
                          onChange={(e) => updateRowField(esId, "evidenceText", e.target.value)}
                        />
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </td>
                    <td className="py-2 px-2">
                      {hasSub ? (
                        <Input
                          className="h-7 text-xs w-20"
                          placeholder="6.5"
                          type="number"
                          min="1"
                          max="7"
                          step="0.1"
                          value={state?.gradeNumeric ?? ""}
                          onChange={(e) => updateRowField(esId, "gradeNumeric", e.target.value)}
                        />
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </td>
                    <td className="py-2 px-2">
                      {hasSub ? (
                        <Input
                          className="h-7 text-xs w-20"
                          placeholder="MB"
                          value={state?.gradeText ?? ""}
                          onChange={(e) => updateRowField(esId, "gradeText", e.target.value)}
                        />
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </td>
                    <td className="py-2 px-2">
                      {hasSub ? (
                        <div className="flex flex-col gap-0.5">
                          <Textarea
                            className="text-xs w-40 min-h-0 h-7 resize-none py-1"
                            placeholder="Feedback..."
                            value={state?.teacherFeedback ?? ""}
                            onChange={(e) => updateRowField(esId, "teacherFeedback", e.target.value)}
                          />
                          {(row.submission?.teacher_feedback?.includes(AI_TRUNCATION_MARKER) ||
                            hasStorageLimitNotice(row.submission?.metadata) ||
                            hasStorageLimitNotice(row.gradebookEntry?.metadata)) && (
                            <span className="text-xs text-amber-600">⚠ Acortado por IA</span>
                          )}
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </td>
                    <td className="py-2 px-2">
                      {hasSub ? (
                        <Select
                          items={GRADEBOOK_OPTIONS}
                          value={state?.gradebookStatus ?? "draft"}
                          onValueChange={(v) => { if (v) updateRowField(esId, "gradebookStatus", v); }}
                        >
                          <SelectTrigger className="w-28 h-7 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {GRADEBOOK_OPTIONS.map((o) => (
                              <SelectItem key={o.value} value={o.value} className="text-xs">
                                {o.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </td>
                    <td className="py-2 px-2">
                      {hasSub && (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="h-7 px-2 text-xs gap-1"
                          disabled={state?.saving}
                          onClick={() => handleSaveRow(row)}
                        >
                          {state?.saving ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <Save className="w-3 h-3" />
                          )}
                          Guardar
                        </Button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {/* Subtle mobile scroll cue (UX-007) */}
        <div className="pointer-events-none absolute right-0 top-0 bottom-6 w-8 bg-gradient-to-l from-background/90 to-transparent sm:hidden" />
        <p className="text-2xs text-muted-foreground sm:hidden flex items-center justify-end gap-1 mt-1 pr-1">
          <span>Desliza horizontalmente para ver todas las columnas →</span>
        </p>
      </div>
      )}
    </div>
    </>
  );
}
