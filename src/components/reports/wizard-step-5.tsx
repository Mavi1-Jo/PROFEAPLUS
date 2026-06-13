import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Copy, FileDown, Loader2, Save, Sparkles } from "lucide-react";

interface WizardStep5Props {
  editedReport: string;
  setEditedReport: (report: string) => void;
  generatedReport: string;
  saving: boolean;
  onReset: () => void;
  onCopy: () => void;
  onExportPDF: () => void;
  onSave: () => void;
  authDialog?: React.ReactNode;
}

export function WizardStep5({
  editedReport,
  setEditedReport,
  generatedReport,
  saving,
  onReset,
  onCopy,
  onExportPDF,
  onSave,
  authDialog,
}: WizardStep5Props) {
  return (
    <>
      {authDialog}
      <Card className="shadow-sm border-green-200">
        <CardHeader className="bg-green-50/50 dark:bg-green-950/30 rounded-t-xl border-b border-green-100 dark:border-green-900">
          <CardTitle className="text-green-700 dark:text-green-400 flex items-center gap-2">
            <Sparkles className="w-5 h-5" /> Informe Generado
          </CardTitle>
          <CardDescription className="text-green-600/80 dark:text-green-300">
            Puedes editar el texto antes de guardarlo o exportarlo. ¡Siempre tienes la última palabra!
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-6">
          <Textarea
            className="min-h-[300px] text-base leading-relaxed"
            value={editedReport}
            onChange={(e) => setEditedReport(e.target.value)}
          />
        </CardContent>
        <CardFooter className="flex flex-wrap gap-3 justify-between border-t border-border bg-muted/50 pt-6">
          <div className="flex gap-2">
            <Button variant="outline" onClick={onReset}>
              Nuevo Informe
            </Button>
            <Button variant="outline" onClick={() => setEditedReport(generatedReport)}>
              Restaurar Original
            </Button>
          </div>
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={onCopy} className="gap-2">
              <Copy className="w-4 h-4" /> Copiar
            </Button>
            <Button type="button" variant="outline" onClick={onExportPDF} className="gap-2">
              <FileDown className="w-4 h-4" /> Exportar PDF
            </Button>
            <Button type="button" onClick={onSave} disabled={saving} className="gap-2">
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              Guardar
            </Button>
          </div>
        </CardFooter>
      </Card>
    </>
  );
}
