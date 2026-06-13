import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { AISuggestion } from "./types";
import { Loader2, ThumbsUp, AlertTriangle, MessageCircle, CheckCircle, Bot, UserCheck, Send } from "lucide-react";
import { ReactNode } from "react";
import { AI_TRUNCATION_MARKER, DATA_LIMITS } from "@/lib/data-limits";
import { ContentLimitNotice } from "@/components/shared/content-limit-notice";

interface Step3ReviewProps {
  authDialog: ReactNode;
  loading: boolean;
  isResuming: boolean;
  agentStep: string;
  agentLogs: string[];
  logsEndRef: React.RefObject<HTMLDivElement | null>;
  draftSuggestion: AISuggestion | null;
  humanComment: string;
  setHumanComment: (val: string) => void;
  onCancel: () => void;
  onResumeWithFeedback: (feedback: string) => void;
}

export function Step3Review({
  authDialog,
  loading, isResuming, agentStep, agentLogs, logsEndRef,
  draftSuggestion, humanComment, setHumanComment,
  onCancel, onResumeWithFeedback
}: Step3ReviewProps) {
  return (
    <>
      {authDialog}
      <div className="space-y-4">
        {/* Agent Progress Card */}
        <Card className="shadow-sm border-indigo-200 dark:border-indigo-800">
          <CardHeader className="bg-indigo-50/50 dark:bg-indigo-950/30 rounded-t-xl border-b border-indigo-100 dark:border-indigo-900">
            <CardTitle className="text-indigo-700 dark:text-indigo-400 flex items-center gap-2 text-base">
              <Bot className="w-5 h-5" />
              Sistema Multiagente
            </CardTitle>
            <CardDescription>
              {loading || isResuming
                ? <span className="flex items-center gap-2"><Loader2 className="w-3 h-3 animate-spin" /> {agentStep}</span>
                : "Evaluación lista para tu revisión."
              }
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-4">
            <div className="bg-muted/50 rounded-lg p-3 max-h-[180px] overflow-y-auto font-mono text-xs space-y-1 border border-border">
              {agentLogs.map((log, i) => (
                <div key={i} className="text-muted-foreground">
                  <span className="text-muted-foreground/50 select-none">[{i + 1}] </span>
                  {log}
                </div>
              ))}
              <div ref={logsEndRef} />
            </div>
          </CardContent>
        </Card>

        {/* Draft Preview + Human Review */}
        {draftSuggestion && !loading && (
          <Card className="shadow-sm border-amber-200 dark:border-amber-800">
            <CardHeader className="bg-amber-50/50 dark:bg-amber-950/30 rounded-t-xl border-b border-amber-100 dark:border-amber-900">
              <CardTitle className="text-amber-700 dark:text-amber-400 flex items-center gap-2">
                <UserCheck className="w-5 h-5" />
                Revisión del Profesor
              </CardTitle>
              <CardDescription>
                Este es el borrador generado por la IA. Puedes aprobarlo directamente o agregar comentarios para que los agentes lo mejoren.
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-6 space-y-5">
              {/* Draft Grade */}
              <div className="flex items-center gap-4 p-4 bg-muted rounded-lg border border-border">
                <div>
                  <Label className="text-sm text-muted-foreground uppercase tracking-wider">Nota Sugerida (Borrador)</Label>
                  <p className="text-3xl font-bold text-amber-600 dark:text-amber-400 mt-1">{draftSuggestion.suggested_grade}</p>
                </div>
              </div>

              {/* Draft Justification */}
              <div>
                <h4 className="font-semibold text-sm text-muted-foreground uppercase tracking-wider mb-2">Justificación</h4>
                <p className="text-sm text-foreground bg-muted p-3 rounded-md border border-border">{draftSuggestion.justification}</p>
              </div>

              <div className="grid md:grid-cols-2 gap-4">
                <div className="p-3 rounded-lg border bg-green-50/50 dark:bg-green-950/20">
                  <h4 className="font-semibold text-sm text-green-600 uppercase tracking-wider mb-2 flex items-center gap-1">
                    <ThumbsUp className="w-3.5 h-3.5" /> Fortalezas
                  </h4>
                  <ul className="list-disc list-inside text-sm text-foreground space-y-1">
                    {draftSuggestion.strengths.map((s, i) => <li key={i}>{s}</li>)}
                  </ul>
                </div>
                <div className="p-3 rounded-lg border bg-amber-50/50 dark:bg-amber-950/20">
                  <h4 className="font-semibold text-sm text-amber-600 uppercase tracking-wider mb-2 flex items-center gap-1">
                    <AlertTriangle className="w-3.5 h-3.5" /> Áreas de Mejora
                  </h4>
                  <ul className="list-disc list-inside text-sm text-foreground space-y-1">
                    {draftSuggestion.improvements.map((s, i) => <li key={i}>{s}</li>)}
                  </ul>
                </div>
              </div>

              {/* Feedback for student */}
              <div>
                <h4 className="font-semibold text-sm text-purple-600 uppercase tracking-wider mb-2 flex items-center gap-1">
                  <MessageCircle className="w-3.5 h-3.5" /> Retroalimentación para el Alumno
                </h4>
                {(draftSuggestion.feedback_for_student.length > DATA_LIMITS.gradebookTeacherFeedback ||
                  draftSuggestion.feedback_for_student.includes(AI_TRUNCATION_MARKER)) && (
                  <ContentLimitNotice className="mb-2" />
                )}
                <p className="text-sm bg-purple-50/50 dark:bg-purple-950/20 p-3 rounded-md border border-purple-100 dark:border-purple-900 leading-relaxed">
                  {draftSuggestion.feedback_for_student}
                </p>
              </div>

              {/* Human Feedback Input */}
              <div className="border-t border-border pt-4 space-y-3">
                <Label className="text-sm font-medium">¿Algún ajuste? (Opcional)</Label>
                <Textarea
                  placeholder='Ej: "Sube la nota a 6.0, el alumno fue creativo" o "El feedback debería ser más motivador"'
                  className="min-h-[80px] resize-none text-sm"
                  value={humanComment}
                  onChange={(e) => setHumanComment(e.target.value)}
                  disabled={isResuming}
                />
              </div>
            </CardContent>
            <CardFooter className="flex justify-between border-t border-border bg-muted/50 pt-6">
              <Button variant="outline" onClick={onCancel}>
                Cancelar
              </Button>
              <div className="flex gap-2">
                {humanComment.trim() && (
                  <Button
                    variant="outline"
                    onClick={() => onResumeWithFeedback(humanComment)}
                    disabled={isResuming}
                    className="gap-2"
                  >
                    {isResuming ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                    Enviar Corrección
                  </Button>
                )}
                <Button
                  onClick={() => onResumeWithFeedback("")}
                  disabled={isResuming}
                  className="gap-2"
                >
                  {isResuming ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle className="w-4 h-4" />}
                  {humanComment.trim() ? "Aprobar Sin Cambios" : "Aprobar y Finalizar"}
                </Button>
              </div>
            </CardFooter>
          </Card>
        )}
      </div>
    </>
  );
}
