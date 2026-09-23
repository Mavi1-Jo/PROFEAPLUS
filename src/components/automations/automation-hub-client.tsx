"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Zap,
  Search,
  CheckCircle2,
  Clock,
  ShieldCheck,
  History,
  Layers,
  Play,
  Pause,
  Archive,
  AlertCircle,
  Sparkles,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  AutomationCatalogItem,
  AutomationDefinitionRecord,
  AutomationExecutionRecord,
  AutomationApprovalRecord,
} from "@/lib/domains/automation/automation-service";
import { AutomationTemplateCard } from "./automation-template-card";
import { AutomationConfigModal } from "./automation-config-modal";
import { AutomationHistoryTable } from "./automation-history-table";
import { AutomationApprovalsPanel } from "./automation-approvals-panel";
import { FlowBuilderModal } from "./flow-builder/flow-builder-modal";
import {
  updateAutomationStatusAction,
  getTeacherAutomationsAction,
  getAutomationHistoryAction,
  getPendingApprovalsAction,
} from "@/app/actions/automations";

interface AutomationHubClientProps {
  initialCatalog: AutomationCatalogItem[];
  initialDefinitions: AutomationDefinitionRecord[];
  initialHistory: AutomationExecutionRecord[];
  initialApprovals: AutomationApprovalRecord[];
  courses: Array<{ id: string; name: string }>;
}

