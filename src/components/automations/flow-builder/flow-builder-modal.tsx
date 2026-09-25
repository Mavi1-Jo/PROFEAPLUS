"use client";

import React, { useState, useEffect } from "react";
import { toast } from "sonner";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Loader2 } from "lucide-react";
import {
  FlowBuilderGraph,
  FlowBuilderNode,
  FlowBuilderEdge,
  FlowBuilderNodeType,
  FlowBuilderTriggerData,
  FlowBuilderConditionData,
  FlowBuilderActionData,
  FlowValidationResult,
  FlowBuilderNodeData,
} from "@/lib/domains/automation/flow-builder-types";
import {
  ActionType,
  ConditionFieldRef,
  ConditionLeafOperator,
  ApprovalPreference,
} from "@/lib/automation/types";
import { validateFlowBuilderGraph } from "@/lib/domains/automation/flow-builder-validator";
import {
  saveCustomFlowAction,
  getCustomFlowAction,
  getTemplateAsCustomFlowAction,
} from "@/app/actions/automations";
import { FlowBuilderToolbar } from "./flow-builder-toolbar";
import { FlowBuilderCanvas } from "./flow-builder-canvas";
import { FlowNodeInspector } from "./flow-node-inspector";
import { FlowNodePalette } from "./flow-node-palette";

interface FlowBuilderModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  definitionId?: string | null;
  fromTemplateId?: string | null;
  courses?: Array<{ id: string; name: string }>;
  onSuccess?: () => void;
}

const DEFAULT_INITIAL_GRAPH: FlowBuilderGraph = {
  name: "Nueva Automatización",
  description: "Flujo personalizado de acompañamiento docente.",
  nodes: [
    {
      id: "node-trigger-1",
      type: "trigger",
      title: "Evaluación calificada",
      description: "Cuando se califica una evaluación en el libro de notas.",
      stepOrder: 1,
      position: { x: 250, y: 50 },
      data: {
        kind: "trigger",
        triggerType: "DOMAIN_EVENT",
        eventType: "assessment.graded",
        teacherFriendlyLabel: "Este flujo comienza cada vez que registras una calificación.",
      },
    },
  ],
  edges: [],
  approvalPreference: "ALWAYS_HUMAN_APPROVAL",
};

