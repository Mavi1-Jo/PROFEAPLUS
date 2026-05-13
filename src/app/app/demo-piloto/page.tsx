import { PlayCircle, ArrowRight, Info } from "lucide-react";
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
    <div className="space-y-10 max-w-4xl mx-auto">
      {/* Header */}
      <div className="space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
            <PlayCircle className="w-5 h-5 text-primary" />
          </div>
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Demo piloto PROFEA</h1>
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
            Así se ve un curso real en PROFEA con datos completos.
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card p-5 flex flex-col sm:flex-row items-start sm:items-center gap-4">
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
            PROFEA te da una visión completa de tu curso en un solo lugar.
          </p>
        </div>
        <DemoKpiCards />
      </section>

      {/* Student insights */}
      <section className="space-y-4">
        <div>
          <h2 className="text-xl font-semibold">Visión por estudiante</h2>
          <p className="text-sm text-muted-foreground mt-0.5">
            PROFEA detecta fortalezas, necesidades y acciones concretas para cada alumno.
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
      <section className="rounded-2xl border-2 border-primary/30 bg-primary/5 p-6 text-center space-y-4">
        <h2 className="text-2xl font-bold">¿Listo para usar PROFEA con tus propios cursos?</h2>
        <p className="text-muted-foreground text-sm max-w-md mx-auto">
          Crea una cuenta gratuita y empieza hoy. Tu primer informe pedagógico en menos de 5 minutos.
        </p>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
          <Link
            href="/signup"
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-primary text-primary-foreground font-semibold text-sm hover:bg-primary/90 transition-colors"
          >
            Crear cuenta gratis
            <ArrowRight className="w-4 h-4" />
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
  );
}
