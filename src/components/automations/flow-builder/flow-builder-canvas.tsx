"use client";

import React from "react";
import { Plus, ArrowDown, ChevronDown, ChevronUp, Sparkles, Layers } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FlowBuilderNode, FlowValidationResult } from "@/lib/domains/automation/flow-builder-types";
import { FlowBuilderNodeWrapper } from "./flow-builder-node";
import { TriggerNodeView } from "./nodes/trigger-node";
import { ConditionNodeView } from "./nodes/condition-node";
import { ActionNodeView } from "./nodes/action-node";

interface FlowBuilderCanvasProps {
  nodes: FlowBuilderNode[];
  selectedNodeId: string | null;
  validation: FlowValidationResult;
  onSelectNode: (nodeId: string) => void;
  onDeleteNode: (nodeId: string) => void;
  onOpenPalette: (insertAfterStepOrder?: number) => void;
  onMoveNode: (nodeId: string, direction: "up" | "down") => void;
}

export function FlowBuilderCanvas({
  nodes,
  selectedNodeId,
  validation,
  onSelectNode,
  onDeleteNode,
  onOpenPalette,
  onMoveNode,
}: FlowBuilderCanvasProps) {
  // Sort nodes in visual sequence order
  const sortedNodes = [...nodes].sort((a, b) => a.stepOrder - b.stepOrder);
  const nodeErrors = new Map<string, string>();
  validation.issues.forEach((i) => {
    if (i.nodeId && i.severity === "ERROR" && !nodeErrors.has(i.nodeId)) {
      nodeErrors.set(i.nodeId, i.message);
    }
  });

  const actionNodes = nodes.filter((n) => n.type === "action");

  return (
    <div
      className="flex-1 overflow-y-auto p-6 md:p-10 flex flex-col items-center min-h-[500px] bg-muted/10 relative"
      data-testid="flow-builder-canvas"
    >
      <div className="w-full max-w-lg flex flex-col items-center space-y-4">
        {sortedNodes.map((node, index) => {
          const isSelected = selectedNodeId === node.id;
          const hasError = nodeErrors.has(node.id);
          const isTrigger = node.type === "trigger";
          const isFirstAction = node.type === "action" && index === 1;
          const isLast = index === sortedNodes.length - 1;

          return (
            <React.Fragment key={node.id}>
              {/* Connector from previous step */}
              {index > 0 && (
                <div className="flex flex-col items-center my-1 select-none">
                  <div className="w-0.5 h-6 bg-border" />
                  <div className="w-5 h-5 rounded-full border bg-card flex items-center justify-center text-muted-foreground/60 shadow-2xs">
                    <ArrowDown className="w-3 h-3" />
                  </div>
                  <div className="w-0.5 h-6 bg-border" />
                </div>
              )}

              {/* Node Card */}
              <div className="relative w-full flex items-center gap-2">
                <FlowBuilderNodeWrapper
                  node={node}
                  isSelected={isSelected}
                  hasError={hasError}
                  errorMessage={nodeErrors.get(node.id)}
                  onSelect={onSelectNode}
                  onDelete={onDeleteNode}
                >
                  {isTrigger && <TriggerNodeView node={node} />}
                  {node.type === "condition" && <ConditionNodeView node={node} />}
                  {node.type === "action" && <ActionNodeView node={node} />}
                </FlowBuilderNodeWrapper>

                {/* Vertical Reorder Buttons (Accessibility & Touch Fallback) */}
                {!isTrigger && (
                  <div className="flex flex-col gap-1 shrink-0">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="w-6 h-6 text-muted-foreground hover:text-foreground"
                      disabled={index <= 1}
                      onClick={() => onMoveNode(node.id, "up")}
                      title="Mover paso arriba"
                      aria-label="Mover paso arriba"
                    >
                      <ChevronUp className="w-3.5 h-3.5" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="w-6 h-6 text-muted-foreground hover:text-foreground"
                      disabled={isLast}
                      onClick={() => onMoveNode(node.id, "down")}
                      title="Mover paso abajo"
                      aria-label="Mover paso abajo"
                    >
                      <ChevronDown className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                )}
              </div>
            </React.Fragment>
          );
        })}

        {/* Empty Action Callout if only trigger exists */}
        {actionNodes.length === 0 && (
          <div className="w-full text-center py-6 px-4 border border-dashed rounded-xl bg-card/60 text-muted-foreground space-y-2 mt-4">
            <Sparkles className="w-6 h-6 mx-auto text-primary/60" />
            <p className="text-xs font-semibold text-foreground">
              Define qué acción debe ocurrir
            </p>
            <p className="text-2xs max-w-xs mx-auto">
              Añade una acción docente (como crear una tarea o redactar un mensaje con IA) para completar este flujo.
            </p>
          </div>
        )}

        {/* Bottom Sequence Inserter */}
        <div className="flex flex-col items-center pt-2 select-none">
          <div className="w-0.5 h-6 bg-border" />
          <Button
            type="button"
            variant="outline"
            size="sm"
            data-testid="btn-add-step"
            className="text-xs h-9 px-4 rounded-full border-dashed hover:border-primary hover:text-primary gap-1.5 shadow-2xs"
            onClick={() => onOpenPalette()}
          >
            <Plus className="w-3.5 h-3.5" />
            Añadir paso a la secuencia
          </Button>
        </div>
      </div>
    </div>
  );
}
