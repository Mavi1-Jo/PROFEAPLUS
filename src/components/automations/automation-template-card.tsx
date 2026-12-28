"use client";

import { ENGINE_NOT_CONNECTED_MESSAGE } from "@/lib/automation/engine/engine-connection";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Zap, ShieldCheck, ArrowRight, AlertCircle, CheckCircle2, Clock } from "lucide-react";
import { AutomationCatalogItem } from "@/lib/domains/automation/automation-service";

interface AutomationTemplateCardProps {
  item: AutomationCatalogItem;
  onSelect: (item: AutomationCatalogItem) => void;
  onCustomize?: (item: AutomationCatalogItem) => void;
  activeStatus?: "ENABLED" | "PAUSED" | null;
}

export function AutomationTemplateCard({
  item,
  onSelect,
  onCustomize,
  activeStatus,
}: AutomationTemplateCardProps) {
  const isExecutable = item.executability === "E2E_EXECUTABLE";

  return (
    <div
      data-testid={`template-card-${item.id}`}
      className="border rounded-xl p-5 bg-card hover:border-primary/50 transition-all flex flex-col justify-between shadow-2xs space-y-4"
    >
      <div className="space-y-3">
        {/* Top Badges */}
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-1.5 flex-wrap">
            <Badge variant="secondary" className="text-2xs font-normal">
              {item.categoryLabel}
            </Badge>
            {item.requiresApproval && (
              <Badge className="text-2xs bg-blue-50 text-blue-700 border-blue-200 gap-1 font-medium hover:bg-blue-100">
                <ShieldCheck className="w-3 h-3 text-blue-600" />
                Aprobación docente
              </Badge>
            )}
          </div>

          <div>
            {activeStatus === "ENABLED" && (
              <Badge data-testid="badge-active-status" className="bg-emerald-100 text-emerald-800 border-emerald-200 text-2xs gap-1 font-medium">
                <CheckCircle2 className="w-3 h-3 text-emerald-600" /> Activa
              </Badge>
            )}
            {activeStatus === "PAUSED" && (
              <Badge data-testid="badge-paused-status" className="bg-amber-100 text-amber-800 border-amber-200 text-2xs gap-1 font-medium">
                <Clock className="w-3 h-3 text-amber-600" /> Pausada
              </Badge>
            )}
            {!activeStatus && isExecutable && (
              <Badge className="bg-emerald-50 text-emerald-700 border-emerald-200 text-2xs font-medium">
                Lista para activar
              </Badge>
            )}
            {!activeStatus && !isExecutable && (
              <Badge variant="outline" className="text-muted-foreground text-2xs font-normal bg-muted/40">
                Próximamente
              </Badge>
            )}
          </div>
        </div>

        {/* Title & Description */}
        <div>
          <h3 className="font-semibold text-base text-foreground group-hover:text-primary transition-colors flex items-center gap-2">
            <Zap className="w-4 h-4 text-primary shrink-0" />
            {item.name}
          </h3>
          <p className="text-xs text-muted-foreground mt-1.5 line-clamp-2 leading-relaxed">
            {item.description}
          </p>
        </div>

        {/* Trigger & Actions summary */}
        <div className="p-2.5 rounded-lg bg-muted/40 border border-border/60 text-xs space-y-1.5">
          <div className="text-2xs font-medium text-foreground flex items-center gap-1.5">
            <span className="text-primary font-bold">¿Cuándo inicia?:</span>
            <span className="text-muted-foreground truncate">{item.triggerDescription}</span>
          </div>
          <div className="text-2xs font-medium text-foreground flex items-center gap-1.5">
            <span className="text-emerald-600 font-bold">Profe A+ prepara:</span>
            <span className="text-muted-foreground truncate">{item.actionsDescription}</span>
          </div>
        </div>

        {/* Informative state if not yet directly executable */}
        {!isExecutable && (
          <div className="flex items-center gap-1.5 text-2xs text-muted-foreground bg-muted/30 p-2 rounded-md border border-border/50">
            <Clock className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
            <span>
              {item.blockerReason === ENGINE_NOT_CONNECTED_MESSAGE
                ? "Aún no se ejecuta sola: puedes ver cómo funciona y simularla"
                : "Próximamente disponible para activación directa"}
            </span>
          </div>
        )}
      </div>

      {/* Action Footer */}
      <div className="pt-2 border-t border-border/50 flex items-center justify-between gap-2 flex-wrap">
        <span className="text-2xs text-muted-foreground flex items-center gap-1">
          <ShieldCheck className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
          Nada se envía sin tu aprobación
        </span>
        <div className="flex items-center gap-1.5">
          {onCustomize && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              data-testid={`btn-customize-${item.id}`}
              onClick={() => onCustomize(item)}
              className="h-8 text-xs text-muted-foreground hover:text-foreground"
              title="Personalizar en Flow Builder"
            >
              Personalizar
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            variant={isExecutable ? "default" : "outline"}
            data-testid={`btn-configure-${item.id}`}
            onClick={() => onSelect(item)}
            className="h-8 text-xs gap-1.5 font-medium"
          >
            {activeStatus ? "Administrar" : isExecutable ? "Usar este flujo" : "Ver cómo funciona"}
            <ArrowRight className="w-3.5 h-3.5" />
          </Button>
        </div>
      </div>
    </div>
  );
}
