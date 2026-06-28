import { PlayCircle, ArrowRight, Info, Sparkles } from "lucide-react";
import { AnimatedBackground } from "@/components/landing/animated-background";
import { PROFEA_COPY } from "@/lib/copy/profea-copy";
import { demoCourse, demoKPIs } from "@/lib/demo/profea-demo-data";
import { DemoBanner } from "@/components/demo/demo-banner";
import { DemoKpiCards } from "@/components/demo/demo-kpi-cards";
import { DemoWorkflowTimeline } from "@/components/demo/demo-workflow-timeline";
import { DemoStudentInsightCard } from "@/components/demo/demo-student-insight-card";
import { DemoOutputPreview } from "@/components/demo/demo-output-preview";
import Link from "next/link";

export default function DemoPilotoPage() {
  return (
    <div className="relative min-h-[calc(100vh-2rem)] -m-4 md:-m-6 p-4 md:p-6 overflow-hidden">
      <AnimatedBackground />
      <div className="relative z-10 space-y-10 max-w-4xl mx-auto">
      {/* Header */}
      <div className="space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
            <PlayCircle className="w-5 h-5 text-primary" />
          </div>
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Demo piloto Profe A+</h1>
            <p className="text-muted-foreground text-sm mt-0.5">
              Explora el flujo completo con datos de ejemplo. Para guardar tu propio trabajo necesitas una cuenta.
            </p>
          </div>
        </div>
        <DemoBanner />
        <div className="flex items-start gap-2 rounded-lg border border-border bg-muted/30 px-4 py-2.5 text-xs text-muted-foreground">
          <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>{PROFEA_COPY.demoNotice} {PROFEA_COPY.aiDraftNotice}</span>
        </div>
      </div>

      {/* Curso demo */}
      <section className="space-y-4">
        <div>
          <h2 className="text-xl font-semibold">Curso de ejemplo</h2>
          <p className="text-sm text-muted-foreground mt-0.5">
            Así se ve un curso real en Profe A+ con datos completos.
          </p>
        </div>
        <div className="rounded-xl border border-white/20 dark:border-white/10 bg-card/60 backdrop-blur-md p-5 flex flex-col sm:flex-row items-start sm:items-center gap-4 hover:-translate-y-1 hover:shadow-lg transition-all duration-300">
          <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
            <span className="text-xl font-bold text-primary">4°</span>
          </div>
          <div className="flex-1">
            <p className="text-lg font-bold text-foreground">{demoCourse.name}</p>
            <p className="text-sm text-muted-foreground">
              {demoCourse.subject} · {demoCourse.level}
            </p>
            <p className="text-xs text-muted-foreground mt-0.5">{demoCourse.school}</p>
          </div>
          <div className="flex flex-col sm:items-end gap-1 text-sm">
            <span className="text-muted-foreground">
              {demoCourse.studentCount} estudiantes
            </span>
            <span className="text-muted-foreground">
              Aprobación: {demoKPIs.passRate}%
            </span>
          </div>
        </div>
      </section>

      {/* KPIs */}
      <section className="space-y-4">
        <div>
          <h2 className="text-xl font-semibold">Resumen del curso</h2>
          <p className="text-sm text-muted-foreground mt-0.5">
            Profe A+ te da una visión completa de tu curso en un solo lugar.
          </p>
        </div>
        <DemoKpiCards />
      </section>

      {/* Student insights */}
      <section className="space-y-4">
        <div>
          <h2 className="text-xl font-semibold">Visión por estudiante</h2>
          <p className="text-sm text-muted-foreground mt-0.5">
            Profe A+ detecta fortalezas, necesidades y acciones concretas para cada alumno.
          </p>
        </div>
        <DemoStudentInsightCard />
      </section>

      {/* Outputs */}
      <section className="space-y-4">
        <div>
          <h2 className="text-xl font-semibold">Ejemplos de borradores generados con IA</h2>
          <p className="text-sm text-muted-foreground mt-0.5">
            La IA entrega un borrador de apoyo. El docente siempre revisa, edita y aprueba el contenido antes de usarlo.
          </p>
        </div>
        <DemoOutputPreview />
      </section>

      {/* Workflow */}
      <section className="space-y-4">
        <div>
          <h2 className="text-xl font-semibold" id="flujo">Flujo completo A→K</h2>
          <p className="text-sm text-muted-foreground mt-0.5">
            Cada paso lleva al módulo real. Haz clic para explorar — sin sesión, sin datos reales.
          </p>
        </div>
        <DemoWorkflowTimeline />
      </section>

      {/* CTA final */}
      <section className="relative rounded-2xl border border-primary/30 bg-primary/5 backdrop-blur-md p-8 text-center space-y-5 overflow-hidden group hover:border-primary/50 transition-colors">
        <h2 className="text-2xl font-bold">¿Listo para potenciar tu enseñanza con IA?</h2>
        <p className="text-muted-foreground text-sm max-w-md mx-auto">
          Crea una cuenta gratuita y únete al ecosistema educativo. Tu primer informe pedagógico en menos de 5 minutos.
        </p>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-4 pt-2">
          <Link
            href="/signup"
            className="group/btn relative inline-flex items-center gap-2 px-8 py-3 rounded-xl bg-primary text-primary-foreground font-semibold text-sm hover:bg-primary/90 transition-all hover:scale-105 overflow-hidden shadow-lg shadow-primary/20"
          >
            <div className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/20 to-transparent group-hover/btn:animate-[shimmer_1.5s_infinite]" />
            <Sparkles className="w-4 h-4" />
            Crear cuenta gratis
            <ArrowRight className="w-4 h-4 group-hover/btn:translate-x-1 transition-transform" />
          </Link>
          <Link
            href="/login"
            className="inline-flex items-center px-5 py-2.5 rounded-xl border border-border text-sm font-medium text-muted-foreground hover:bg-accent hover:text-accent-foreground transition-colors"
          >
            Ya tengo cuenta
          </Link>
        </div>
        <p className="text-xs text-muted-foreground">Sin tarjeta de crédito. Cancela cuando quieras.</p>
      </section>
      </div>
    </div>
  );
}
