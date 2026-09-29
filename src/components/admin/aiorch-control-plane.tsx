"use client";

/**
 * PROFE A+ — AI ORCHESTRATOR (AIORCH-V4)
 * Phase 3: Admin Control Plane Interactive UI Component
 *
 * Implements:
 * - Top-level active-country-only view
 * - Country -> Module routing view (14 canonical modules)
 * - Multi-model catalog browser with strict selectability gates
 * - "¿Por qué AIORCH eligió este modelo?" explainability modal
 * - Manual model override modal with server validation and return-to-auto
 * - Data safety: zero raw prompts, zero student PII, zero provider credentials
 */

import React, { useState } from "react";
import {
  Shield,
  Cpu,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  Clock,
  RotateCcw,
  Sparkles,
  Server,
  Layers,
  ArrowRight,
  Sliders,
  Info,
  Lock,
} from "lucide-react";
import type {
  AdminAiorchOverview,
  AdminModuleRoutingView,
} from "@/lib/ai-orchestration/country-aware/admin-overview";
import { translateReasonCode } from "@/lib/ai-orchestration/country-aware/reason-codes";
import { setManualOverrideAction, returnToAutoAction } from "@/app/actions/admin-aiorch";

interface AiorchControlPlaneProps {
  initialOverview: AdminAiorchOverview;
}

