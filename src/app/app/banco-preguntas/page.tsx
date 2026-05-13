import { createClient } from "@/lib/supabase/server";
import { getCourses } from "@/app/actions/courses";
import { getQuestionBankItems } from "@/app/actions/question-bank";
import { QuestionBankList } from "@/components/question-bank/question-bank-list";
import { QuestionBankForm } from "@/components/question-bank/question-bank-form";
import { GenerateQuestionsButton } from "@/components/question-bank/generate-questions-button";
import { BookOpenCheck, Info } from "lucide-react";
import { PROFEA_COPY } from "@/lib/copy/profea-copy";
import { AuthModalTrigger } from "@/components/auth/auth-modal-trigger";

export default async function BancoPreguntasPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const [courses, items] = user
    ? await Promise.all([getCourses(), getQuestionBankItems()])
    : [[], []];

  const coursesForUI = (courses ?? []).map((c) => ({ id: c.id, name: c.name }));

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div>
        <h1 className="text-3xl font-bold tracking-tight flex items-center gap-2">
          <BookOpenCheck className="w-8 h-8" /> Banco de preguntas
        </h1>
        <p className="text-muted-foreground mt-2">
          Guarda, organiza y genera preguntas de evaluación para reutilizar en tus clases.
        </p>
        {user && (
          <p className="text-xs text-muted-foreground mt-1">{PROFEA_COPY.aiDraftNotice}</p>
        )}
      </div>

      {!user && (
        <div className="bg-primary/5 border border-primary/20 rounded-lg px-4 py-3 flex items-start gap-3 text-sm">
          <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
          <p className="text-foreground">
            <strong>Vista previa.</strong> Aquí podrás crear y gestionar tu banco de preguntas personal.{" "}
            <AuthModalTrigger mode="signup" className="text-primary underline font-medium">
              Crea tu cuenta gratis
            </AuthModalTrigger>{" "}
            para comenzar.
          </p>
        </div>
      )}

      <GenerateQuestionsButton courses={coursesForUI} />
      <QuestionBankForm courses={coursesForUI} />

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">
            Mis preguntas{" "}
            {items.length > 0 && (
              <span className="text-sm font-normal text-muted-foreground">({items.length})</span>
            )}
          </h2>
        </div>
        <QuestionBankList items={items} />
      </section>
    </div>
  );
}
