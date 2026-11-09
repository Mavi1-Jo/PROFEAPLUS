"use client";

import React from "react";
import { Trash2, GripVertical, Settings2, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { FlowBuilderNode as FlowBuilderNodeType } from "@/lib/domains/automation/flow-builder-types";

interface FlowBuilderNodeProps {
  node: FlowBuilderNodeType;
  isSelected: boolean;
  hasError?: boolean;
  errorMessage?: string;
  onSelect: (nodeId: string) => void;
  onDelete: (nodeId: string) => void;
  children: React.ReactNode;
}

export function FlowBuilderNodeWrapper({
  node,
  isSelected,
  hasError,
  errorMessage,
  onSelect,
  onDelete,
  children,
}: FlowBuilderNodeProps) {
  const isTrigger = node.type === "trigger";

  return (
    <div
      tabIndex={0}
      role="button"
      aria-label={`Paso ${node.stepOrder}: ${node.title}`}
      data-testid={`flow-node-${node.id}`}
      data-node-type={node.type}
      onClick={() => onSelect(node.id)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect(node.id);
        }
      }}
      className={`relative group w-full max-w-md rounded-xl border bg-card p-4 transition-all shadow-sm outline-none cursor-pointer select-none text-left ${
        isSelected
          ? "ring-2 ring-primary border-primary shadow-md"
          : "hover:border-primary/50 hover:shadow"
      } ${hasError ? "border-destructive ring-1 ring-destructive" : ""}`}
    >
      {/* Top Header */}
      <div className="flex items-start justify-between gap-2 mb-2">
        <div className="flex items-start gap-2 flex-1 min-w-0">
          <span className="flex items-center justify-center w-5 h-5 rounded-full bg-muted text-muted-foreground font-bold text-2xs shrink-0 mt-0.5">
            {node.stepOrder}
          </span>
          <Badge
            variant={
              isTrigger
                ? "default"
                : node.type === "condition"
                ? "secondary"
                : "outline"
            }
            className="text-2xs uppercase tracking-wider font-semibold shrink-0 mt-0.5"
          >
            {isTrigger ? "Inicio" : node.type === "condition" ? "Criterio" : "Paso a realizar"}
          </Badge>
          <span className="text-xs font-semibold text-foreground line-clamp-2 leading-tight flex-1">
            {node.title}
          </span>
        </div>

        <div className="flex items-center gap-1 opacity-80 group-hover:opacity-100 shrink-0">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="w-7 h-7 text-muted-foreground hover:text-foreground"
            onClick={(e) => {
              e.stopPropagation();
              onSelect(node.id);
            }}
            title="Configurar paso"
            aria-label="Configurar paso"
          >
            <Settings2 className="w-3.5 h-3.5" />
          </Button>

          {!isTrigger && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              data-testid={`delete-node-${node.id}`}
              className="w-7 h-7 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
              onClick={(e) => {
                e.stopPropagation();
                onDelete(node.id);
              }}
              title="Eliminar paso"
              aria-label="Eliminar paso"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </Button>
          )}

          <GripVertical className="w-3.5 h-3.5 text-muted-foreground/40 cursor-grab" />
        </div>
      </div>

      {/* Node Body */}
      <div className="text-xs text-muted-foreground pl-7">{children}</div>

      {/* Error Badge if any */}
      {hasError && errorMessage && (
        <div className="mt-2.5 flex items-center gap-1.5 text-2xs text-destructive bg-destructive/10 px-2.5 py-1 rounded-md">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}
    </div>
  );
}
