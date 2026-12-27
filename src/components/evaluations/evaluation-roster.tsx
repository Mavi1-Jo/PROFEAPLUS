"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { updateEvaluationStudentStatus } from "@/app/actions/evaluations";
import { useAuth } from "@/hooks/use-auth";
import { AuthRequiredDialog } from "@/components/auth/auth-required-dialog";
import { isAuthError } from "@/lib/auth-errors";

interface RosterStudent {
  id: string;
  first_name: string;
  last_name: string | null;
}

interface RosterRow {
  id: string;
  student_id: string;
  attendance_status: string;
  submission_status: string;
  grading_status: string;
  makeup_date: string | null;
  students: RosterStudent | null;
}

interface EvaluationRosterProps {
  evaluationId: string;
  roster: RosterRow[];
}

const ATTENDANCE_OPTIONS = [
  { value: "expected", label: "Esperado" },
  { value: "present", label: "Presente" },
  { value: "absent", label: "Ausente" },
  { value: "justified", label: "Justificado" },
  { value: "exempted", label: "Eximido" },
  { value: "late", label: "Atrasado" },
];

const ATTENDANCE_COLORS: Record<string, string> = {
  expected: "text-muted-foreground",
  present: "text-green-600",
  absent: "text-red-600",
  justified: "text-blue-600",
  exempted: "text-purple-600",
  late: "text-amber-600",
};

const GRADING_LABELS: Record<string, string> = {
  not_started: "Sin iniciar",
  in_review: "En revisión",
  needs_teacher_approval: "Pendiente aprobación",
  graded: "Corregido",
};

const SUBMISSION_LABELS: Record<string, string> = {
  pending: "Pendiente",
  submitted: "Entregada",
  missing: "Faltante",
  excused: "Justificada",
};

export function EvaluationRoster({ evaluationId, roster }: EvaluationRosterProps) {
  const router = useRouter();
  const { isAuthenticated, isLoading } = useAuth();
  const [authDialogOpen, setAuthDialogOpen] = useState(false);
  const [updating, setUpdating] = useState<string | null>(null);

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

  async function handleAttendanceChange(evalStudentId: string, newStatus: string) {
    if (!requireAuth()) return;
    setUpdating(evalStudentId);
    try {
      await updateEvaluationStudentStatus({
        evaluationStudentId: evalStudentId,
        evaluationId,
        attendanceStatus: newStatus,
      });
      toast.success("Estado actualizado");
      router.refresh();
    } catch (err) {
      if (isAuthError(err)) {
        setAuthDialogOpen(true);
        return;
      }
      const msg = err instanceof Error ? err.message : "Error al actualizar";
      toast.error(msg);
    } finally {
      setUpdating(null);
    }
  }

  if (roster.length === 0) {
    return (
      <p className="text-sm text-muted-foreground text-center py-8">
        No hay estudiantes en la nómina. El curso no tenía estudiantes al crear la
        evaluación. Usa &quot;Sincronizar nómina&quot; si agregaste estudiantes
        después.
      </p>
    );
  }

  return (
    <>
      <AuthRequiredDialog open={authDialogOpen} onOpenChange={setAuthDialogOpen} featureName="actualizar asistencia" />
    <div className="relative">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border">
            <th className="text-left py-3 px-2 font-semibold text-muted-foreground">
              Alumno
            </th>
            <th className="text-left py-3 px-2 font-semibold text-muted-foreground">
              Asistencia
            </th>
            <th className="text-left py-3 px-2 font-semibold text-muted-foreground">
              Entrega
            </th>
            <th className="text-left py-3 px-2 font-semibold text-muted-foreground">
              Corrección
            </th>
          </tr>
        </thead>
        <tbody>
          {roster.map((row) => {
            const studentName = row.students
              ? `${row.students.first_name}${
                  row.students.last_name ? ` ${row.students.last_name}` : ""
                }`
              : "—";
            return (
              <tr
                key={row.id}
                className="border-b border-border/50 hover:bg-muted/30 transition-colors"
              >
                <td className="py-3 px-2 font-medium">{studentName}</td>
                <td className="py-3 px-2">
                  <Select
                    items={ATTENDANCE_OPTIONS}
                    value={row.attendance_status}
                    onValueChange={(v) => { if (v) handleAttendanceChange(row.id, v); }}
                    disabled={updating === row.id}
                  >
                    <SelectTrigger
                      className={`w-36 h-8 text-xs ${
                        ATTENDANCE_COLORS[row.attendance_status] ?? ""
                      }`}
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {ATTENDANCE_OPTIONS.map((opt) => (
                        <SelectItem
                          key={opt.value}
                          value={opt.value}
                          className="text-xs"
                        >
                          {opt.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </td>
                <td className="py-3 px-2">
                  <span className="text-muted-foreground text-xs">
                    {SUBMISSION_LABELS[row.submission_status] ??
                      row.submission_status}
                  </span>
                </td>
                <td className="py-3 px-2">
                  <span className="text-muted-foreground text-xs">
                    {GRADING_LABELS[row.grading_status] ?? row.grading_status}
                  </span>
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
  </>
  );
}
