"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { updatePedagogicalReportDraft } from "@/app/actions/reports-persistence";
import { AlertCircle, CheckCircle2, Save } from "lucide-react";

export function getEditorUIState(
  initialTitle: string, initialContent: string,
  currentTitle: string, currentContent: string,
  status: "idle" | "saving" | "success" | "error"
) {
  const hasChanges = currentTitle !== initialTitle || currentContent !== initialContent;
  const isValid = currentTitle.trim().length > 0;
  
  return {
    hasChanges,
    isValid,
    isSaveDisabled: !hasChanges || status === "saving" || !isValid,
    showUnsavedIndicator: hasChanges && status !== "error",
    showSuccessIndicator: status === "success" && !hasChanges,
  };
}

interface ReportEditorProps {
  reportId: string;
  initialTitle: string;
  initialContent: string;
}

export function ReportEditor({ reportId, initialTitle, initialContent }: ReportEditorProps) {
  const [title, setTitle] = useState(initialTitle);
  const [content, setContent] = useState(initialContent);
  
  const [savedTitle, setSavedTitle] = useState(initialTitle);
  const [savedContent, setSavedContent] = useState(initialContent);
  
  const [status, setStatus] = useState<"idle" | "saving" | "success" | "error">("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  
  const [isPending, startTransition] = useTransition();

  const ui = getEditorUIState(savedTitle, savedContent, title, content, isPending ? "saving" : status);

  const handleSave = () => {
    if (ui.isSaveDisabled) return;
    
    setStatus("saving");
    setErrorMessage(null);
    
    startTransition(async () => {
      const result = await updatePedagogicalReportDraft(reportId, {
        title,
        teacherEditedContent: content
      });

      if (result.ok) {
        setSavedTitle(title);
        setSavedContent(content);
        setStatus("success");
      } else {
        setStatus("error");
        setErrorMessage(result.error.message || "Hubo un problema al guardar los cambios");
      }
    });
  };

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <label htmlFor="report-title" className="text-sm font-medium">Título del Informe</label>
        <Input 
          id="report-title"
          value={title} 
          onChange={(e) => {
            setTitle(e.target.value);
            if (status !== "idle" && status !== "error") setStatus("idle");
          }} 
          placeholder="Ej: Informe de Avance"
          disabled={isPending}
          className="text-lg font-semibold"
        />
      </div>

      <div className="space-y-2">
        <label htmlFor="report-content" className="text-sm font-medium">Contenido</label>
        <Textarea 
          id="report-content"
          value={content} 
          onChange={(e) => {
            setContent(e.target.value);
            if (status !== "idle" && status !== "error") setStatus("idle");
          }} 
          rows={15}
          placeholder="Escribe el contenido del informe aquí..."
          disabled={isPending}
        />
      </div>

      <div className="flex items-center justify-between pt-4 border-t">
        <div className="flex items-center gap-2 text-sm" role="status">
          {status === "error" && errorMessage && (
            <span className="text-destructive flex items-center gap-1">
              <AlertCircle className="w-4 h-4" /> {errorMessage}
            </span>
          )}
          {ui.showSuccessIndicator && (
            <span className="text-emerald-600 flex items-center gap-1 dark:text-emerald-400">
              <CheckCircle2 className="w-4 h-4" /> Guardado correctamente
            </span>
          )}
          {ui.showUnsavedIndicator && (
            <span className="text-muted-foreground italic">
              Cambios sin guardar
            </span>
          )}
        </div>
        <Button 
          onClick={handleSave} 
          disabled={ui.isSaveDisabled}
        >
          <Save className="w-4 h-4 mr-2" />
          {isPending ? "Guardando..." : "Guardar cambios"}
        </Button>
      </div>
    </div>
  );
}
