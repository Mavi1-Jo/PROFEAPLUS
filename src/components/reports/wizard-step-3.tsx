import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Bot, CheckCircle, Loader2 } from "lucide-react";

interface WizardStep3Props {
  agentLogs: string[];
  loading: boolean;
  awaitingApproval: boolean;
  draftBody: string;
  humanFeedback: string;
  setHumanFeedback: (feedback: string) => void;
  onSubmitFeedback: (approve: boolean) => void;
  authDialog?: React.ReactNode;
}

export function WizardStep3({
  agentLogs,
  loading,
  awaitingApproval,
  draftBody,
  humanFeedback,
  setHumanFeedback,
  onSubmitFeedback,
  authDialog,
}: WizardStep3Props) {
  return (
    <>
      {authDialog}
      <Card className="shadow-sm border-blue-200">
        <CardHeader className="bg-blue-50/50 dark:bg-blue-950/30 rounded-t-xl border-b border-blue-100 dark:border-blue-900">
          <CardTitle className="text-blue-700 dark:text-blue-400 flex items-center gap-2">
            <Bot className="w-5 h-5" /> Sistema Multiagente
          </CardTitle>
          <CardDescription className="text-blue-600/80 dark:text-blue-300">
            Los agentes de IA están redactando y revisando tu informe...
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-6 space-y-4">
          {/* Progress Logs */}
          <div className="space-y-2 max-h-[200px] overflow-y-auto">
            {agentLogs.map((log, i) => (
              <div key={i} className="flex items-start gap-2 text-sm">
                <CheckCircle className="w-4 h-4 text-green-500 mt-0.5 shrink-0" />
                <span className="text-foreground">{log}</span>
              </div>
            ))}
            {loading && !awaitingApproval && (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Procesando...</span>
              </div>
            )}
          </div>

          {/* Draft Preview */}
          {draftBody && (
            <div className="mt-4 p-4 bg-muted/50 rounded-lg border">
              <p className="text-xs font-semibold text-muted-foreground mb-2 uppercase">Borrador actual</p>
              <p className="text-sm text-foreground whitespace-pre-wrap">{draftBody}</p>
            </div>
          )}

          {/* HITL: Teacher Feedback */}
          {awaitingApproval && (
            <div className="mt-4 p-4 bg-amber-50 dark:bg-amber-950/30 rounded-lg border border-amber-200 dark:border-amber-800 space-y-3">
              <p className="text-sm font-semibold text-amber-700 dark:text-amber-400">
                📋 El borrador está listo para tu revisión
              </p>
              <Textarea
                placeholder="¿Quieres ajustar algo? Escribe tus instrucciones aquí, o aprueba directamente."
                className="min-h-[80px] text-sm"
                value={humanFeedback}
                onChange={(e) => setHumanFeedback(e.target.value)}
              />
              <div className="flex gap-2 justify-end">
                <Button
                  variant="outline"
                  onClick={() => onSubmitFeedback(false)}
                  disabled={!humanFeedback.trim() || loading}
                  className="gap-2"
                >
                  ✍️ Enviar Corrección
                </Button>
                <Button
                  onClick={() => onSubmitFeedback(true)}
                  disabled={loading}
                  className="gap-2"
                >
                  ✅ Aprobar Informe
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </>
  );
}
