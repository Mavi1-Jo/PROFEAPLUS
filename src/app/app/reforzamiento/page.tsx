import { createClient } from "@/lib/supabase/server";
import { getCourses } from "@/app/actions/courses";
import { getReinforcementSuggestions, getReinforcementEvidence } from "@/app/actions/reinforcement";
import { ReinforcementList } from "@/components/reinforcement/reinforcement-list";
import { ReinforcementForm } from "@/components/reinforcement/reinforcement-form";
import { GenerateReinforcementButton } from "@/components/reinforcement/generate-reinforcement-button";
import { ReinforcementEvidenceCard } from "@/components/reinforcement/reinforcement-evidence-card";
import { RunReinforcementEngineButton } from "@/components/reinforcement/run-reinforcement-engine-button";
import { Target, Info } from "lucide-react";
import type { ReinforcementEvidence } from "@/app/actions/reinforcement";
import { PROFEA_COPY } from "@/lib/copy/profea-copy";
import { AuthModalTrigger } from "@/components/auth/auth-modal-trigger";

const EMPTY_EVIDENCE: ReinforcementEvidence = {
  alerts: [],
  tasks: [],
  gradebook: [],
  summary: { openAlerts: 0, openTasks: 0, lowGrades: 0, pendingGrades: 0, absences: 0 },
};

export default async function ReforzamientoPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const [courses, suggestions, evidence] = user
    ? await Promise.all([getCourses(), getReinforcementSuggestions(), getReinforcementEvidence({})])
    : [[], [], EMPTY_EVIDENCE];

  const coursesForUI = (courses ?? []).map((c) => ({ id: c.id, name: c.name }));

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div>
        <h1 className="text-3xl font-bold tracking-tight flex items-center gap-2">
          <Target className="w-8 h-8" /> Apoyo a estudiantes
        </h1>
        <p className="text-muted-foreground mt-2">
          Genera y gestiona planes de reforzamiento personalizados para tus estudiantes.
        </p>
        {user && (
          <p className="text-xs text-muted-foreground mt-1">
            {PROFEA_COPY.aiDraftNotice} {PROFEA_COPY.noDiagnosisNotice}
          </p>
        )}
      </div>

      {!user && (
        <div className="bg-primary/5 border border-primary/20 rounded-lg px-4 py-3 flex items-start gap-3 text-sm">
          <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
          <p className="text-foreground">
            <strong>Vista previa.</strong> Aquí podrás crear y gestionar planes de reforzamiento pedagógico.{" "}
            <AuthModalTrigger mode="signup" className="text-primary underline font-medium">
              Crea tu cuenta gratis
            </AuthModalTrigger>{" "}
            para comenzar.
          </p>
        </div>
      )}

      {user && (
        <ReinforcementEvidenceCard
          alerts={evidence.alerts}
          tasks={evidence.tasks}
          gradebook={evidence.gradebook}
          summary={evidence.summary}
        />
      )}

      <GenerateReinforcementButton courses={coursesForUI} />
      <ReinforcementForm courses={coursesForUI} />

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">
            Mis sugerencias{" "}
            {suggestions.length > 0 && (
              <span className="text-sm font-normal text-muted-foreground">({suggestions.length})</span>
            )}
          </h2>
          {user && <RunReinforcementEngineButton />}
        </div>
        <ReinforcementList suggestions={suggestions} />
      </section>
    </div>
  );
}
