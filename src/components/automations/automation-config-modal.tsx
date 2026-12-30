"use client";

import { ENGINE_NOT_CONNECTED_MESSAGE } from "@/lib/automation/engine/engine-connection";
import { useState, useEffect } from "react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Zap,
  ShieldCheck,
  Play,
  Pause,
  Lock,
  Layers,
  ShieldAlert,
} from "lucide-react";
import {
  AutomationCatalogItem,
  DryRunSimulationResult,
} from "@/lib/domains/automation/automation-service";
import {
  createOrActivateAutomationAction,
  simulateDryRunAction,
} from "@/app/actions/automations";

interface AutomationConfigModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  template: AutomationCatalogItem | null;
  courses: Array<{ id: string; name: string }>;
  onSuccess?: () => void;
}

export function AutomationConfigModal({
  open,
  onOpenChange,
  template,
  courses,
  onSuccess,
}: AutomationConfigModalProps) {
  const [courseId, setCourseId] = useState<string>("");
  const [approvalPreference, setApprovalPreference] = useState<
    "ALWAYS_HUMAN_APPROVAL" | "AUTO_ALLOWED" | "POLICY_OPTIONAL"
  >("ALWAYS_HUMAN_APPROVAL");
  const [activeTab, setActiveTab] = useState<"config" | "preview">("config");
  const [simulation, setSimulation] = useState<DryRunSimulationResult | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (template) {
      setApprovalPreference(
        template.approvalPreference === "AUTO_ALLOWED" || template.approvalPreference === "POLICY_OPTIONAL"
          ? template.approvalPreference
          : "ALWAYS_HUMAN_APPROVAL"
      );
      if (courses.length > 0 && !courseId) {
        setCourseId(courses[0].id);
      }
      // Run safe dry run simulation
      const selectedCourse = courses.find((c) => c.id === courseId);
      simulateDryRunAction(template.id, selectedCourse?.name).then(setSimulation).catch(() => null);
    }
  }, [template, courseId, courses]);

  if (!template) return null;

  const isExecutable = template.executability === "E2E_EXECUTABLE";
  const sinMotor = template.blockerReason === ENGINE_NOT_CONNECTED_MESSAGE;

  async function handleActivate(status: "ENABLED" | "PAUSED" = "ENABLED") {
    if (!template) return;
    if (!isExecutable && status === "ENABLED") {
      toast.error("Esta automatización estará disponible próximamente.");
      return;
    }

    setSubmitting(true);
    try {
      await createOrActivateAutomationAction({
        templateId: template.id,
        courseId: courseId || undefined,
        approvalPreference,
        status,
      });

      toast.success(
        status === "ENABLED"
          ? `Automatización '${template.name}' activada con éxito.`
          : `Automatización guardada como pausada.`
      );
      onOpenChange(false);
      onSuccess?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error al guardar la automatización");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-testid="config-modal-root" className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center gap-2 mb-1 flex-wrap">
            <Badge variant="secondary" className="text-2xs">
              {template.categoryLabel}
            </Badge>
            {isExecutable ? (
              <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200 text-2xs">
                Disponible para activar
              </Badge>
            ) : (
              <Badge variant="outline" className="bg-muted text-muted-foreground border-border text-2xs">
                Próximamente
              </Badge>
            )}
          </div>
          <DialogTitle className="text-xl font-bold flex items-center gap-2">
            <Zap className="w-5 h-5 text-primary" />
            {template.name}
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground mt-1">
            {template.description}
          </DialogDescription>
        </DialogHeader>

        {/* Tab switch: Configuración vs Vista previa */}
        <div className="flex border-b border-border my-2">
          <button
            type="button"
            data-testid="modal-tab-config"
            className={`py-2 px-4 text-xs font-medium border-b-2 transition-colors ${
              activeTab === "config"
                ? "border-primary text-primary font-semibold"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
            onClick={() => setActiveTab("config")}
          >
            Configuración y Reglas
          </button>
          <button
            type="button"
            data-testid="modal-tab-preview"
            className={`py-2 px-4 text-xs font-medium border-b-2 transition-colors ${
              activeTab === "preview"
                ? "border-primary text-primary font-semibold"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
            onClick={() => setActiveTab("preview")}
          >
            Vista Previa y Simulación Segura
          </button>
        </div>

        {activeTab === "config" ? (
          <div className="space-y-4 py-2 text-sm">
            {/* Fail-closed blocker notice if not executable */}
            {!isExecutable && (
              <div
                data-testid="blocked-notice"
                className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-xs space-y-1"
              >
                <div className="font-semibold flex items-center gap-1.5 text-amber-900">
                  <Lock className="w-4 h-4 text-amber-700" />
                  {sinMotor ? "Aún no se ejecuta sola" : "Flujo disponible próximamente"}
                </div>
                <p>
                  {sinMotor
                    ? "Hoy puedes ver cómo funciona y su simulación; la activaremos cuando esté conectada."
                    : "Esta automatización se encuentra en preparación y estará disponible próximamente para activación directa. Puedes revisar cómo funciona y consultar su simulación en esta ventana."}
                </p>
                <span className="sr-only">política fail-closed activa</span>
              </div>
            )}

            {/* Workflow steps breakdown */}
            <div className="p-3 rounded-lg bg-muted/40 border border-border/80 text-xs space-y-2">
              <span className="font-semibold text-foreground flex items-center gap-1.5">
                <Layers className="w-4 h-4 text-primary" />
                Cómo funciona este flujo:
              </span>
              <div className="space-y-1.5 text-muted-foreground pl-1">
                <div>
                  <strong className="text-foreground">1. ¿Cuándo se activa?:</strong> {template.triggerDescription}
                </div>
                <div>
                  <strong className="text-foreground">2. ¿Qué prepara Profe A+?:</strong> {template.actionsDescription}
                </div>
                <div>
                  <strong className="text-foreground">3. Beneficio pedagógico:</strong> {template.expectedOutcome}
                </div>
              </div>
            </div>

            {/* Course scope selector */}
            <div className="space-y-1.5">
              <Label htmlFor="auto-course" className="text-xs font-semibold">
                Curso asociado (Opcional):
              </Label>
              {courses.length > 0 ? (
                <select
                  id="auto-course"
                  value={courseId}
                  onChange={(e) => setCourseId(e.target.value)}
                  className="w-full h-9 rounded-md border border-input bg-background px-3 py-1 text-xs shadow-2xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                >
                  <option value="">Aplica a todos mis cursos</option>
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              ) : (
                <p className="text-xs text-muted-foreground italic">
                  No tienes cursos registrados. La automatización aplicará a tus cursos futuros.
                </p>
              )}
            </div>

            {/* Approval preference selector */}
            <div className="space-y-2">
              <Label className="text-xs font-semibold">
                Tu aprobación antes de enviar
              </Label>
              <div className="space-y-2">
                {template.approvalPreference === "POLICY_OPTIONAL" ? (
                  // Flujos que solo dejan borradores y pendientes (ej. seguimiento de entregas): nada sale
                  // sin que el docente lo revise y lo envíe él mismo desde sus Comunicaciones.
                  <label className="flex items-start gap-2.5 p-2.5 rounded-lg border border-border bg-card cursor-pointer hover:border-primary/50 text-xs">
                    <input
                      type="radio"
                      name="approval"
                      data-testid="approval-drafts-only"
                      checked={approvalPreference === "POLICY_OPTIONAL"}
                      onChange={() => setApprovalPreference("POLICY_OPTIONAL")}
                      className="mt-0.5"
                    />
                    <div>
                      <span className="font-semibold text-foreground flex items-center gap-1.5">
                        <ShieldCheck className="w-3.5 h-3.5 text-blue-600" />
                        Deja borradores y pendientes para que los revises (Recomendado)
                      </span>
                      <p className="text-muted-foreground text-2xs mt-0.5">
                        Profe A+ prepara el borrador y te avisa. No envía nada: tú lo revisas y lo envías cuando quieras.
                      </p>
                    </div>
                  </label>
                ) : (
                <label className="flex items-start gap-2.5 p-2.5 rounded-lg border border-border bg-card cursor-pointer hover:border-primary/50 text-xs">
                  <input
                    type="radio"
                    name="approval"
                    checked={approvalPreference === "ALWAYS_HUMAN_APPROVAL"}
                    onChange={() => setApprovalPreference("ALWAYS_HUMAN_APPROVAL")}
                    className="mt-0.5"
                  />
                  <div>
                    <span className="font-semibold text-foreground flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-blue-600" />
                      Requiere mi aprobación antes de enviar o guardar (Recomendado)
                    </span>
                    <p className="text-muted-foreground text-2xs mt-0.5">
                      Profe A+ prepara el borrador y te avisa para que lo revises. Nada se envía sin tu aprobación.
                    </p>
                  </div>
                </label>
                )}

                {template.approvalPreference === "AUTO_ALLOWED" && (
                  <label className="flex items-start gap-2.5 p-2.5 rounded-lg border border-border bg-card cursor-pointer hover:border-primary/50 text-xs">
                    <input
                      type="radio"
                      name="approval"
                      checked={approvalPreference === "AUTO_ALLOWED"}
                      onChange={() => setApprovalPreference("AUTO_ALLOWED")}
                      className="mt-0.5"
                    />
                    <div>
                      <span className="font-semibold text-foreground flex items-center gap-1.5">
                        <Zap className="w-3.5 h-3.5 text-amber-500" />
                        Ejecución directa sin confirmación previa
                      </span>
                      <p className="text-muted-foreground text-2xs mt-0.5">
                        Solo para acciones de bajo riesgo interno (ej. registro de tareas o alertas privadas).
                      </p>
                    </div>
                  </label>
                )}
              </div>
            </div>
          </div>
        ) : (
          /* Preview / Dry Run Tab */
          <div className="space-y-4 py-2 text-xs">
            <div className="p-3 rounded-lg bg-emerald-50/80 border border-emerald-200 text-emerald-900 text-xs space-y-1">
              <div className="font-semibold flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-700" />
                Simulación en Modo Seguro Verificada
              </div>
              <p className="text-emerald-800 text-2xs">
                Esta simulación muestra lo que ocurriría cuando el evento se active, sin enviar mensajes reales, sin costo de IA ni cambios permanentes.
              </p>
            </div>

            {simulation ? (
              <div className="space-y-3">
                <div className="p-3 rounded-lg bg-card border border-border space-y-2">
                  <span className="font-semibold text-foreground text-xs">1. ¿Cuándo inicia?:</span>
                  <p className="text-muted-foreground pl-2">{simulation.trigger.description}</p>

                  <span className="font-semibold text-foreground text-xs block pt-1">2. ¿Qué condición debe cumplirse?:</span>
                  <p className="text-muted-foreground pl-2">{simulation.conditionSummary}</p>

                  <span className="font-semibold text-foreground text-xs block pt-1">3. ¿Qué prepara Profe A+?:</span>
                  <div className="space-y-2 pl-2">
                    {simulation.simulatedSteps.map((s, idx) => (
                      <div key={idx} className="p-2 rounded bg-muted/40 border border-border/60 text-2xs space-y-1">
                        <div className="font-semibold text-foreground flex items-center gap-1.5">
                          <span>Paso {idx + 1}: {s.actionDescription}</span>
                          {s.requiresApproval && (
                            <Badge className="text-3xs bg-blue-100 text-blue-800">Requiere aprobación</Badge>
                          )}
                        </div>
                        <p className="text-muted-foreground italic">Resultado previsto: {s.simulatedOutput}</p>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="p-3 rounded-lg bg-muted/30 border border-border/80 space-y-1.5">
                  <span className="font-semibold text-foreground text-2xs flex items-center gap-1 text-primary">
                    <ShieldAlert className="w-3.5 h-3.5" /> Garantías de Seguridad PROFE A+:
                  </span>
                  <ul className="space-y-0.5 text-2xs text-muted-foreground list-disc pl-4">
                    {simulation.safetyGuarantees.map((g, i) => (
                      <li key={i}>{g.replace(/\s*\(Safe-Off\)/gi, "").replace(/Safe-Off/gi, "")}</li>
                    ))}
                  </ul>
                </div>
              </div>
            ) : (
              <div className="text-center py-6 text-muted-foreground">
                Cargando simulación...
              </div>
            )}
          </div>
        )}

        <DialogFooter className="gap-2 sm:gap-0 pt-2 border-t border-border">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onOpenChange(false)}
            disabled={submitting}
            className="text-xs"
          >
            Cerrar
          </Button>

          {isExecutable && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              data-testid="btn-save-paused"
              disabled={submitting}
              onClick={() => handleActivate("PAUSED")}
              className="text-xs gap-1.5"
            >
              <Pause className="w-3.5 h-3.5 text-amber-600" />
              Guardar como Pausada
            </Button>
          )}

          <Button
            type="button"
            size="sm"
            data-testid="btn-activate-automation"
            disabled={!isExecutable || submitting}
            onClick={() => handleActivate("ENABLED")}
            className="text-xs gap-1.5"
          >
            <Play className="w-3.5 h-3.5" />
            {submitting ? "Activando..." : "Activar Automatización"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
