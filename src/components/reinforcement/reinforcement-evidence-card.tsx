"use client";

import { AlertTriangle, ListTodo, BookOpen, Info } from "lucide-react";

interface Alert {
  id: string;
  alert_type: string;
  severity: string;
  title: string;
  description?: string | null;
  created_at: string;
}

interface Task {
  id: string;
  title: string;
  priority: string;
  status: string;
  due_date?: string | null;
  created_at: string;
}

interface GradebookEntry {
  id: string;
  grade_numeric?: number | null;
  grade_text?: string | null;
  status: string;
  created_at: string;
  evaluations?: { id: string; title: string } | null;
}

interface EvidenceSummary {
  openAlerts: number;
  openTasks: number;
  lowGrades: number;
  pendingGrades: number;
  absences: number;
}

interface ReinforcementEvidenceCardProps {
  alerts: Alert[];
  tasks: Task[];
  gradebook: GradebookEntry[];
  summary?: EvidenceSummary;
}

const SEVERITY_COLORS: Record<string, string> = {
  critical: "text-red-600",
  warning: "text-amber-600",
  info: "text-blue-600",
};

const PRIORITY_COLORS: Record<string, string> = {
  urgent: "text-red-600",
  high: "text-orange-600",
  medium: "text-amber-600",
  low: "text-gray-500",
};

export function ReinforcementEvidenceCard({
  alerts,
  tasks,
  gradebook,
  summary,
}: ReinforcementEvidenceCardProps) {
  const hasData = alerts.length > 0 || tasks.length > 0 || gradebook.length > 0;

  const s = summary ?? {
    openAlerts: alerts.length,
    openTasks: tasks.length,
    lowGrades: gradebook.filter((g) => g.grade_numeric != null && g.grade_numeric < 4).length,
    pendingGrades: gradebook.filter((g) => g.grade_numeric == null && !g.grade_text).length,
    absences: alerts.filter((a) => a.alert_type === "student_absent").length,
  };

  if (!hasData) {
    return (
      <div className="border rounded-lg bg-card p-4 flex items-start gap-3 text-sm">
        <Info className="w-4 h-4 text-muted-foreground shrink-0 mt-0.5" />
        <p className="text-muted-foreground text-xs">
          Aún no hay evidencia suficiente. Puedes generar una sugerencia manual o crear evaluaciones y alertas primero.
        </p>
      </div>
    );
  }

  return (
    <div className="border rounded-lg bg-card p-4 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-foreground">Evidencia disponible</h3>
        <div className="flex gap-3 text-xs text-muted-foreground">
          {s.openAlerts > 0 && (
            <span className="text-amber-600 font-medium">{s.openAlerts} alerta{s.openAlerts !== 1 ? "s" : ""}</span>
          )}
          {s.openTasks > 0 && (
            <span className="text-blue-600 font-medium">{s.openTasks} pendiente{s.openTasks !== 1 ? "s" : ""}</span>
          )}
          {s.lowGrades > 0 && (
            <span className="text-red-600 font-medium">{s.lowGrades} nota{s.lowGrades !== 1 ? "s" : ""} baja{s.lowGrades !== 1 ? "s" : ""}</span>
          )}
          {s.absences > 0 && (
            <span className="text-orange-600 font-medium">{s.absences} ausencia{s.absences !== 1 ? "s" : ""}</span>
          )}
        </div>
      </div>

      {alerts.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-medium text-muted-foreground flex items-center gap-1">
            <AlertTriangle className="w-3 h-3" /> Alertas abiertas ({alerts.length})
          </p>
          <ul className="space-y-1">
            {alerts.map((a) => (
              <li key={a.id} className="flex items-start gap-2 text-xs">
                <span className={`font-medium shrink-0 ${SEVERITY_COLORS[a.severity] ?? "text-muted-foreground"}`}>
                  {a.severity === "critical" ? "●" : "○"}
                </span>
                <span className="text-foreground">{a.title}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {tasks.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-medium text-muted-foreground flex items-center gap-1">
            <ListTodo className="w-3 h-3" /> Pendientes ({tasks.length})
          </p>
          <ul className="space-y-1">
            {tasks.map((t) => (
              <li key={t.id} className="flex items-start gap-2 text-xs">
                <span className={`font-medium shrink-0 ${PRIORITY_COLORS[t.priority] ?? "text-muted-foreground"}`}>
                  {t.priority === "urgent" ? "!" : "·"}
                </span>
                <span className="text-foreground">{t.title}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {gradebook.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-medium text-muted-foreground flex items-center gap-1">
            <BookOpen className="w-3 h-3" /> Historial de notas ({gradebook.length})
          </p>
          <ul className="space-y-1">
            {gradebook.map((g) => {
              const evaluation = g.evaluations as { title: string } | null;
              return (
                <li key={g.id} className="text-xs flex items-center gap-2">
                  <span className="text-foreground">{evaluation?.title ?? "Evaluación"}</span>
                  {g.grade_numeric != null && (
                    <span className={`font-semibold ${g.grade_numeric < 4 ? "text-red-600" : "text-green-600"}`}>
                      {g.grade_numeric.toFixed(1)}
                    </span>
                  )}
                  {g.grade_text && g.grade_numeric == null && (
                    <span className="text-muted-foreground">{g.grade_text}</span>
                  )}
                  {g.grade_numeric == null && !g.grade_text && (
                    <span className="text-amber-600 text-[10px]">sin nota</span>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