export function FlowBuilderModal({
  open,
  onOpenChange,
  definitionId,
  fromTemplateId,
  courses = [],
  onSuccess,
}: FlowBuilderModalProps) {
  const [graph, setGraph] = useState<FlowBuilderGraph>(DEFAULT_INITIAL_GRAPH);
  const [status, setStatus] = useState<"DRAFT" | "ENABLED" | "PAUSED">("DRAFT");
  const [activeDefinitionId, setActiveDefinitionId] = useState<string | undefined>(
    definitionId || undefined
  );
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>("node-trigger-1");
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  // Compute live validation
  const validation: FlowValidationResult = validateFlowBuilderGraph(graph);

  // Load existing definition or clone template
  useEffect(() => {
    if (!open) return;

    if (definitionId) {
      setLoading(true);
      getCustomFlowAction(definitionId)
        .then((res) => {
          setActiveDefinitionId(res.definitionId);
          setGraph(res.graph);
          setStatus((res.status as "DRAFT" | "ENABLED" | "PAUSED") || "DRAFT");
          setSelectedNodeId(res.graph.nodes[0]?.id || null);
        })
        .catch((err) => {
          toast.error(err instanceof Error ? err.message : "Error al cargar flujo.");
          onOpenChange(false);
        })
        .finally(() => setLoading(false));
    } else if (fromTemplateId) {
      setLoading(true);
      getTemplateAsCustomFlowAction(fromTemplateId)
        .then((templateGraph) => {
          setActiveDefinitionId(undefined);
          setGraph(templateGraph);
          setStatus("DRAFT");
          setSelectedNodeId(templateGraph.nodes[0]?.id || null);
          toast.info("Plantilla cargada en Flow Builder para personalizar.");
        })
        .catch((err) => {
          toast.error(err instanceof Error ? err.message : "Error al cargar plantilla.");
        })
        .finally(() => setLoading(false));
    } else {
      setActiveDefinitionId(undefined);
      setGraph(DEFAULT_INITIAL_GRAPH);
      setStatus("DRAFT");
      setSelectedNodeId("node-trigger-1");
    }
  }, [open, definitionId, fromTemplateId, onOpenChange]);

  // Selected node
  const selectedNode = graph.nodes.find((n) => n.id === selectedNodeId) || null;

  // Handlers for graph mutation
  const handleUpdateNode = (nodeId: string, updates: Partial<FlowBuilderNode>) => {
    setGraph((prev) => ({
      ...prev,
      nodes: prev.nodes.map((n) => (n.id === nodeId ? { ...n, ...updates } : n)),
    }));
  };

  const handleDeleteNode = (nodeId: string) => {
    setGraph((prev) => {
      const remainingNodes = prev.nodes.filter((n) => n.id !== nodeId);
      // Re-index step orders
      const reindexed = remainingNodes.map((n, idx) => ({ ...n, stepOrder: idx + 1 }));
      // Filter edges
      const remainingEdges = prev.edges.filter(
        (e) => e.source !== nodeId && e.target !== nodeId
      );
      return {
        ...prev,
        nodes: reindexed,
        edges: remainingEdges,
      };
    });
    if (selectedNodeId === nodeId) {
      setSelectedNodeId(null);
    }
  };

  const handleAddStep = (option: {
    type: FlowBuilderNodeType;
    title: string;
    description: string;
    payload: Record<string, unknown>;
  }) => {
    setGraph((prev) => {
      const nextOrder = prev.nodes.length + 1;
      const newNodeId = `node-${option.type}-${Date.now()}`;
      const lastNode = prev.nodes[prev.nodes.length - 1];

      let dataPayload: FlowBuilderNodeData;
      if (option.type === "condition") {
        dataPayload = {
          kind: "condition",
          fieldRef: option.payload.fieldRef as ConditionFieldRef,
          operator: option.payload.operator as ConditionLeafOperator,
          value: option.payload.value as string | number | boolean,
        };
      } else if (option.type === "action") {
        dataPayload = {
          kind: "action",
          actionType: option.payload.actionType as ActionType,
          actionVersion: (option.payload.actionVersion as string) || "1.0.0",
          approvalPreference: (option.payload.approvalPreference as ApprovalPreference) || "ALWAYS_HUMAN_APPROVAL",
          inputMapping: (option.payload.inputMapping as Record<string, unknown>) || {},
        };
      } else {
        dataPayload = {
          kind: "trigger",
          ...(option.payload as unknown as FlowBuilderTriggerData),
        };
      }

      const newNode: FlowBuilderNode = {
        id: newNodeId,
        type: option.type,
        title: option.title,
        description: option.description,
        stepOrder: nextOrder,
        position: { x: 250, y: (nextOrder - 1) * 130 + 50 },
        data: dataPayload,
      };

      const newEdges: FlowBuilderEdge[] = [...prev.edges];
      if (lastNode) {
        newEdges.push({
          id: `edge-${lastNode.id}-${newNodeId}`,
          source: lastNode.id,
          target: newNodeId,
          label: "Siguiente",
        });
      }

      return {
        ...prev,
        nodes: [...prev.nodes, newNode],
        edges: newEdges,
      };
    });
  };

  const handleMoveNode = (nodeId: string, direction: "up" | "down") => {
    setGraph((prev) => {
      const sorted = [...prev.nodes].sort((a, b) => a.stepOrder - b.stepOrder);
      const idx = sorted.findIndex((n) => n.id === nodeId);
      if (idx === -1) return prev;

      // Trigger is always step 1
      if (direction === "up" && idx <= 1) return prev;
      if (direction === "down" && idx >= sorted.length - 1) return prev;

      const targetIdx = direction === "up" ? idx - 1 : idx + 1;
      const temp = sorted[idx];
      sorted[idx] = sorted[targetIdx];
      sorted[targetIdx] = temp;

      // Re-assign step orders
      const reindexed = sorted.map((n, i) => ({ ...n, stepOrder: i + 1 }));

      // Rebuild linear edges
      const newEdges: FlowBuilderEdge[] = [];
      for (let i = 0; i < reindexed.length - 1; i++) {
        newEdges.push({
          id: `edge-${reindexed[i].id}-${reindexed[i + 1].id}`,
          source: reindexed[i].id,
          target: reindexed[i + 1].id,
          label: "Siguiente",
        });
      }

      return {
        ...prev,
        nodes: reindexed,
        edges: newEdges,
      };
    });
  };

  const handleSave = async (targetStatus: "DRAFT" | "ENABLED" | "PAUSED") => {
    if (targetStatus === "ENABLED" && !validation.canEnable) {
      toast.error("Corrige los problemas indicados antes de activar el flujo.");
      return;
    }

    setSaving(true);
    try {
      const res = await saveCustomFlowAction({
        definitionId: activeDefinitionId,
        name: graph.name || "Nueva Automatización",
        description: graph.description,
        graph,
        status: targetStatus,
      });

      setActiveDefinitionId(res.definitionId);
      setStatus(res.status as "DRAFT" | "ENABLED" | "PAUSED");

      toast.success(
        targetStatus === "ENABLED"
          ? "¡Flujo activado con éxito! Se ejecutará según las reglas configuradas."
          : targetStatus === "PAUSED"
          ? "Flujo pausado correctamente."
          : "Borrador de automatización guardado."
      );

      onSuccess?.();
      if (targetStatus === "ENABLED") {
        onOpenChange(false);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error al guardar el flujo.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="w-[95vw] max-w-6xl sm:max-w-[95vw] md:max-w-5xl lg:max-w-6xl h-[90vh] p-0 gap-0 overflow-hidden flex flex-col bg-background"
        data-testid="flow-builder-modal"
      >
        {loading ? (
          <div className="flex-1 flex items-center justify-center text-muted-foreground gap-2">
            <Loader2 className="w-5 h-5 animate-spin" />
            <span className="text-xs">Cargando Flow Builder...</span>
          </div>
        ) : (
          <>
            {/* Top Toolbar */}
            <FlowBuilderToolbar
              name={graph.name}
              description={graph.description}
              status={status}
              validation={validation}
              isSaving={saving}
              onNameChange={(name) => setGraph((prev) => ({ ...prev, name }))}
              onDescriptionChange={(desc) => setGraph((prev) => ({ ...prev, description: desc }))}
              onSaveDraft={() => handleSave("DRAFT")}
              onToggleActive={() => handleSave(status === "ENABLED" ? "PAUSED" : "ENABLED")}
              onClose={() => onOpenChange(false)}
            />

            {/* Canvas & Inspector split */}
            <div className="flex-1 flex overflow-hidden relative">
              <FlowBuilderCanvas
                nodes={graph.nodes}
                selectedNodeId={selectedNodeId}
                validation={validation}
                onSelectNode={(nodeId) => setSelectedNodeId(nodeId)}
                onDeleteNode={handleDeleteNode}
                onOpenPalette={() => setPaletteOpen(true)}
                onMoveNode={handleMoveNode}
              />

              {selectedNode && (
                <>
                  {/* Desktop side-by-side panel */}
                  <FlowNodeInspector
                    node={selectedNode}
                    courses={courses}
                    className="hidden md:flex w-80 border-l bg-card flex-col h-full overflow-y-auto shrink-0"
                    onClose={() => setSelectedNodeId(null)}
                    onUpdateNode={handleUpdateNode}
                    onDeleteNode={handleDeleteNode}
                  />

                  {/* Mobile overlay panel (UX-001: does not compress canvas horizontally) */}
                  <FlowNodeInspector
                    node={selectedNode}
                    courses={courses}
                    className="md:hidden absolute inset-0 z-30 bg-background flex flex-col h-full overflow-y-auto animate-in fade-in-50 slide-in-from-bottom-4 duration-200"
                    onClose={() => setSelectedNodeId(null)}
                    onUpdateNode={handleUpdateNode}
                    onDeleteNode={handleDeleteNode}
                  />
                </>
              )}
            </div>

            {/* Step Palette Selector */}
            <FlowNodePalette
              open={paletteOpen}
              onOpenChange={setPaletteOpen}
              onSelectOption={handleAddStep}
            />
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
