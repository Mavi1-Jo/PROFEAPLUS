import { CheckCircle2, AlertTriangle, ArrowRight } from "lucide-react";
import { demoStudents } from "@/lib/demo/profea-demo-data";

const studentInsights = [
  {
    student: demoStudents[0],
    fortalezas: ["Lectura fluida", "Buena asistencia (92%)", "Comprensión literal sólida"],
    necesidades: ["Comprensión inferencial", "Expresión escrita extendida"],
    accion: "Actividades de predicción e inferencia en textos narrativos.",
    severity: "low",
  },
  {
    student: demoStudents[1],
    fortalezas: ["Participación oral activa", "Interés en temas de ciencias"],
    necesidades: ["Asistencia irregular (78%)", "Continuidad de aprendizaje en riesgo"],
    accion: "Contactar apoderado. Plan de recuperación para Unidad 2.",
    severity: "high",
  },
  {
    student: demoStudents[3],
    fortalezas: ["Esfuerzo consistente", "Mejora progresiva"],
    necesidades: ["Escritura a nivel esperado", "Vocabulario ortográfico"],
    accion: "Plan de reforzamiento activo. 3 sesiones planificadas.",
    severity: "medium",
  },
];

function SeverityBadge({ severity }: { severity: string }) {
  const map: Record<string, { label: string; color: string }> = {
    low: { label: "Al día", color: "text-green-700 bg-green-50 border-green-200 dark:text-green-400 dark:bg-green-950/30 dark:border-green-800" },
    medium: { label: "Seguimiento", color: "text-amber-700 bg-amber-50 border-amber-200 dark:text-amber-400 dark:bg-amber-950/30 dark:border-amber-800" },
    high: { label: "Prioritario", color: "text-red-700 bg-red-50 border-red-200 dark:text-red-400 dark:bg-red-950/30 dark:border-red-800" },
  };
  const cfg = map[severity];
  return (
    <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded border ${cfg.color}`}>
      {cfg.label}
    </span>
  );
}

export function DemoStudentInsightCard() {
  return (
    <div className="space-y-4">
      {studentInsights.map(({ student, fortalezas, necesidades, accion, severity }) => (
        <div key={student.id} className="rounded-xl border border-white/20 dark:border-white/10 bg-card/60 backdrop-blur-md p-4 space-y-3 hover:-translate-y-1 hover:shadow-lg transition-all duration-300">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div>
              <p className="text-sm font-semibold text-foreground">{student.displayName}</p>
              <p className="text-xs text-muted-foreground">
                Nota: {student.grade} · Asistencia: {student.attendance}%
              </p>
            </div>
            <SeverityBadge severity={severity} />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <p className="text-[11px] font-semibold text-green-700 dark:text-green-400 mb-1 flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3" /> Fortalezas
              </p>
              <ul className="space-y-0.5">
                {fortalezas.map((f) => (
                  <li key={f} className="text-xs text-muted-foreground">
                    • {f}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-400 mb-1 flex items-center gap-1">
                <AlertTriangle className="w-3 h-3" /> Necesidades
              </p>
              <ul className="space-y-0.5">
                {necesidades.map((n) => (
                  <li key={n} className="text-xs text-muted-foreground">
                    • {n}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="flex items-start gap-2 bg-primary/5 rounded-lg px-3 py-2 border border-primary/10">
            <ArrowRight className="w-3.5 h-3.5 text-primary shrink-0 mt-0.5" />
            <p className="text-xs text-foreground/80">{accion}</p>
          </div>
        </div>
      ))}
    </div>
  );
}
