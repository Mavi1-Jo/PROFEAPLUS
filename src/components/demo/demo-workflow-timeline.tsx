import Link from "next/link";
import {
  Users,
  ClipboardList,
  Bell,
  ListTodo,
  MessageSquare,
  FileText,
  Target,
  ShieldCheck,
  BookOpen,
} from "lucide-react";

const steps = [
  {
    num: 1,
    title: "Crea tu curso y agrega alumnos",
    description: "Registra tu curso, asignatura y lista de estudiantes en minutos.",
    href: "/app/cursos",
    icon: Users,
    color: "text-blue-600 dark:text-blue-400",
    bg: "bg-blue-50 dark:bg-blue-950/30",
  },
  {
    num: 2,
    title: "Registra evaluaciones y notas",
    description: "Crea evaluaciones grupales. El sistema genera el registro automáticamente.",
    href: "/app/evaluaciones",
    icon: ClipboardList,
    color: "text-indigo-600 dark:text-indigo-400",
    bg: "bg-indigo-50 dark:bg-indigo-950/30",
  },
  {
    num: 3,
    title: "Detecta alertas pedagógicas",
    description: "El motor determinístico identifica ausencias, notas bajas y entregas pendientes.",
    href: "/app/alertas",
    icon: Bell,
    color: "text-amber-600 dark:text-amber-400",
    bg: "bg-amber-50 dark:bg-amber-950/30",
  },
  {
    num: 4,
    title: "Organiza tus pendientes",
    description: "Las alertas se convierten en tareas priorizadas para tu semana.",
    href: "/app/pendientes",
    icon: ListTodo,
    color: "text-orange-600 dark:text-orange-400",
    bg: "bg-orange-50 dark:bg-orange-950/30",
  },
  {
    num: 5,
    title: "Redacta comunicaciones",
    description: "Genera borradores de mensajes a apoderados con tu propio estilo de escritura.",
    href: "/app/comunicaciones",
    icon: MessageSquare,
    color: "text-pink-600 dark:text-pink-400",
    bg: "bg-pink-50 dark:bg-pink-950/30",
  },
  {
    num: 6,
    title: "Genera informes personalizados",
    description: "Informes pedagógicos individuales con IA, en segundos.",
    href: "/app/informes",
    icon: FileText,
    color: "text-purple-600 dark:text-purple-400",
    bg: "bg-purple-50 dark:bg-purple-950/30",
  },
  {
    num: 7,
    title: "Planifica reforzamiento",
    description: "Profe A+ sugiere actividades y recursos para estudiantes con necesidades.",
    href: "/app/reforzamiento",
    icon: Target,
    color: "text-green-600 dark:text-green-400",
    bg: "bg-green-50 dark:bg-green-950/30",
  },
  {
    num: 8,
    title: "Revisa calidad pedagógica",
    description: "Analiza guías y materiales con IA. Obtén score, hallazgos y versión mejorada.",
    href: "/app/revision-pedagogica",
    icon: ShieldCheck,
    color: "text-teal-600 dark:text-teal-400",
    bg: "bg-teal-50 dark:bg-teal-950/30",
  },
  {
    num: 9,
    title: "Genera documentos institucionales",
    description: "Informes de progreso, actas y reportes escolares con IA conectada a tus datos.",
    href: "/app/documentos-institucionales",
    icon: BookOpen,
    color: "text-slate-600 dark:text-slate-400",
    bg: "bg-slate-50 dark:bg-slate-900/30",
  },
];

export function DemoWorkflowTimeline() {
  return (
    <div className="space-y-3">
      {steps.map((step, i) => (
        <Link
          key={step.num}
          href={step.href}
          className="flex items-start gap-4 rounded-xl border border-white/20 dark:border-white/10 bg-card/60 backdrop-blur-md p-4 hover:-translate-y-1 hover:shadow-lg transition-all duration-300 group"
        >
          <div className="flex flex-col items-center shrink-0">
            <div
              className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold ${step.bg} ${step.color}`}
            >
              {step.num}
            </div>
            {i < steps.length - 1 && (
              <div className="w-px h-4 bg-border mt-1" />
            )}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <step.icon className={`w-4 h-4 ${step.color} shrink-0`} />
              <p className="text-sm font-semibold text-foreground group-hover:text-primary transition-colors">
                {step.title}
              </p>
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">{step.description}</p>
          </div>
        </Link>
      ))}
    </div>
  );
}
