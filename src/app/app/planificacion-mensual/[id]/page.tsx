import { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, FileText, CalendarDays } from "lucide-react";
import {
  getMonthlyPlanById,
  getMonthlyPlanDocuments,
  getMonthlyPlanWeeks,
  getMonthlyPlanMaterials,
} from "@/app/actions/monthly-planning";
import type { MonthlyPlanMaterial } from "@/app/actions/monthly-planning";
import { MonthlyPlanDetailHeader } from "@/components/monthly-planning/monthly-plan-detail-header";
import { MonthlyPlanProgressSummary } from "@/components/monthly-planning/monthly-plan-progress-summary";
import { MonthlyPlanDocumentForm } from "@/components/monthly-planning/monthly-plan-document-form";
import { MonthlyPlanDocumentsList } from "@/components/monthly-planning/monthly-plan-documents-list";
import { MonthlyPlanAnalyzeButton } from "@/components/monthly-planning/monthly-plan-analyze-button";
import { MonthlyPlanCalendarView } from "@/components/monthly-planning/monthly-plan-calendar-view";
import { MonthlyPlanBulkGenerateMaterialsPanel } from "@/components/monthly-planning/monthly-plan-bulk-generate-materials-panel";

export const metadata: Metadata = {
  title: "Detalle de planificación | Profe A+",
};

export default async function MonthlyPlanDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const [planResult, documents, weeks, materials] = await Promise.all([
    getMonthlyPlanById(id),
    getMonthlyPlanDocuments(id),
    getMonthlyPlanWeeks(id),
    getMonthlyPlanMaterials(id),
  ]);

  const materialsByWeekId = materials.reduce<Record<string, MonthlyPlanMaterial[]>>(
    (acc, mat) => {
      if (!acc[mat.week_id]) acc[mat.week_id] = [];
      acc[mat.week_id].push(mat);
      return acc;
    },
    {}
  );

  if (!planResult.ok) {
    return (
      <div className="max-w-4xl mx-auto space-y-4">
        <Link
          href="/app/planificacion-mensual"
          className="inline-flex items-center text-sm text-muted-foreground hover:text-primary transition-colors"
        >
          <ArrowLeft className="w-4 h-4 mr-1" />
          Volver a Planificación mensual
        </Link>
        <div className="border rounded-lg p-8 text-center space-y-2">
          <p className="text-sm font-medium text-foreground">Planificación no disponible</p>
          <p className="text-xs text-muted-foreground">
            No encontramos esta planificación o no tienes permiso para verla.
          </p>
        </div>
      </div>
    );
  }

  const plan = planResult.data;

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Volver */}
      <Link
        href="/app/planificacion-mensual"
        className="inline-flex items-center text-sm text-muted-foreground hover:text-primary transition-colors"
      >
        <ArrowLeft className="w-4 h-4 mr-1" />
        Volver a Planificación mensual
      </Link>

      {/* Header/resumen de la planificación */}
      <MonthlyPlanDetailHeader plan={plan} />

      {/* Avance del mes — solo si hay semanas */}
      {weeks.length > 0 && (
        <MonthlyPlanProgressSummary weeks={weeks} materials={materials} />
      )}

      {/* Sección mapa mensual de semanas */}
      <section className="space-y-4">
        <div className="space-y-1">
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <CalendarDays className="w-5 h-5" />
            Mapa mensual de semanas
          </h2>
          <p className="text-sm text-muted-foreground">
            Profe A+ propondrá objetivos, contenidos y actividades para cada semana del mes. Puedes agregar un documento base para una propuesta más precisa.
          </p>
        </div>

        <MonthlyPlanAnalyzeButton
          planId={plan.id}
          defaultMode={plan.credit_mode}
          hasDocuments={documents.length > 0}
        />

        {weeks.length > 0 && (
          <div className="space-y-2">
            <p className="text-sm font-medium">
              Semanas propuestas{" "}
              <span className="text-xs font-normal text-muted-foreground">
                ({weeks.length})
              </span>
            </p>
            <MonthlyPlanBulkGenerateMaterialsPanel
              planId={plan.id}
              weeks={weeks}
              planCreditMode={plan.credit_mode}
            />
            <MonthlyPlanCalendarView
                weeks={weeks}
                materialsByWeekId={materialsByWeekId}
                planCreditMode={plan.credit_mode}
              />
          </div>
        )}

        {weeks.length === 0 && (
          <MonthlyPlanCalendarView
              weeks={[]}
              materialsByWeekId={{}}
              planCreditMode={plan.credit_mode}
            />
        )}
      </section>

      {/* Sección documentos curriculares (opcional) */}
      <section className="space-y-4">
        <div className="space-y-1">
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <FileText className="w-5 h-5" />
            Documento base{" "}
            <span className="text-sm font-normal text-muted-foreground">(opcional)</span>
          </h2>
          <p className="text-sm text-muted-foreground">
            Agrega el temario, pauta, OA o documento institucional para que Profe A+ ajuste la propuesta al currículum real.
          </p>
        </div>

        {/* Formulario para pegar documento */}
        <div className="border rounded-lg p-4 bg-card">
          <p className="text-xs font-medium text-muted-foreground mb-3">
            Agregar nuevo documento
          </p>
          <MonthlyPlanDocumentForm planId={plan.id} />
        </div>

        {/* Documentos ya guardados */}
        {documents.length > 0 && (
          <div className="space-y-2">
            <p className="text-sm font-medium">
              Documentos guardados{" "}
              <span className="text-xs font-normal text-muted-foreground">
                ({documents.length})
              </span>
            </p>
            <MonthlyPlanDocumentsList documents={documents} />
          </div>
        )}

        {documents.length === 0 && (
          <MonthlyPlanDocumentsList documents={[]} />
        )}
      </section>
    </div>
  );
}
