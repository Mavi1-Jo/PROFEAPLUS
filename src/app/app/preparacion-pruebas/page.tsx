import { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { getTestPrepDocuments, getTestPrepCreationContext } from "@/app/actions/test-prep";
import { TestPrepWizard } from "@/components/test-prep/test-prep-wizard";
import { TestPrepDocumentList } from "@/components/test-prep/test-prep-document-list";
import { AuthModalTrigger } from "@/components/auth/auth-modal-trigger";
import { FileQuestion, Info } from "lucide-react";

export const metadata: Metadata = {
  title: "Preparación de pruebas | Profe A+",
  description: "Crea y gestiona materiales de preparación de pruebas con asistencia de IA.",
};

export default async function PreparacionPruebasPage(props: {
  searchParams?: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const searchParams = await props.searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const emptyContext = { courses: [], monthlyPlans: [], monthlyPlanWeeks: [], evaluations: [] };

  const [documentsResult, contextResult] = user
    ? await Promise.all([getTestPrepDocuments(), getTestPrepCreationContext()])
    : [{ ok: true as const, data: [] }, { ok: true as const, data: emptyContext }];

  const docList = documentsResult.ok ? documentsResult.data : [];
  const context = contextResult.ok ? contextResult.data : emptyContext;

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {/* Encabezado */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <FileQuestion className="w-6 h-6" />
          Preparación de pruebas
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          Crea materiales de estudio y pruebas con asistencia de IA a partir de tus planificaciones o contenidos propios.
        </p>
      </div>

      {/* Banner para usuarios no autenticados */}
      {!user && (
        <div className="bg-primary/5 border border-primary/20 rounded-lg px-4 py-3 flex items-start gap-3 text-sm">
          <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
          <p className="text-foreground">
            <strong>Vista previa.</strong> Aquí podrás crear materiales de preparación de pruebas con IA.{" "}
            <AuthModalTrigger mode="signup" className="text-primary underline font-medium">
              Crea tu cuenta gratis
            </AuthModalTrigger>{" "}
            para comenzar.
          </p>
        </div>
      )}

      {/* Asistente de creación */}
      <TestPrepWizard 
        context={context} 
        initialPlanId={typeof searchParams?.planId === "string" ? searchParams.planId : undefined}
        initialWeekId={typeof searchParams?.weekId === "string" ? searchParams.weekId : undefined}
      />

      {/* Mis materiales */}
      {user && (
        <section className="space-y-3">
          <h2 className="text-base font-semibold text-foreground">
            Mis materiales
            {docList.length > 0 && (
              <span className="ml-1.5 text-sm font-normal text-muted-foreground">
                ({docList.length})
              </span>
            )}
          </h2>
          <TestPrepDocumentList documents={docList} />
        </section>
      )}
    </div>
  );
}