export function AutomationHubClient({
  initialCatalog,
  initialDefinitions,
  initialHistory,
  initialApprovals,
  courses,
}: AutomationHubClientProps) {
  const router = useRouter();
  const [, startTransition] = useTransition();

  const [catalog] = useState<AutomationCatalogItem[]>(initialCatalog);
  const [definitions, setDefinitions] = useState<AutomationDefinitionRecord[]>(initialDefinitions);
  const [history, setHistory] = useState<AutomationExecutionRecord[]>(initialHistory);
  const [approvals, setApprovals] = useState<AutomationApprovalRecord[]>(initialApprovals);

  const [activeTab, setActiveTab] = useState<string>("catalog");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("ALL");
  const [showOnlyExecutable, setShowOnlyExecutable] = useState(false);

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedTemplate, setSelectedTemplate] = useState<AutomationCatalogItem | null>(null);

  // Flow Builder Modal state (REQ-045)
  const [builderOpen, setBuilderOpen] = useState(false);
  const [builderDefinitionId, setBuilderDefinitionId] = useState<string | null>(null);
  const [builderTemplateId, setBuilderTemplateId] = useState<string | null>(null);

  // Map from templateId to active definition status
  const definitionByTemplate = new Map<string, AutomationDefinitionRecord>();
  definitions.forEach((d) => {
    if (d.templateId && d.status !== "ARCHIVED") {
      definitionByTemplate.set(d.templateId, d);
    }
  });

  const activeCount = definitions.filter((d) => d.status === "ENABLED").length;
  const pausedCount = definitions.filter((d) => d.status === "PAUSED").length;

  const refreshData = async () => {
    try {
      const [defs, hist, apprvs] = await Promise.all([
        getTeacherAutomationsAction().catch(() => definitions),
        getAutomationHistoryAction().catch(() => history),
        getPendingApprovalsAction().catch(() => approvals),
      ]);
      setDefinitions(defs);
      setHistory(hist);
      setApprovals(apprvs);
      startTransition(() => {
        router.refresh();
      });
    } catch {
      // ignore
    }
  };

  const handleOpenConfig = (item: AutomationCatalogItem) => {
    setSelectedTemplate(item);
    setModalOpen(true);
  };

  const handleCreateCustomFlow = () => {
    setBuilderDefinitionId(null);
    setBuilderTemplateId(null);
    setBuilderOpen(true);
  };

  const handleEditCustomFlow = (definitionId: string) => {
    setBuilderDefinitionId(definitionId);
    setBuilderTemplateId(null);
    setBuilderOpen(true);
  };

  const handleCustomizeTemplate = (item: AutomationCatalogItem) => {
    setBuilderDefinitionId(null);
    setBuilderTemplateId(item.id);
    setBuilderOpen(true);
  };

  const handleToggleStatus = async (
    definitionId: string,
    currentStatus: "ENABLED" | "PAUSED" | "DRAFT" | "ARCHIVED" | "DISABLED"
  ) => {
    const newStatus = currentStatus === "ENABLED" ? "PAUSED" : "ENABLED";
    try {
      await updateAutomationStatusAction(definitionId, newStatus);
      toast.success(
        newStatus === "ENABLED" ? "Automatización reactivada." : "Automatización pausada."
      );
      await refreshData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error al actualizar estado.");
    }
  };

  const handleArchive = async (definitionId: string) => {
    try {
      await updateAutomationStatusAction(definitionId, "ARCHIVED");
      toast.success("Automatización archivada.");
      await refreshData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error al archivar.");
    }
  };

  // Filter catalog items
  const filteredCatalog = catalog.filter((item) => {
    // Executable filter
    if (showOnlyExecutable && item.executability !== "E2E_EXECUTABLE") {
      return false;
    }
    // Category filter
    if (selectedCategory !== "ALL" && item.category !== selectedCategory) {
      return false;
    }
    // Text search query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      const matchName = item.name.toLowerCase().includes(q);
      const matchDesc = item.description.toLowerCase().includes(q);
      const matchTech = item.technicalCode.toLowerCase().includes(q);
      const matchTrigger = item.triggerDescription.toLowerCase().includes(q);
      const matchActions = item.actionsDescription.toLowerCase().includes(q);
      const matchTags = item.tags.some((t) => t.toLowerCase().includes(q));
      return matchName || matchDesc || matchTech || matchTrigger || matchActions || matchTags;
    }
    return true;
  });

  const categories = [
    { id: "ALL", label: "Todas las plantillas" },
    { id: "MANDATORY_FLOW", label: "Flujos Esenciales (12)" },
    { id: "DEFAULT_RESEARCH_FLOW", label: "Acompañamiento Base (8)" },
    { id: "CUSTOMIZABLE_FLOW", label: "Personalizables (6)" },
    { id: "HERO_FLOW", label: "Flujos Destacados (3)" },
  ];

  return (
    <div className="space-y-6 max-w-6xl mx-auto" data-testid="automation-hub-root">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b pb-5">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center font-bold">
              <Zap className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
                Centro de Automatizaciones
                <Badge
                  variant="secondary"
                  className="text-2xs font-normal"
                  title="Nada se ejecuta ni se envía sin tu revisión y aprobación previa."
                >
                  Protección docente activa
                </Badge>
              </h1>
              <p className="text-xs text-muted-foreground mt-0.5">
                Reglas y flujos de trabajo docentes basados en plantillas pedagógicas verificadas.
              </p>
            </div>
          </div>
        </div>

        {/* Header Action & Status Pill Metrics */}
        <div className="flex items-center gap-2.5 flex-wrap">
          <Button
            onClick={handleCreateCustomFlow}
            data-testid="btn-create-custom-flow"
            size="sm"
            className="text-xs h-9 gap-1.5 bg-primary text-primary-foreground font-semibold shadow-xs"
          >
            <Sparkles className="w-3.5 h-3.5" />
            + Crear flujo personalizado
          </Button>

          <div className="px-3 py-1.5 rounded-lg border bg-card text-xs flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span className="font-medium text-foreground">{activeCount}</span>
            <span className="text-muted-foreground text-2xs">Activas</span>
          </div>
          {pausedCount > 0 && (
            <div className="px-3 py-1.5 rounded-lg border bg-card text-xs flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-amber-500" />
              <span className="font-medium text-foreground">{pausedCount}</span>
              <span className="text-muted-foreground text-2xs">Pausadas</span>
            </div>
          )}
          {approvals.length > 0 && (
            <div
              onClick={() => setActiveTab("approvals")}
              className="px-3 py-1.5 rounded-lg border border-blue-200 bg-blue-50 text-blue-800 text-xs flex items-center gap-2 cursor-pointer hover:bg-blue-100 transition-colors"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-blue-600" />
              <span className="font-semibold">{approvals.length}</span>
              <span className="text-2xs">por revisar</span>
            </div>
          )}
        </div>
      </div>

      {/* Main Tabs Navigation */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
        <TabsList className="grid grid-cols-2 sm:grid-cols-4 max-w-2xl">
          <TabsTrigger value="catalog" data-testid="tab-catalog" className="text-xs gap-1.5">
            <Layers className="w-3.5 h-3.5" />
            Catálogo ({catalog.length})
          </TabsTrigger>
          <TabsTrigger value="active" data-testid="tab-active" className="text-xs gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Mis Flujos ({definitions.filter((d) => d.status !== "ARCHIVED").length})
          </TabsTrigger>
          <TabsTrigger value="approvals" data-testid="tab-approvals" className="text-xs gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5" />
            Aprobaciones {approvals.length > 0 && `(${approvals.length})`}
          </TabsTrigger>
          <TabsTrigger value="history" data-testid="tab-history" className="text-xs gap-1.5">
            <History className="w-3.5 h-3.5" />
            Historial ({history.length})
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: CATALOG */}
        <TabsContent value="catalog" className="space-y-5">
          {/* Search & Category Filter Bar */}
          <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 absolute left-3 top-2.5 text-muted-foreground" />
              <Input
                data-testid="automation-search-input"
                placeholder="Buscar por nombre, disparador o problema..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 text-xs h-9 bg-card"
              />
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <Button
                variant={showOnlyExecutable ? "default" : "outline"}
                size="sm"
                data-testid="filter-executable-toggle"
                onClick={() => setShowOnlyExecutable(!showOnlyExecutable)}
                className="text-xs h-9 gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {showOnlyExecutable ? "Mostrando listas para activar" : "Solo listas para activar"}
              </Button>
            </div>
          </div>

          {/* Category Filter Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {categories.map((cat) => (
              <Button
                key={cat.id}
                variant={selectedCategory === cat.id ? "secondary" : "ghost"}
                size="sm"
                onClick={() => setSelectedCategory(cat.id)}
                className={`text-2xs h-7 px-2.5 rounded-full shrink-0 ${
                  selectedCategory === cat.id
                    ? "font-semibold bg-muted text-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {cat.label}
              </Button>
            ))}
          </div>

          {/* Catalog Grid */}
          {filteredCatalog.length === 0 ? (
            <div
              data-testid="catalog-empty-search"
              className="text-center py-12 border rounded-xl bg-card text-muted-foreground space-y-2"
            >
              <AlertCircle className="w-8 h-8 mx-auto text-muted-foreground/60" />
              <h3 className="font-semibold text-foreground text-sm">No se encontraron automatizaciones</h3>
              <p className="text-xs max-w-sm mx-auto">
                No hay resultados para tu criterio de búsqueda o filtros actuales. Prueba limpiando el término o la categoría.
              </p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setSearchQuery("");
                  setSelectedCategory("ALL");
                  setShowOnlyExecutable(false);
                }}
                className="text-xs mt-2"
              >
                Restablecer filtros
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4" data-testid="catalog-grid">
              {filteredCatalog.map((item) => {
                const def = definitionByTemplate.get(item.id);
                const activeStatus = def ? (def.status as "ENABLED" | "PAUSED") : null;

                return (
                  <AutomationTemplateCard
                    key={item.id}
                    item={item}
                    activeStatus={activeStatus}
                    onSelect={handleOpenConfig}
                    onCustomize={handleCustomizeTemplate}
                  />
                );
              })}
            </div>
          )}
        </TabsContent>

        {/* TAB 2: MIS AUTOMATIZACIONES ACTIVAS */}
        <TabsContent value="active" className="space-y-4">
          {definitions.filter((d) => d.status !== "ARCHIVED").length === 0 ? (
            <div
              data-testid="active-empty-state"
              className="text-center py-12 border rounded-xl bg-card text-muted-foreground space-y-3"
            >
              <Zap className="w-8 h-8 mx-auto text-muted-foreground/60" />
              <h3 className="font-semibold text-foreground text-sm">No tienes automatizaciones configuradas</h3>
              <p className="text-xs max-w-sm mx-auto">
                Explora el catálogo de plantillas verificadas para activar alertas automáticas de asistencia, tareas docentes o borradores de comunicación, o crea un flujo personalizado desde cero.
              </p>
              <div className="flex items-center justify-center gap-2 pt-1 flex-wrap">
                <Button
                  size="sm"
                  onClick={() => setActiveTab("catalog")}
                  variant="outline"
                  className="text-xs gap-1.5"
                >
                  <Layers className="w-3.5 h-3.5" />
                  Explorar catálogo
                </Button>
                <Button
                  size="sm"
                  data-testid="btn-create-custom-flow-empty"
                  onClick={handleCreateCustomFlow}
                  className="text-xs gap-1.5"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Crear flujo personalizado
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {definitions
                .filter((d) => d.status !== "ARCHIVED")
                .map((def) => {
                  const isEnabled = def.status === "ENABLED";
                  const templateItem = catalog.find((c) => c.id === def.templateId);

                  return (
                    <div
                      key={def.id}
                      data-testid={`active-definition-${def.id}`}
                      className="border rounded-xl p-4 bg-card flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-2xs"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <Badge
                            className={`text-2xs gap-1 font-medium ${
                              isEnabled
                                ? "bg-emerald-100 text-emerald-800 border-emerald-200"
                                : "bg-amber-100 text-amber-800 border-amber-200"
                            }`}
                          >
                            {isEnabled ? (
                              <>
                                <CheckCircle2 className="w-3 h-3 text-emerald-600" /> Activa
                              </>
                            ) : (
                              <>
                                <Clock className="w-3 h-3 text-amber-600" /> Pausada
                              </>
                            )}
                          </Badge>
                          {def.templateId && (
                            <Badge variant="outline" className="text-2xs font-mono">
                              {def.templateId}
                            </Badge>
                          )}
                          {!def.templateId && (
                            <Badge variant="outline" className="text-2xs font-medium bg-primary/5 text-primary border-primary/20">
                              Flujo personalizado
                            </Badge>
                          )}
                          {def.approvalPreference === "ALWAYS_HUMAN_APPROVAL" && (
                            <Badge className="bg-blue-50 text-blue-700 border-blue-200 text-2xs gap-1 font-medium">
                              <ShieldCheck className="w-3 h-3 text-blue-600" /> Requiere aprobación
                            </Badge>
                          )}
                        </div>

                        <h3 className="font-semibold text-sm text-foreground">{def.name}</h3>
                        <p className="text-xs text-muted-foreground line-clamp-1">
                          {def.description}
                        </p>

                        {templateItem && (
                          <div className="text-2xs text-muted-foreground flex items-center gap-2 pt-0.5">
                            <span>
                              <strong>Cuándo:</strong> {templateItem.triggerDescription}
                            </span>
                            <span>•</span>
                            <span>
                              <strong>Acción:</strong> {templateItem.actionsDescription}
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0 flex-wrap">
                        {templateItem && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleOpenConfig(templateItem)}
                            className="text-xs h-8"
                          >
                            Configurar
                          </Button>
                        )}
                        <Button
                          variant="outline"
                          size="sm"
                          data-testid={`btn-edit-flow-${def.id}`}
                          onClick={() => handleEditCustomFlow(def.id)}
                          className="text-xs h-8"
                          title="Abrir en editor visual de flujos"
                        >
                          Editar en Builder
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          data-testid={isEnabled ? `btn-pause-${def.id}` : `btn-resume-${def.id}`}
                          onClick={() => handleToggleStatus(def.id, def.status)}
                          className={`text-xs h-8 gap-1.5 ${
                            isEnabled
                              ? "text-amber-700 hover:text-amber-800 hover:bg-amber-50 border-amber-200"
                              : "text-emerald-700 hover:text-emerald-800 hover:bg-emerald-50 border-emerald-200"
                          }`}
                        >
                          {isEnabled ? (
                            <>
                              <Pause className="w-3 h-3" /> Pausar
                            </>
                          ) : (
                            <>
                              <Play className="w-3 h-3" /> Reanudar
                            </>
                          )}
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          data-testid={`btn-archive-${def.id}`}
                          onClick={() => handleArchive(def.id)}
                          className="text-xs h-8 text-muted-foreground hover:text-rose-600 hover:bg-rose-50"
                        >
                          <Archive className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </div>
                  );
                })}
            </div>
          )}
        </TabsContent>

        {/* TAB 3: APROBACIONES PENDIENTES */}
        <TabsContent value="approvals">
          <AutomationApprovalsPanel
            approvals={approvals}
            onApprovalResolved={refreshData}
          />
        </TabsContent>

        {/* TAB 4: HISTORIAL DE EJECUCIÓN */}
        <TabsContent value="history">
          <AutomationHistoryTable executions={history} />
        </TabsContent>
      </Tabs>

      {/* Config & Preview Modal */}
      <AutomationConfigModal
        open={modalOpen}
        onOpenChange={setModalOpen}
        template={selectedTemplate}
        courses={courses}
        onSuccess={refreshData}
      />

      {/* Visual Flow Builder Modal (REQ-045) */}
      <FlowBuilderModal
        open={builderOpen}
        onOpenChange={setBuilderOpen}
        definitionId={builderDefinitionId}
        fromTemplateId={builderTemplateId}
        onSuccess={refreshData}
      />
    </div>
  );
}
