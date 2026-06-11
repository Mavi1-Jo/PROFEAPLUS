import { FileText, Calendar, Layers, CheckSquare, BarChart, ArrowRight, ArrowDown } from "lucide-react";
import { cn } from "@/lib/utils";

const FLOW_STEPS = [
  {
    icon: FileText,
    title: "Documentos",
    desc: "Base institucional",
    color: "bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-900/30 dark:text-blue-300 dark:border-blue-800",
  },
  {
    icon: Calendar,
    title: "Planificación",
    desc: "Mensual y semanal",
    color: "bg-purple-100 text-purple-700 border-purple-200 dark:bg-purple-900/30 dark:text-purple-300 dark:border-purple-800",
  },
  {
    icon: Layers,
    title: "Materiales",
    desc: "Guías y recursos",
    color: "bg-emerald-100 text-emerald-700 border-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-300 dark:border-emerald-800",
  },
  {
    icon: FileText,
    title: "Pruebas",
    desc: "Preparación",
    color: "bg-orange-100 text-orange-700 border-orange-200 dark:bg-orange-900/30 dark:text-orange-300 dark:border-orange-800",
  },
  {
    icon: CheckSquare,
    title: "Evaluación",
    desc: "Corrección",
    color: "bg-rose-100 text-rose-700 border-rose-200 dark:bg-rose-900/30 dark:text-rose-300 dark:border-rose-800",
  },
  {
    icon: BarChart,
    title: "Reportes",
    desc: "Seguimiento",
    color: "bg-indigo-100 text-indigo-700 border-indigo-200 dark:bg-indigo-900/30 dark:text-indigo-300 dark:border-indigo-800",
  },
];

export function ProfeaPlusModuleFlow() {
  return (
    <div className="w-full space-y-6">
      <div className="text-center space-y-3 max-w-2xl mx-auto">
        <h3 className="text-xl font-bold">Un ecosistema docente conectado</h3>
        <p className="text-sm text-muted-foreground leading-relaxed">
          Lo potente de Profe A+ no es generar un documento aislado. Es que cada módulo alimenta al siguiente, dando continuidad real a tu trabajo docente. Una planificación puede convertirse en recursos, una prueba conectarse con los objetivos y los resultados alimentar reportes.
        </p>
      </div>

      <div className="py-6 flex flex-col md:flex-row items-center justify-center gap-2 md:gap-1">
        {FLOW_STEPS.map((step, idx) => (
          <div key={step.title} className="flex flex-col md:flex-row items-center gap-2 md:gap-1">
            <div className={cn(
              "flex flex-col items-center justify-center p-4 rounded-xl border text-center w-40",
              step.color
            )}>
              <step.icon className="w-6 h-6 mb-2 opacity-80" />
              <span className="font-semibold text-sm leading-tight">{step.title}</span>
              <span className="text-xs opacity-80 mt-1">{step.desc}</span>
            </div>
            
            {idx < FLOW_STEPS.length - 1 && (
              <div className="flex items-center justify-center text-muted-foreground/40 md:px-1 py-1 md:py-0">
                <ArrowRight className="w-5 h-5 hidden md:block" strokeWidth={2.5} />
                <ArrowDown className="w-5 h-5 md:hidden" strokeWidth={2.5} />
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
