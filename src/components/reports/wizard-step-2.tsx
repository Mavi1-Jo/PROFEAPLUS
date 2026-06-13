import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Loader2, Sparkles } from "lucide-react";
import { AiCreditModeSelector } from "@/components/ai-credits/ai-credit-mode-selector";
import type { CreditMode } from "@/components/ai-credits/ai-credit-mode-selector";
import { AiCreditEstimateBox } from "@/components/ai-credits/ai-credit-estimate-box";
import type { AiOperationEstimate } from "@/app/actions/ai-credits-ui";
import { AiCreditConfirmationPreference } from "@/components/ai-credits/ai-credit-confirmation-preference";

interface WizardStep2Props {
  context: string;
  setContext: (context: string) => void;
  selectedMode: CreditMode;
  setSelectedMode: (mode: CreditMode) => void;
  estimateData: Pick<AiOperationEstimate, "hasAhorroMode" | "hasCompletoMode"> | null;
  setEstimateData: (data: Pick<AiOperationEstimate, "hasAhorroMode" | "hasCompletoMode"> | null) => void;
  confirmBeforeGenerate: boolean;
  setConfirmBeforeGenerate: (confirm: boolean) => void;
  onBack: () => void;
  onGenerate: () => void;
  loading: boolean;
  authDialog?: React.ReactNode;
}

export function WizardStep2({
  context,
  setContext,
  selectedMode,
  setSelectedMode,
  estimateData,
  setEstimateData,
  confirmBeforeGenerate,
  setConfirmBeforeGenerate,
  onBack,
  onGenerate,
  loading,
  authDialog,
}: WizardStep2Props) {
  return (
    <>
      {authDialog}
      <Card className="shadow-sm">
        <CardHeader>
          <CardTitle>Paso 2: Contexto Adicional</CardTitle>
          <CardDescription>
            Agrega instrucciones o contexto extra para guiar la redacción del informe (opcional).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Textarea
            placeholder="Ej: El alumno mejoró notablemente en comprensión lectora pero necesita reforzar producción escrita. Lidera actividades grupales."
            className="min-h-[150px] resize-none text-base"
            value={context}
            onChange={(e) => setContext(e.target.value)}
          />
          <AiCreditModeSelector
            selectedMode={selectedMode}
            onModeChange={setSelectedMode}
            hasAhorroMode={estimateData?.hasAhorroMode ?? false}
            hasCompletoMode={estimateData?.hasCompletoMode ?? false}
          />
          <AiCreditEstimateBox
            operationType="generate_report_full"
            mode={selectedMode}
            onEstimateLoaded={setEstimateData}
          />
          <AiCreditConfirmationPreference
            checked={confirmBeforeGenerate}
            onChange={setConfirmBeforeGenerate}
          />
        </CardContent>
        <CardFooter className="flex justify-between">
          <Button type="button" variant="outline" onClick={onBack}>Atrás</Button>
          <Button type="button" onClick={onGenerate} disabled={loading} className="gap-2">
            {loading ? (
              <><Loader2 className="w-4 h-4 animate-spin" /> Verificando...</>
            ) : (
              <><Sparkles className="w-4 h-4" /> Generar Informe</>
            )}
          </Button>
        </CardFooter>
      </Card>
    </>
  );
}
