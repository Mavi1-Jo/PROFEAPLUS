import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AISuggestion, Evaluation } from "./types";
import { Loader2, Sparkles, Save, ThumbsUp, AlertTriangle, MessageCircle, CheckCircle, BookOpen } from "lucide-react";
import { ReactNode } from "react";
import Link from "next/link";
import { AI_TRUNCATION_MARKER, DATA_LIMITS } from "@/lib/data-limits";
import { ContentLimitNotice } from "@/components/shared/content-limit-notice";

interface Step4ResultsProps {
  authDialog: ReactNode;
  suggestion: AISuggestion;
  finalGrade: string;
  setFinalGrade: (val: string) => void;
  studentId: string;
  courseId: string;
  evaluations: Evaluation[];
  targetEvaluationId: string;
  setTargetEvaluationId: (val: string) => void;
  registering: boolean;
  registered: boolean;
  setRegistered: (val: boolean) => void;
  onRegisterInGradebook: () => void;
  onNewEvaluation: () => void;
  onSave: () => void;
  saving: boolean;
}

export function Step4Results({
  authDialog,
  suggestion, finalGrade, setFinalGrade,
  studentId, courseId, evaluations,
  targetEvaluationId, setTargetEvaluationId,
  registering, registered, setRegistered,
  onRegisterInGradebook, onNewEvaluation, onSave, saving
}: Step4ResultsProps) {
  return (
    <>
      {authDialog}
      <Card className="shadow-sm border-blue-200 dark:border-blue-800">
        <CardHeader className="bg-blue-50/50 dark:bg-blue-950/30 rounded-t-xl border-b border-blue-100 dark:border-blue-900">
          <CardTitle className="text-blue-700 dark:text-blue-400 flex items-center gap-2">
            <Sparkles className="w-5 h-5" /> Resultado Final de la Evaluación
          </CardTitle>
          <CardDescription className="text-blue-600/80">
            Evaluación finalizada por el sistema multiagente y aprobada por ti. ¡Tú decides la nota final!
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-6 space-y-6">
          {/* Grade */}
          <div className="flex items-center gap-4 p-4 bg-muted rounded-lg border border-border">
            <div className="flex-1">
              <Label className="text-sm text-muted-foreground uppercase tracking-wider">Nota Sugerida por IA</Label>
              <p className="text-3xl font-bold text-blue-600 mt-1">{suggestion.suggested_grade}</p>
            </div>
            <div className="flex-1">
              <Label className="text-sm text-muted-foreground uppercase tracking-wider">Tu Nota Final</Label>
              <Input
                className="text-2xl font-bold text-center mt-1 border-2 border-blue-300 focus:border-blue-500"
                value={finalGrade}
                onChange={(e) => setFinalGrade(e.target.value)}
              />
            </div>
          </div>

          {/* Justification */}
          <div>
            <h4 className="font-semibold text-sm text-muted-foreground uppercase tracking-wider mb-2 flex items-center gap-1">
              <CheckCircle className="w-4 h-4" /> Justificación
            </h4>
            <p className="text-sm text-foreground bg-muted p-3 rounded-md border border-border">{suggestion.justification}</p>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            {/* Strengths */}
            <div className="p-4 rounded-lg border bg-green-50/50 dark:bg-green-950/20">
              <h4 className="font-semibold text-sm text-green-600 uppercase tracking-wider mb-2 flex items-center gap-1">
                <ThumbsUp className="w-4 h-4" /> Fortalezas
              </h4>
              <ul className="list-disc list-inside text-sm text-foreground space-y-1">
                {suggestion.strengths.map((s, i) => <li key={i}>{s}</li>)}
              </ul>
            </div>

            {/* Improvements */}
            <div className="p-4 rounded-lg border bg-amber-50/50 dark:bg-amber-950/20">
              <h4 className="font-semibold text-sm text-amber-600 uppercase tracking-wider mb-2 flex items-center gap-1">
                <AlertTriangle className="w-4 h-4" /> Áreas de Mejora
              </h4>
              <ul className="list-disc list-inside text-sm text-foreground space-y-1">
                {suggestion.improvements.map((s, i) => <li key={i}>{s}</li>)}
              </ul>
            </div>
          </div>

          {/* Feedback */}
          <div>
            <h4 className="font-semibold text-sm text-purple-600 uppercase tracking-wider mb-2 flex items-center gap-1">
              <MessageCircle className="w-4 h-4" /> Retroalimentación para el Alumno
            </h4>
            {(suggestion.feedback_for_student.length > DATA_LIMITS.gradebookTeacherFeedback ||
              suggestion.feedback_for_student.includes(AI_TRUNCATION_MARKER)) && (
              <ContentLimitNotice className="mb-2" />
            )}
            <p className="text-sm text-foreground bg-purple-50/50 dark:bg-purple-950/20 p-4 rounded-md border border-purple-100 dark:border-purple-900 leading-relaxed">{suggestion.feedback_for_student}</p>
          </div>

          {/* Register in Gradebook */}
          {studentId && (
            <div className="border-t border-border pt-5 space-y-3">
              <h4 className="font-semibold text-sm text-muted-foreground uppercase tracking-wider flex items-center gap-2">
                <BookOpen className="w-4 h-4" /> Registrar en libro de notas
              </h4>
              {evaluations.filter(ev => ev.courses?.id === courseId).length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No tienes evaluaciones para este curso.{" "}
                  <Link href="/app/evaluaciones" className="underline hover:text-foreground">Crea una evaluación</Link>{" "}
                  para poder registrar la nota aquí.
                </p>
              ) : (
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs">Evaluación</Label>
                    <select
                      className="w-full border border-border rounded-md px-3 py-2 text-sm bg-card"
                      value={targetEvaluationId}
                      onChange={(e) => { setTargetEvaluationId(e.target.value); setRegistered(false); }}
                      disabled={registering || registered}
                    >
                      <option value="">-- Selecciona la evaluación del alumno --</option>
                      {evaluations
                        .filter(ev => ev.courses?.id === courseId)
                        .map(ev => (
                          <option key={ev.id} value={ev.id}>{ev.title}</option>
                        ))
                      }
                    </select>
                  </div>
                  {registered ? (
                    <div className="flex items-center gap-2 text-sm text-green-700 bg-green-50 border border-green-200 rounded px-3 py-2">
                      <CheckCircle className="w-4 h-4" />
                      Nota registrada en el libro de notas.
                    </div>
                  ) : (
                    <Button
                      type="button"
                      onClick={onRegisterInGradebook}
                      disabled={!targetEvaluationId || registering}
                      className="gap-2 bg-green-600 hover:bg-green-700 text-white"
                    >
                      {registering ? <Loader2 className="w-4 h-4 animate-spin" /> : <BookOpen className="w-4 h-4" />}
                      Aprobar y registrar nota
                    </Button>
                  )}
                  {!targetEvaluationId && !registered && (
                    <p className="text-xs text-muted-foreground">
                      Selecciona la evaluación en la que está inscrito el alumno para registrar la nota.
                    </p>
                  )}
                </div>
              )}
            </div>
          )}
        </CardContent>
        <CardFooter className="flex justify-between border-t border-border bg-muted/50 pt-6">
          <Button variant="outline" onClick={onNewEvaluation}>
            Nueva Evaluación
          </Button>
          <Button type="button" onClick={onSave} disabled={saving} className="gap-2">
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            Guardar Evaluación
          </Button>
        </CardFooter>
      </Card>
    </>
  );
}
