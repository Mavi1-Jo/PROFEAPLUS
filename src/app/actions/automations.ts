"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import {
  requireCurrentLegalAcceptance,
  isLegalAcceptanceRequiredError,
} from "@/lib/legal/server-legal-guard";
import {
  getAutomationCatalog,
  getTeacherAutomationDefinitions,
  getTeacherAutomationExecutions,
  getTeacherPendingApprovals,
  createOrActivateAutomationDefinition,
  updateAutomationDefinitionStatus,
  resolveAutomationApproval,
  simulateAutomationDryRun,
  AutomationCatalogItem,
  AutomationDefinitionRecord,
  AutomationExecutionRecord,
  AutomationApprovalRecord,
  DryRunSimulationResult,
} from "@/lib/domains/automation/automation-service";
import { ApprovalPreference } from "@/lib/automation/types";

async function getAuthenticatedUser() {
  try {
    await requireCurrentLegalAcceptance();
  } catch (error) {
    if (isLegalAcceptanceRequiredError(error)) {
      throw new Error((error as Error).message);
    }
    throw error;
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    throw new Error("No autenticado. Por favor inicia sesión.");
  }

  return { supabase, user };
}

/**
 * Returns the catalog of 29 templates formatted for the teacher.
 */
export async function getAutomationCatalogAction(): Promise<AutomationCatalogItem[]> {
  return getAutomationCatalog();
}

/**
 * Returns the logged-in teacher's configured automations.
 */
export async function getTeacherAutomationsAction(): Promise<AutomationDefinitionRecord[]> {
  const { supabase, user } = await getAuthenticatedUser();
  return getTeacherAutomationDefinitions(supabase, user.id);
}

/**
 * Returns recent execution history for the teacher.
 */
export async function getAutomationHistoryAction(limit = 20): Promise<AutomationExecutionRecord[]> {
  const { supabase, user } = await getAuthenticatedUser();
  return getTeacherAutomationExecutions(supabase, user.id, limit);
}

/**
 * Returns pending human approvals for the teacher.
 */
export async function getPendingApprovalsAction(): Promise<AutomationApprovalRecord[]> {
  const { supabase, user } = await getAuthenticatedUser();
  return getTeacherPendingApprovals(supabase, user.id);
}

/**
 * Creates or activates an automation from a catalog template.
 */
export async function createOrActivateAutomationAction(params: {
  templateId: string;
  courseId?: string;
  approvalPreference?: ApprovalPreference;
  status?: "ENABLED" | "PAUSED" | "DRAFT";
}): Promise<{ definitionId: string; versionId: string; status: string }> {
  const { supabase, user } = await getAuthenticatedUser();
  const res = await createOrActivateAutomationDefinition(supabase, user.id, params);
  revalidatePath("/app/automatizaciones");
  return res;
}

/**
 * Updates status of an automation definition (ENABLED, PAUSED, ARCHIVED).
 */
export async function updateAutomationStatusAction(
  definitionId: string,
  status: "ENABLED" | "PAUSED" | "ARCHIVED"
): Promise<{ success: true }> {
  const { supabase, user } = await getAuthenticatedUser();
  await updateAutomationDefinitionStatus(supabase, user.id, definitionId, status);
  revalidatePath("/app/automatizaciones");
  return { success: true };
}

/**
 * Resolves a pending approval (APPROVED or REJECTED).
 */
export async function resolveApprovalAction(
  approvalId: string,
  decision: "APPROVED" | "REJECTED"
): Promise<{ success: true }> {
  const { supabase, user } = await getAuthenticatedUser();
  try {
    const res = await resolveAutomationApproval(supabase, user.id, approvalId, decision);
    if (!res.success) {
      throw new Error("No se pudo procesar la aprobación o la acción ya fue resuelta.");
    }
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.startsWith("Decisión") ||
       error.message.startsWith("No se pudo") ||
       error.message.startsWith("Identificador"))
    ) {
      throw error;
    }
    throw new Error("No se pudo procesar la aprobación de la automatización.");
  }
  revalidatePath("/app/automatizaciones");
  return { success: true };
}

/**
 * Deterministic dry-run simulation of an automation flow without side-effects.
 */
export async function simulateDryRunAction(
  templateId: string,
  courseName?: string
): Promise<DryRunSimulationResult> {
  return simulateAutomationDryRun(templateId, { courseName });
}

// ─────────────────────────────────────────────────────────────
// REQ-045 Flow Builder Custom Flow Server Actions
// ─────────────────────────────────────────────────────────────

import {
  saveCustomFlowDefinition,
  getCustomFlowDefinition,
  templateToCustomFlowGraph,
} from "@/lib/domains/automation/flow-builder-service";
import { validateFlowBuilderGraph } from "@/lib/domains/automation/flow-builder-validator";
import type {
  FlowBuilderGraph,
  FlowValidationResult,
} from "@/lib/domains/automation/flow-builder-types";

/**
 * Saves or updates a custom flow created in the Flow Builder.
 */
export async function saveCustomFlowAction(params: {
  definitionId?: string;
  name: string;
  description?: string;
  graph: FlowBuilderGraph;
  status?: "DRAFT" | "ENABLED" | "PAUSED";
}): Promise<{ definitionId: string; versionId: string; status: string }> {
  const { supabase, user } = await getAuthenticatedUser();
  const res = await saveCustomFlowDefinition(supabase, user.id, params);
  revalidatePath("/app/automatizaciones");
  return res;
}

/**
 * Retrieves a custom flow definition and its visual FlowBuilderGraph.
 */
export async function getCustomFlowAction(definitionId: string): Promise<{
  definitionId: string;
  name: string;
  description: string | null;
  status: string;
  graph: FlowBuilderGraph;
}> {
  const { supabase, user } = await getAuthenticatedUser();
  return getCustomFlowDefinition(supabase, user.id, definitionId);
}

/**
 * Validates a FlowBuilderGraph server-side without persisting.
 */
export async function validateCustomFlowAction(
  graph: FlowBuilderGraph,
  requireCanEnable = false
): Promise<FlowValidationResult> {
  return validateFlowBuilderGraph(graph, { requireCanEnable });
}

/**
 * Converts a template into a starting FlowBuilderGraph for custom editing.
 */
export async function getTemplateAsCustomFlowAction(
  templateId: string
): Promise<FlowBuilderGraph> {
  return templateToCustomFlowGraph(templateId);
}

