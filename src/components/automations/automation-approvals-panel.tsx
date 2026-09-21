"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ShieldCheck, Check, X, Clock } from "lucide-react";
import { AutomationApprovalRecord } from "@/lib/domains/automation/automation-service";
import { resolveApprovalAction } from "@/app/actions/automations";

interface AutomationApprovalsPanelProps {
  approvals: AutomationApprovalRecord[];
  onApprovalResolved?: () => void;
}

const ACTION_DESCRIPTIONS: Record<string, string> = {
  "communication.send_whatsapp_template": "Envío de plantilla de WhatsApp a apoderado",
  "communication.send_email_report": "Envío de correo con informe a apoderado",
  "alert.create_teacher_alert": "Creación de alerta docente en el sistema",
  "task.create_teacher_task": "Creación de tarea pendiente en agenda docente",
  "ai.draft_progress_summary": "Generación de borrador pedagógico con IA",
};

export function AutomationApprovalsPanel({
  approvals,
  onApprovalResolved,
}: AutomationApprovalsPanelProps) {
  const [processingId, setProcessingId] = useState<string | null>(null);

  async function handleDecision(approvalId: string, decision: "APPROVED" | "REJECTED") {
    setProcessingId(approvalId);
    try {
      await resolveApprovalAction(approvalId, decision);
      toast.success(
        decision === "APPROVED"
          ? "Acción aprobada para ejecución."
          : "Acción rechazada y cancelada."
      );
      if (onApprovalResolved) {
        onApprovalResolved();
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error al procesar la aprobación.");
    } finally {
      setProcessingId(null);
    }
  }

  if (approvals.length === 0) {
    return (
      <div
        data-testid="approvals-empty-state"
        className="text-center py-12 border rounded-xl bg-card text-muted-foreground space-y-2"
      >
        <ShieldCheck className="w-8 h-8 mx-auto text-emerald-600/70" />
        <h3 className="font-semibold text-foreground text-sm">Todo al día</h3>
        <p className="text-xs max-w-sm mx-auto">
          No tienes acciones automatizadas pendientes de revisión docente. Las automatizaciones con requisito de aprobación solicitarán tu confirmación aquí antes de ejecutarse.
        </p>
      </div>
    );
  }

  return (
    <div data-testid="approvals-panel" className="space-y-3">
      <div className="bg-blue-50/70 border border-blue-200 rounded-lg p-3 text-xs text-blue-900 flex items-start gap-2.5">
        <ShieldCheck className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
        <div>
          <span className="font-semibold">Control Docente Activo (Human-in-the-Loop):</span>
          <p className="text-blue-800/90 mt-0.5">
            Las siguientes acciones fueron generadas por automatizaciones configuradas con aprobación previa obligatoria. Ningún mensaje o cambio sensible ocurrirá sin tu autorización explícita.
          </p>
        </div>
      </div>

      <div className="space-y-2.5">
        {approvals.map((item) => {
          const actionText = ACTION_DESCRIPTIONS[item.actionType] || item.actionType;
          const isBusy = processingId === item.approvalId;

          return (
            <div
              key={item.approvalId}
              data-testid={`approval-item-${item.approvalId}`}
              className="border rounded-xl p-4 bg-card flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-2xs"
            >
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <Badge variant="outline" className="text-2xs font-medium">
                    {item.actionType}
                  </Badge>
                  <Badge className="bg-amber-100 text-amber-800 border-amber-200 text-2xs gap-1 font-medium hover:bg-amber-100">
                    <Clock className="w-3 h-3 text-amber-600" /> Pendiente de revisión
                  </Badge>
                </div>
                <h4 className="font-medium text-sm text-foreground">{actionText}</h4>
                <div className="text-2xs text-muted-foreground flex items-center gap-3">
                  <span>
                    Generada:{" "}
                    {new Date(item.createdAt).toLocaleDateString("es-CL", {
                      day: "2-digit",
                      month: "2-digit",
                      year: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                  {item.expiresAt && (
                    <span className="text-amber-700">
                      Expira:{" "}
                      {new Date(item.expiresAt).toLocaleDateString("es-CL", {
                        day: "2-digit",
                        month: "2-digit",
                      })}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <Button
                  size="sm"
                  variant="outline"
                  data-testid={`btn-reject-${item.approvalId}`}
                  disabled={isBusy}
                  onClick={() => handleDecision(item.approvalId, "REJECTED")}
                  className="text-rose-600 hover:text-rose-700 hover:bg-rose-50 border-rose-200 gap-1 text-xs"
                >
                  <X className="w-3.5 h-3.5" />
                  Rechazar
                </Button>
                <Button
                  size="sm"
                  data-testid={`btn-approve-${item.approvalId}`}
                  disabled={isBusy}
                  onClick={() => handleDecision(item.approvalId, "APPROVED")}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1 text-xs"
                >
                  <Check className="w-3.5 h-3.5" />
                  Aprobar
                </Button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
