"use client";

import { Badge } from "@/components/ui/badge";
import { CheckCircle2, XCircle, Clock, AlertTriangle, PlayCircle } from "lucide-react";
import { AutomationExecutionRecord } from "@/lib/domains/automation/automation-service";
import { describeTriggerIdentity } from "@/lib/domains/automation/trigger-labels";

interface AutomationHistoryTableProps {
  executions: AutomationExecutionRecord[];
}

export function AutomationHistoryTable({ executions }: AutomationHistoryTableProps) {
  if (executions.length === 0) {
    return (
      <div
        data-testid="history-empty-state"
        className="text-center py-12 border rounded-xl bg-card text-muted-foreground space-y-2"
      >
        <Clock className="w-8 h-8 mx-auto text-muted-foreground/60" />
        <h3 className="font-semibold text-foreground text-sm">Sin ejecuciones recientes</h3>
        <p className="text-xs max-w-sm mx-auto">
          Cuando tus automatizaciones activas procesen eventos (asistencia, calificaciones o tareas), aquí aparecerá el registro auditable de cada ejecución.
        </p>
      </div>
    );
  }

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "COMPLETED":
        return (
          <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200 text-2xs gap-1 font-medium hover:bg-emerald-100">
            <CheckCircle2 className="w-3 h-3 text-emerald-600" /> Completada
          </Badge>
        );
      case "FAILED":
        return (
          <Badge className="bg-rose-100 text-rose-800 border-rose-200 text-2xs gap-1 font-medium hover:bg-rose-100">
            <XCircle className="w-3 h-3 text-rose-600" /> Error
          </Badge>
        );
      case "RUNNING":
        return (
          <Badge className="bg-blue-100 text-blue-800 border-blue-200 text-2xs gap-1 font-medium hover:bg-blue-100">
            <PlayCircle className="w-3 h-3 text-blue-600 animate-spin" /> En curso
          </Badge>
        );
      case "WAITING_FOR_APPROVAL":
        return (
          <Badge className="bg-amber-100 text-amber-800 border-amber-200 text-2xs gap-1 font-medium hover:bg-amber-100">
            <Clock className="w-3 h-3 text-amber-600" /> Esperando aprobación
          </Badge>
        );
      default:
        return (
          <Badge variant="outline" className="text-2xs">
            {status}
          </Badge>
        );
    }
  };

  return (
    <div data-testid="automation-history-table" className="border rounded-xl bg-card overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-xs text-left">
          <thead className="bg-muted/40 text-muted-foreground uppercase text-2xs tracking-wider border-b">
            <tr>
              <th scope="col" className="px-4 py-3 font-semibold">Automatización</th>
              <th scope="col" className="px-4 py-3 font-semibold">Momento de inicio</th>
              <th scope="col" className="px-4 py-3 font-semibold">Estado</th>
              <th scope="col" className="px-4 py-3 font-semibold">Fecha</th>
              <th scope="col" className="px-4 py-3 font-semibold">Resultado</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60">
            {executions.map((exec) => (
              <tr
                key={exec.executionId}
                data-testid={`history-row-${exec.executionId}`}
                className="hover:bg-muted/30 transition-colors"
              >
                <td className="px-4 py-3 font-medium text-foreground">
                  <div className="max-w-[200px] truncate" title={exec.definitionName}>
                    {exec.definitionName}
                  </div>
                </td>
                <td className="px-4 py-3 text-muted-foreground">
                  <span data-testid={`history-trigger-${exec.executionId}`}>{describeTriggerIdentity(exec.triggerIdentity)}</span>
                </td>
                <td className="px-4 py-3">
                  {getStatusBadge(exec.status)}
                </td>
                <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">
                  {new Date(exec.createdAt).toLocaleString("es-CL", {
                    day: "2-digit",
                    month: "2-digit",
                    year: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </td>
                <td className="px-4 py-3 text-muted-foreground">
                  {exec.status === "FAILED" ? (
                    <div data-testid={`history-result-${exec.executionId}`} className="flex items-center gap-1 text-rose-600 max-w-[250px]">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>No se pudo completar. Revisa la automatización o inténtalo de nuevo más tarde.</span>
                    </div>
                  ) : exec.status === "COMPLETED" ? (
                    <span data-testid={`history-result-${exec.executionId}`} className="text-muted-foreground">Ejecución exitosa</span>
                  ) : (
                    <span data-testid={`history-result-${exec.executionId}`} className="text-muted-foreground">En proceso</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
