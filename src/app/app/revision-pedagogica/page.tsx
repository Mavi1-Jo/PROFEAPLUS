import { createClient } from "@/lib/supabase/server";
import { getCourses } from "@/app/actions/courses";
import { getQualityChecks } from "@/app/actions/quality-checks";
import { QualityCheckForm } from "@/components/quality-checks/quality-check-form";
import { QualityCheckList } from "@/components/quality-checks/quality-check-list";
import { ShieldCheck, Info } from "lucide-react";
import { PROFEA_COPY } from "@/lib/copy/profea-copy";
import { AuthModalTrigger } from "@/components/auth/auth-modal-trigger";

export default async function RevisionPedagogicaPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const [courses, checks] = user
    ? await Promise.all([getCourses(), getQualityChecks()])
    : [[], []];

  const coursesForUI = (courses ?? []).map((c) => ({ id: c.id, name: c.name }));

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight flex items-center gap-2">
          <ShieldCheck className="w-7 h-7 sm:w-8 sm:h-8" /> Asistente de redacción docente
        </h1>
        <p className="text-muted-foreground mt-2">
          Revisa borradores antes de usarlos: tono, claridad, privacidad, inclusión y coherencia pedagógica.
        </p>
        {user && (
          <p className="text-xs text-muted-foreground mt-1">{PROFEA_COPY.aiDraftNotice}</p>
        )}
      </div>

      {!user && (
        <div className="bg-primary/5 border border-primary/20 rounded-lg px-4 py-3 flex items-start gap-3 text-sm">
          <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
          <p className="text-foreground">
            <strong>Vista previa.</strong> Aquí podrás revisar mensajes, recursos y sugerencias antes de usarlos.{" "}
            <AuthModalTrigger mode="signup" className="text-primary underline font-medium">
              Crea tu cuenta gratis
            </AuthModalTrigger>{" "}
            para comenzar.
          </p>
        </div>
      )}

      <QualityCheckForm courses={coursesForUI} />

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">
            Mis revisiones{" "}
            {checks.length > 0 && (
              <span className="text-sm font-normal text-muted-foreground">({checks.length})</span>
            )}
          </h2>
        </div>
        <QualityCheckList checks={checks} />
      </section>
    </div>
  );
}
