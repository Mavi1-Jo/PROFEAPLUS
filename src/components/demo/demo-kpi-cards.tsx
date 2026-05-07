import { Users, Bell, ListTodo, FileText, TrendingUp } from "lucide-react";
import { demoKPIs } from "@/lib/demo/profea-demo-data";

const kpis = [
  {
    label: "Estudiantes",
    value: demoKPIs.totalStudents,
    suffix: "",
    icon: Users,
    color: "text-blue-600 dark:text-blue-400",
    bg: "bg-blue-50 dark:bg-blue-950/30",
  },
  {
    label: "Alertas activas",
    value: demoKPIs.activeAlerts,
    suffix: "",
    icon: Bell,
    color: "text-amber-600 dark:text-amber-400",
    bg: "bg-amber-50 dark:bg-amber-950/30",
  },
  {
    label: "Pendientes",
    value: demoKPIs.pendingTasks,
    suffix: "",
    icon: ListTodo,
    color: "text-orange-600 dark:text-orange-400",
    bg: "bg-orange-50 dark:bg-orange-950/30",
  },
  {
    label: "Promedio curso",
    value: demoKPIs.avgGrade,
    suffix: "/7.0",
    icon: TrendingUp,
    color: "text-green-600 dark:text-green-400",
    bg: "bg-green-50 dark:bg-green-950/30",
  },
  {
    label: "Informes generados",
    value: demoKPIs.reportsGenerated,
    suffix: "",
    icon: FileText,
    color: "text-purple-600 dark:text-purple-400",
    bg: "bg-purple-50 dark:bg-purple-950/30",
  },
];

export function DemoKpiCards() {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
      {kpis.map((kpi) => (
        <div
          key={kpi.label}
          className={`rounded-xl border border-border p-4 flex flex-col gap-2 ${kpi.bg}`}
        >
          <div className={`w-8 h-8 rounded-lg bg-white/60 dark:bg-black/20 flex items-center justify-center`}>
            <kpi.icon className={`w-4 h-4 ${kpi.color}`} />
          </div>
          <div>
            <p className="text-2xl font-bold text-foreground">
              {kpi.value}
              {kpi.suffix && (
                <span className="text-sm font-normal text-muted-foreground">{kpi.suffix}</span>
              )}
            </p>
            <p className="text-xs text-muted-foreground mt-0.5">{kpi.label}</p>
          </div>
        </div>
      ))}
    </div>
  );
}
