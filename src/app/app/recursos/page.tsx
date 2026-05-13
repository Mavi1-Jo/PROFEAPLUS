import { createClient } from "@/lib/supabase/server";
import { getCourses } from "@/app/actions/courses";
import { getTeachingResources } from "@/app/actions/resources";
import { ResourceList } from "@/components/resources/resource-list";
import { ResourceForm } from "@/components/resources/resource-form";
import { GenerateResourceButton } from "@/components/resources/generate-resource-button";
import { Library, Info } from "lucide-react";
import { PROFEA_COPY } from "@/lib/copy/profea-copy";
import { AuthModalTrigger } from "@/components/auth/auth-modal-trigger";

export default async function RecursosPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const [courses, resources] = user
    ? await Promise.all([getCourses(), getTeachingResources()])
    : [[], []];

  const coursesForUI = (courses ?? []).map((c) => ({ id: c.id, name: c.name }));

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div>
        <h1 className="text-3xl font-bold tracking-tight flex items-center gap-2">
          <Library className="w-8 h-8" /> Recursos pedagógicos
        </h1>
        <p className="text-muted-foreground mt-2">
          Crea, organiza y genera recursos pedagógicos para tus clases y estudiantes.
        </p>
        {user && (
          <p className="text-xs text-muted-foreground mt-1">{PROFEA_COPY.aiDraftNotice}</p>
        )}
      </div>

      {!user && (
        <div className="bg-primary/5 border border-primary/20 rounded-lg px-4 py-3 flex items-start gap-3 text-sm">
          <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
          <p className="text-foreground">
            <strong>Vista previa.</strong> Aquí podrás crear y gestionar tu biblioteca de recursos pedagógicos.{" "}
            <AuthModalTrigger mode="signup" className="text-primary underline font-medium">
              Crea tu cuenta gratis
            </AuthModalTrigger>{" "}
            para comenzar.
          </p>
        </div>
      )}

      <GenerateResourceButton courses={coursesForUI} />
      <ResourceForm courses={coursesForUI} />

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">
            Mis recursos{" "}
            {resources.length > 0 && (
              <span className="text-sm font-normal text-muted-foreground">({resources.length})</span>
            )}
          </h2>
        </div>
        <ResourceList resources={resources} />
      </section>
    </div>
  );
}