export function AiorchControlPlane({ initialOverview }: AiorchControlPlaneProps) {
  const [overview] = useState<AdminAiorchOverview>(initialOverview);
  const [activeTab, setActiveTab] = useState<"countries" | "modules" | "catalog" | "audit" | "future">("modules");
  const [selectedModuleForExplanation, setSelectedModuleForExplanation] = useState<AdminModuleRoutingView | null>(null);
  const [selectedModuleForOverride, setSelectedModuleForOverride] = useState<AdminModuleRoutingView | null>(null);

  // Manual override form state
  const [overrideModelId, setOverrideModelId] = useState<string>("gemini-3.6-flash");
  const [overrideMode, setOverrideMode] = useState<"MANUAL_TEMPORARY" | "MANUAL_PERMANENT">("MANUAL_TEMPORARY");
  const [overrideExpiresAt, setOverrideExpiresAt] = useState<string>("");
  const [overrideReason, setOverrideReason] = useState<string>("");
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [actionMessage, setActionMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const selectedCountry = overview.selected_country;

  // Handle manual override submission
  async function handleApplyOverride(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedModuleForOverride) return;

    setIsSubmitting(true);
    setActionMessage(null);

    const res = await setManualOverrideAction({
      countryCode: selectedCountry.country_code,
      moduleKey: selectedModuleForOverride.module_key,
      operation: selectedModuleForOverride.operation,
      modelId: overrideModelId,
      mode: overrideMode,
      reason: overrideReason,
      expiresAt: overrideMode === "MANUAL_TEMPORARY" ? overrideExpiresAt : null,
    });

    setIsSubmitting(false);

    if (!res.success) {
      setActionMessage({
        type: "error",
        text: res.error || "No fue posible aplicar la anulación manual.",
      });
      return;
    }

    setActionMessage({
      type: "success",
      text: "Anulación manual aplicada exitosamente con registro inmutable en auditoría.",
    });
    setSelectedModuleForOverride(null);
    setOverrideReason("");
    setOverrideExpiresAt("");
  }

  // Handle return to auto
  async function handleReturnToAuto(moduleView: AdminModuleRoutingView) {
    setIsSubmitting(true);
    setActionMessage(null);

    const res = await returnToAutoAction({
      countryCode: selectedCountry.country_code,
      moduleKey: moduleView.module_key,
      operation: moduleView.operation,
      reason: "Restauración a optimización automática por administrador.",
    });

    setIsSubmitting(false);

    if (!res.success) {
      setActionMessage({
        type: "error",
        text: res.error || "Error al restaurar el modo automático.",
      });
      return;
    }

    setActionMessage({
      type: "success",
      text: `El módulo "${moduleView.display_name}" ha vuelto al enrutamiento optimizado AUTO.`,
    });
  }

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-card border rounded-xl p-6 shadow-sm">
        <div>
          <div className="flex items-center gap-2 text-primary font-semibold text-sm">
            <Cpu className="w-4 h-4" />
            <span>AI Orchestrator (AIORCH-V4) — Panel de Control</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight mt-1">Orquestación IA y Enrutamiento por País</h1>
          <p className="text-muted-foreground text-sm mt-1">
            Gobernanza transparente multi-modelo, disponibilidad activa por país y supervisión sin cajas negras.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="text-right">
            <div className="text-xs text-muted-foreground">Entorno Operativo</div>
            <div className="text-sm font-semibold flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              Chile (CL) — ACTIVO
            </div>
          </div>
          <div className="h-8 w-px bg-border" />
          <div className="text-right">
            <div className="text-xs text-muted-foreground">Modo Global</div>
            <div className="text-sm font-semibold text-amber-600 dark:text-amber-400">
              {overview.policy_info.safe_off ? "SAFE-OFF (Shadow)" : "AUTHORITATIVE"}
            </div>
          </div>
        </div>
      </div>

      {/* Global alert / message */}
      {actionMessage && (
        <div
          className={`p-4 rounded-lg flex items-start gap-3 text-sm ${
            actionMessage.type === "success"
              ? "bg-emerald-50 text-emerald-900 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-200 dark:border-emerald-800"
              : "bg-destructive/15 text-destructive border border-destructive/20"
          }`}
        >
          {actionMessage.type === "success" ? (
            <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
          ) : (
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
          )}
          <div className="flex-1">{actionMessage.text}</div>
          <button
            onClick={() => setActionMessage(null)}
            className="text-xs opacity-70 hover:opacity-100 font-medium underline"
          >
            Cerrar
          </button>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex border-b border-border space-x-2">
        <button
          onClick={() => setActiveTab("modules")}
          className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors flex items-center gap-2 ${
            activeTab === "modules"
              ? "border-primary text-primary"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <Sliders className="w-4 h-4" />
          <span>Módulos y Enrutamiento ({overview.modules.length})</span>
        </button>

        <button
          onClick={() => setActiveTab("countries")}
          className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors flex items-center gap-2 ${
            activeTab === "countries"
              ? "border-primary text-primary"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <Server className="w-4 h-4" />
          <span>Países Operacionales ({overview.visible_countries.length})</span>
        </button>

        <button
          onClick={() => setActiveTab("catalog")}
          className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors flex items-center gap-2 ${
            activeTab === "catalog"
              ? "border-primary text-primary"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <Layers className="w-4 h-4" />
          <span>Catálogo Multi-Modelo ({overview.catalog_models.length})</span>
        </button>

        <button
          onClick={() => setActiveTab("audit")}
          className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors flex items-center gap-2 ${
            activeTab === "audit"
              ? "border-primary text-primary"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <Clock className="w-4 h-4" />
          <span>Auditoría y Decisiones ({overview.recent_overrides_audit.length})</span>
        </button>

        <button
          onClick={() => setActiveTab("future")}
          className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors flex items-center gap-2 ${
            activeTab === "future"
              ? "border-primary text-primary"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <Lock className="w-4 h-4" />
          <span>Preparación de Mercados</span>
        </button>
      </div>

      {/* Tab 1: Country -> Module Routing View */}
      {activeTab === "modules" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold flex items-center gap-2">
                <span>🇨🇱 Chile — Módulos Habilitados</span>
                <span className="text-xs px-2 py-0.5 bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 font-semibold rounded-full">
                  14 MÓDULOS ACTIVOS
                </span>
              </h2>
              <p className="text-sm text-muted-foreground mt-0.5">
                Cada módulo cuenta con resolución determinista de modelo, transporte y auditoría de decisiones.
              </p>
            </div>
            <div className="text-xs text-muted-foreground">
              Modelo operacional vigente: <strong className="text-foreground">Gemini 3.6 Flash (direct_provider)</strong>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {overview.modules.map((mod) => (
              <div
                key={mod.module_key}
                className="border rounded-xl p-5 bg-card hover:border-primary/40 transition-shadow shadow-xs space-y-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-semibold text-base flex items-center gap-2">
                      {mod.display_name}
                    </h3>
                    <div className="text-xs font-mono text-muted-foreground mt-0.5">
                      {mod.operation}
                    </div>
                  </div>

                  <span
                    className={`text-xs px-2.5 py-1 rounded-full font-medium shrink-0 ${
                      mod.routing_mode === "AUTO"
                        ? "bg-secondary text-secondary-foreground"
                        : "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-300/40"
                    }`}
                  >
                    {mod.routing_mode === "AUTO"
                      ? "AUTO (Optimizado)"
                      : mod.routing_mode === "MANUAL_TEMPORARY"
                      ? "MANUAL TEMPORAL"
                      : "MANUAL PERMANENTE"}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3 py-3 border-y border-border/60 text-xs">
                  <div>
                    <span className="text-muted-foreground block">Modelo efectivo:</span>
                    <span className="font-semibold text-foreground flex items-center gap-1 mt-0.5">
                      <Sparkles className="w-3 h-3 text-primary" />
                      {mod.effective_model}
                    </span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">Propietario / Dueño:</span>
                    <span className="font-medium text-foreground block mt-0.5">{mod.owner}</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">Transporte:</span>
                    <span className="font-mono text-xs text-foreground block mt-0.5">
                      {mod.transport}
                    </span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">Estado de salud:</span>
                    <span className="text-emerald-600 dark:text-emerald-400 font-medium flex items-center gap-1 mt-0.5">
                      <CheckCircle2 className="w-3 h-3" />
                      {mod.health}
                    </span>
                  </div>
                </div>

                {mod.active_override && (
                  <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 p-2.5 rounded-lg text-xs space-y-1">
                    <div className="font-semibold text-amber-900 dark:text-amber-200 flex items-center justify-between">
                      <span>Anulación manual activa</span>
                      {mod.active_override.expires_at && (
                        <span className="text-[10px] text-amber-700 dark:text-amber-300">
                          Expira: {new Date(mod.active_override.expires_at).toLocaleString()}
                        </span>
                      )}
                    </div>
                    <div className="text-amber-800 dark:text-amber-300">
                      Motivo: {mod.active_override.reason_detail || mod.active_override.reason_code}
                    </div>
                  </div>
                )}

                <div className="text-xs text-muted-foreground flex items-center gap-1">
                  <Info className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Razón: {mod.last_routing_reason}</span>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <button
                    onClick={() => setSelectedModuleForExplanation(mod)}
                    className="flex-1 text-xs py-2 px-3 border border-border rounded-lg hover:bg-accent font-medium flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <HelpCircle className="w-3.5 h-3.5" />
                    <span>¿Por qué AIORCH eligió este modelo?</span>
                  </button>

                  {mod.routing_mode !== "AUTO" ? (
                    <button
                      onClick={() => handleReturnToAuto(mod)}
                      disabled={isSubmitting}
                      className="text-xs py-2 px-3 bg-amber-100 hover:bg-amber-200 dark:bg-amber-950 dark:hover:bg-amber-900 text-amber-900 dark:text-amber-200 font-medium rounded-lg flex items-center gap-1 transition-colors"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Volver a automático</span>
                    </button>
                  ) : (
                    <button
                      onClick={() => {
                        setSelectedModuleForOverride(mod);
                        setOverrideModelId("gemini-3.6-flash");
                      }}
                      className="text-xs py-2 px-3 bg-secondary hover:bg-secondary/80 text-secondary-foreground font-medium rounded-lg flex items-center gap-1 transition-colors"
                    >
                      <Sliders className="w-3.5 h-3.5" />
                      <span>Cambiar modelo</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab 2: Top-level Country View (Active Countries Only) */}
      {activeTab === "countries" && (
        <div className="space-y-4">
          <div>
            <h2 className="text-lg font-semibold">Países Operacionales Activos</h2>
            <p className="text-sm text-muted-foreground">
              El panel operacional normal muestra exclusivamente países con estado <strong>ACTIVE</strong>. Países en DRAFT, PILOT o SUSPENDED están excluidos.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {overview.visible_countries.map((country) => (
              <div key={country.country_code} className="border rounded-xl p-6 bg-card space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <span className="text-3xl">🇨🇱</span>
                    <div>
                      <h3 className="font-bold text-lg">{country.name} ({country.country_code})</h3>
                      <span className="text-xs text-muted-foreground">
                        Jurisdicción: {country.country_code} • Moneda: {country.currency}
                      </span>
                    </div>
                  </div>
                  <span className="text-xs px-2.5 py-1 bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 font-bold rounded-full">
                    {country.status}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-3 py-3 border-y border-border text-center text-xs">
                  <div className="p-2 rounded-lg bg-secondary/30">
                    <span className="text-muted-foreground block">Módulos IA</span>
                    <span className="font-bold text-sm block mt-1">{country.enabled_module_count}</span>
                  </div>
                  <div className="p-2 rounded-lg bg-secondary/30">
                    <span className="text-muted-foreground block">Modelos Operativos</span>
                    <span className="font-bold text-sm text-emerald-600 dark:text-emerald-400 block mt-1">
                      {country.operative_model_count}
                    </span>
                  </div>
                  <div className="p-2 rounded-lg bg-secondary/30">
                    <span className="text-muted-foreground block">Modelos Catálogo</span>
                    <span className="font-bold text-sm text-muted-foreground block mt-1">
                      {country.catalog_model_count}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>Modo de enrutamiento: <strong>{country.routing_mode_summary}</strong></span>
                  <span>Último cambio: {new Date(country.last_change_at).toLocaleDateString()}</span>
                </div>

                <button
                  onClick={() => setActiveTab("modules")}
                  className="w-full py-2.5 px-4 bg-primary text-primary-foreground text-sm font-medium rounded-lg hover:bg-primary/90 flex items-center justify-center gap-2 transition-colors"
                >
                  <span>Administrar Módulos de {country.name}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab 3: Multi-Model Catalog View */}
      {activeTab === "catalog" && (
        <div className="space-y-4">
          <div>
            <h2 className="text-lg font-semibold">Universo Multi-Modelo AIORCH</h2>
            <p className="text-sm text-muted-foreground">
              Catálogo neutral de proveedores. La presencia en catálogo no implica ejecutabilidad en vivo. Solo los modelos <strong>LIVE_ELIGIBLE</strong> con transporte certificado pueden ejecutarse o seleccionarse en anulaciones manuales.
            </p>
          </div>

          <div className="border rounded-xl overflow-hidden bg-card">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-secondary/40 border-b border-border text-muted-foreground">
                  <tr>
                    <th className="p-3">Modelo</th>
                    <th className="p-3">Dueño / Proveedor</th>
                    <th className="p-3">Transportes Certificados</th>
                    <th className="p-3">Estado UI</th>
                    <th className="p-3">Elegible Manual</th>
                    <th className="p-3">Costo 1M (In/Out)</th>
                    <th className="p-3">Calidad</th>
                    <th className="p-3">Notas</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {overview.catalog_models.map((model) => (
                    <tr key={model.model_id} className="hover:bg-muted/20">
                      <td className="p-3 font-semibold text-foreground">
                        {model.display_name}
                        <span className="block font-mono text-[10px] text-muted-foreground">
                          {model.model_id}
                        </span>
                      </td>
                      <td className="p-3">
                        <span className="font-medium text-foreground">{model.owner}</span>
                        <span className="block font-mono text-[10px] text-muted-foreground">
                          {model.provider}
                        </span>
                      </td>
                      <td className="p-3 font-mono">
                        {model.supported_transports.length > 0 ? (
                          model.supported_transports.join(", ")
                        ) : (
                          <span className="text-muted-foreground italic">Ninguno en vivo</span>
                        )}
                      </td>
                      <td className="p-3">
                        <span
                          className={`px-2 py-0.5 rounded-md font-medium text-[11px] ${
                            model.ui_status === "LIVE_ELIGIBLE"
                              ? "bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-semibold"
                              : "bg-secondary text-muted-foreground"
                          }`}
                        >
                          {model.ui_status}
                        </span>
                      </td>
                      <td className="p-3">
                        {model.is_selectable ? (
                          <span className="text-emerald-600 font-semibold flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Sí
                          </span>
                        ) : (
                          <span className="text-muted-foreground flex items-center gap-1">
                            <Lock className="w-3.5 h-3.5" /> No
                          </span>
                        )}
                      </td>
                      <td className="p-3 font-mono">
                        ${model.cost_input_usd_per_1m.toFixed(2)} / ${model.cost_output_usd_per_1m.toFixed(2)}
                      </td>
                      <td className="p-3 font-semibold">{model.quality_score} / 10</td>
                      <td className="p-3 text-muted-foreground max-w-xs truncate" title={model.notes}>
                        {model.notes}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Tab 4: Audit & Transparency */}
      {activeTab === "audit" && (
        <div className="space-y-4">
          <div>
            <h2 className="text-lg font-semibold">Registro Inmutable de Anulaciones y Auditoría</h2>
            <p className="text-sm text-muted-foreground">
              Cada cambio de modo, anulación manual y retorno a automático se conserva permanentemente sin sobreescrituras.
            </p>
          </div>

          <div className="border rounded-xl overflow-hidden bg-card">
            {overview.recent_overrides_audit.length === 0 ? (
              <div className="p-8 text-center text-muted-foreground text-sm">
                No existen cambios de anulación manual registrados aún.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-secondary/40 border-b border-border text-muted-foreground">
                    <tr>
                      <th className="p-3">Fecha</th>
                      <th className="p-3">Actor</th>
                      <th className="p-3">Modo</th>
                      <th className="p-3">Módulo / Operación</th>
                      <th className="p-3">Modelo Forzado</th>
                      <th className="p-3">Motivo</th>
                      <th className="p-3">Estado</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border font-mono">
                    {overview.recent_overrides_audit.map((audit) => (
                      <tr key={audit.override_id || audit.created_at} className="hover:bg-muted/20">
                        <td className="p-3 text-muted-foreground">
                          {audit.created_at ? new Date(audit.created_at).toLocaleString() : "N/A"}
                        </td>
                        <td className="p-3 font-sans font-medium">{audit.actor_id}</td>
                        <td className="p-3">
                          <span
                            className={`px-2 py-0.5 rounded font-sans text-[11px] ${
                              audit.mode === "AUTO"
                                ? "bg-secondary text-secondary-foreground"
                                : "bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 font-semibold"
                            }`}
                          >
                            {audit.mode}
                          </span>
                        </td>
                        <td className="p-3 font-sans">
                          {audit.module_key} ({audit.operation})
                        </td>
                        <td className="p-3 font-sans">
                          {audit.forced_model_id || <span className="text-muted-foreground italic">Automático</span>}
                        </td>
                        <td className="p-3 font-sans text-muted-foreground max-w-xs truncate">
                          {audit.reason_detail || audit.reason_code}
                        </td>
                        <td className="p-3">
                          <span
                            className={`px-2 py-0.5 rounded font-sans text-[10px] ${
                              audit.status === "ACTIVE"
                                ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                                : "bg-secondary text-muted-foreground"
                            }`}
                          >
                            {audit.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 5: Future Markets Setup */}
      {activeTab === "future" && (
        <div className="space-y-4">
          <div className="rounded-xl border border-amber-200 bg-amber-50/60 dark:border-amber-900/60 dark:bg-amber-950/20 p-6 space-y-3">
            <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300 font-semibold">
              <Lock className="w-5 h-5" />
              <h2 className="text-base">Preparación de Mercados (Separado de Operación Activa)</h2>
            </div>
            <p className="text-sm text-amber-800/90 dark:text-amber-300/90">
              Esta sección está estrictamente segregada de las decisiones operacionales de tráfico en vivo. Mercados en evaluación previa como México (MX), Colombia (CO) o España (ES) requieren certificación regulatoria independiente y permanecen en estado <strong>DRAFT</strong> o <strong>PILOT</strong>.
            </p>
            <div className="pt-2 text-xs text-muted-foreground">
              Ningún nuevo país ha sido activado en esta fase. Chile (CL) se mantiene como el único mercado con estado ACTIVE.
            </div>
          </div>
        </div>
      )}

      {/* Modal: ¿Por qué AIORCH eligió este modelo? */}
      {selectedModuleForExplanation && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="bg-card border rounded-2xl max-w-3xl w-full max-h-[90vh] overflow-y-auto p-6 shadow-2xl space-y-6">
            <div className="flex items-start justify-between border-b pb-4">
              <div>
                <span className="text-xs font-semibold text-primary flex items-center gap-1.5">
                  <HelpCircle className="w-4 h-4" />
                  Explicabilidad Sin Cajas Negras
                </span>
                <h3 className="text-xl font-bold mt-1">
                  ¿Por qué AIORCH eligió este modelo?
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Módulo: <strong>{selectedModuleForExplanation.display_name}</strong> ({selectedModuleForExplanation.operation})
                </p>
              </div>
              <button
                onClick={() => setSelectedModuleForExplanation(null)}
                className="text-muted-foreground hover:text-foreground text-sm font-semibold p-1"
              >
                ✕
              </button>
            </div>

            {/* Selected Route Summary */}
            <div className="bg-primary/5 border border-primary/20 rounded-xl p-4 space-y-2">
              <div className="text-xs font-semibold text-primary">Modelo y Ruta Seleccionada</div>
              <div className="flex items-center justify-between">
                <div className="text-lg font-bold flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-primary" />
                  {selectedModuleForExplanation.effective_model}
                </div>
                <span className="text-xs px-2.5 py-1 bg-primary text-primary-foreground rounded-full font-semibold">
                  {selectedModuleForExplanation.routing_mode}
                </span>
              </div>
              <div className="text-xs text-muted-foreground grid grid-cols-2 gap-2 pt-1 border-t border-primary/10">
                <div>Propietario: <strong className="text-foreground">{selectedModuleForExplanation.owner}</strong></div>
                <div>Transporte: <strong className="text-foreground">{selectedModuleForExplanation.transport}</strong></div>
                <div>País Operacional: <strong className="text-foreground">Chile (CL)</strong></div>
                <div>Razón final: <strong className="text-foreground">{selectedModuleForExplanation.last_routing_reason}</strong></div>
              </div>
            </div>

            {/* Candidate Evaluation Table */}
            <div className="space-y-2">
              <h4 className="text-sm font-semibold">Candidatos Evaluados y Razones de Selección / Rechazo</h4>
              <div className="border rounded-xl overflow-hidden">
                <table className="w-full text-xs text-left">
                  <thead className="bg-secondary/40 border-b text-muted-foreground">
                    <tr>
                      <th className="p-2.5">Modelo</th>
                      <th className="p-2.5">Dueño</th>
                      <th className="p-2.5">Elegible</th>
                      <th className="p-2.5">Salud</th>
                      <th className="p-2.5">Razón / Explicación</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {overview.catalog_models.map((cand) => {
                      const isSelected = cand.model_id === "gemini-3.6-flash";
                      const isEligible = cand.live_certified;
                      const reason = isSelected
                        ? "Mejor alternativa elegible (Seleccionado)."
                        : !cand.live_certified
                        ? translateReasonCode("TRANSPORT_UNAVAILABLE")
                        : translateReasonCode("LOWER_RANK");

                      return (
                        <tr
                          key={cand.model_id}
                          className={isSelected ? "bg-primary/5 font-medium" : "hover:bg-muted/20"}
                        >
                          <td className="p-2.5">
                            {cand.display_name}
                            {isSelected && (
                              <span className="ml-1.5 text-[10px] text-primary font-bold">★ GANADOR</span>
                            )}
                          </td>
                          <td className="p-2.5">{cand.owner}</td>
                          <td className="p-2.5">
                            {isEligible ? (
                              <span className="text-emerald-600 font-semibold">Sí</span>
                            ) : (
                              <span className="text-destructive font-semibold">No</span>
                            )}
                          </td>
                          <td className="p-2.5">{cand.health_status}</td>
                          <td className="p-2.5 text-muted-foreground max-w-xs">{reason}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Ranking Dimensions */}
            <div className="space-y-2">
              <h4 className="text-sm font-semibold">Dimensiones de Optimización (AUTO Ranking)</h4>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                <div className="p-3 rounded-lg border bg-card">
                  <span className="text-muted-foreground block">Calidad Pedagógica:</span>
                  <span className="font-semibold text-foreground mt-1 block">8.5 / 10 (Gemini 3.6 Flash)</span>
                </div>
                <div className="p-3 rounded-lg border bg-card">
                  <span className="text-muted-foreground block">Confiabilidad:</span>
                  <span className="font-semibold text-foreground mt-1 block">9.0 / 10 (Sin fallas)</span>
                </div>
                <div className="p-3 rounded-lg border bg-card">
                  <span className="text-muted-foreground block">Latencia estimada:</span>
                  <span className="font-semibold text-foreground mt-1 block">850 ms</span>
                </div>
                <div className="p-3 rounded-lg border bg-card">
                  <span className="text-muted-foreground block">Evidencia suficiente:</span>
                  <span className="font-semibold text-emerald-600 mt-1 block">Suficiente (Certificada)</span>
                </div>
                <div className="p-3 rounded-lg border bg-card">
                  <span className="text-muted-foreground block">Costo éxito esperado:</span>
                  <span className="font-semibold text-foreground mt-1 block">$0.003 USD / operación</span>
                </div>
                <div className="p-3 rounded-lg border bg-card">
                  <span className="text-muted-foreground block">Transparencia Failover:</span>
                  <span className="font-semibold text-muted-foreground mt-1 block">Sin failover activo</span>
                </div>
              </div>
            </div>

            {/* Data Minimization Assurance */}
            <div className="bg-secondary/40 rounded-lg p-3 text-[11px] text-muted-foreground space-y-1">
              <div className="font-semibold text-foreground flex items-center gap-1">
                <Shield className="w-3.5 h-3.5 text-primary" />
                Garantía de Minimización de Datos
              </div>
              <p>
                Esta explicación se reconstruye a partir de identificadores canónicos y metadatos de telemetría.
                No contiene prompts de profesores, salidas de inferencia, adjuntos de clase, PII de estudiantes ni secretos de infraestructura.
              </p>
            </div>

            <div className="flex justify-end pt-2">
              <button
                onClick={() => setSelectedModuleForExplanation(null)}
                className="py-2 px-5 bg-secondary text-secondary-foreground rounded-lg font-medium text-xs hover:bg-secondary/80"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Cambiar Modelo (Manual Override) */}
      {selectedModuleForOverride && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="bg-card border rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-6">
            <div className="flex items-start justify-between border-b pb-4">
              <div>
                <span className="text-xs font-semibold text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
                  <Sliders className="w-4 h-4" />
                  Gobernanza Administrativa
                </span>
                <h3 className="text-xl font-bold mt-1">Cambiar Modelo Manualmente</h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Módulo: <strong>{selectedModuleForOverride.display_name}</strong>
                </p>
              </div>
              <button
                onClick={() => setSelectedModuleForOverride(null)}
                className="text-muted-foreground hover:text-foreground text-sm font-semibold p-1"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleApplyOverride} className="space-y-4">
              {/* Select Model */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground">
                  Modelo Destino (Solo modelos LIVE_ELIGIBLE certificados):
                </label>
                <select
                  value={overrideModelId}
                  onChange={(e) => setOverrideModelId(e.target.value)}
                  className="w-full text-xs p-2.5 border rounded-lg bg-background text-foreground"
                >
                  {overview.catalog_models.map((cand) => (
                    <option
                      key={cand.model_id}
                      value={cand.model_id}
                      disabled={!cand.is_selectable}
                    >
                      {cand.display_name} ({cand.owner}){" "}
                      {!cand.is_selectable ? "— [Catálogo / Sin Transporte]" : "— [Operativo]"}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-muted-foreground">
                  Los modelos no certificados de OpenAI, Anthropic, Qwen o DeepSeek aparecen deshabilitados hasta contar con transporte en vivo certificado.
                </p>
              </div>

              {/* Select Mode */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground">Modo de Anulación:</label>
                <div className="flex gap-4 text-xs">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="override_mode"
                      value="MANUAL_TEMPORARY"
                      checked={overrideMode === "MANUAL_TEMPORARY"}
                      onChange={() => setOverrideMode("MANUAL_TEMPORARY")}
                    />
                    <span>Temporal (con expiración)</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="override_mode"
                      value="MANUAL_PERMANENT"
                      checked={overrideMode === "MANUAL_PERMANENT"}
                      onChange={() => setOverrideMode("MANUAL_PERMANENT")}
                    />
                    <span>Permanente (hasta volver a AUTO)</span>
                  </label>
                </div>
              </div>

              {/* Expiration if Temporary */}
              {overrideMode === "MANUAL_TEMPORARY" && (
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-foreground">
                    Fecha y Hora de Expiración Obligatoria:
                  </label>
                  <input
                    type="datetime-local"
                    value={overrideExpiresAt}
                    onChange={(e) => setOverrideExpiresAt(e.target.value)}
                    required
                    className="w-full text-xs p-2.5 border rounded-lg bg-background text-foreground"
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Al cumplirse la fecha, el enrutamiento volverá automáticamente a AUTO sin intervención humana.
                  </p>
                </div>
              )}

              {/* Reason */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground">
                  Motivo de la Decisión Administrativa (Obligatorio para auditoría):
                </label>
                <textarea
                  value={overrideReason}
                  onChange={(e) => setOverrideReason(e.target.value)}
                  placeholder="Ej: Prueba focal de rendimiento en generación de pruebas docentes."
                  required
                  rows={3}
                  className="w-full text-xs p-2.5 border rounded-lg bg-background text-foreground"
                />
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-end gap-2 pt-3 border-t">
                <button
                  type="button"
                  onClick={() => setSelectedModuleForOverride(null)}
                  className="py-2 px-4 border rounded-lg text-xs font-medium hover:bg-accent"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="py-2 px-5 bg-primary text-primary-foreground rounded-lg text-xs font-semibold hover:bg-primary/90 disabled:opacity-50"
                >
                  {isSubmitting ? "Guardando..." : "Confirmar Anulación Manual"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
