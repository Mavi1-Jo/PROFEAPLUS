"use server";

import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { getCreditBalance, CreditError } from "@/lib/credits";
import {
  isAiCreditsUiEnabled,
  isAiCreditsEnforcementEnabled,
} from "@/lib/ai-credits-rollout";

// ── Types ─────────────────────────────────────────────────────────────────────

export type AiCreditHistoryState =
  | {
      available: false;
      reason:
        | "ui_disabled"
        | "enforcement_disabled"
        | "not_authenticated"
        | "engine_unavailable"
        | "no_data";
      message: string;
    }
  | {
      available: true;
      balance: {
        currentBalance: number;
        monthlyGrant: number;
        usedThisPeriod: number;
        periodStart: string | null;
        periodEnd: string | null;
        planType: string;
      };
      activeLots: Array<{
        id: string;
        sourceType: string;
        creditsGranted: number;
        creditsRemaining: number;
        expiresAt: string | null;
        createdAt: string;
      }>;
      recentMovements: Array<{
        id: string;
        type: string;
        label: string;
        amount: number;
        createdAt: string;
        operationType?: string | null;
        sourceType?: string | null;
      }>;
    };

// ── Label helpers ─────────────────────────────────────────────────────────────

function getLedgerLabel(type: string): string {
  const labels: Record<string, string> = {
    grant_monthly: "Créditos del plan",
    grant_recharge: "Recarga de créditos",
    grant_promo: "Créditos de promoción",
    refund: "Devolución de créditos",
    expire: "Vencimiento de lote",
    adjustment: "Ajuste de créditos",
  };
  return labels[type] ?? "Movimiento";
}

function getOperationLabel(operationType: string | null): string {
  if (!operationType) return "Uso de IA";
  const labels: Record<string, string> = {
    generate_report_full: "Informe de estudiante",
    generate_report_brief: "Informe breve",
    generate_question_bank: "Banco de preguntas",
    generate_institutional_document: "Documento institucional",
    generate_teaching_resource_simple: "Recurso pedagógico",
    generate_teaching_resource_guide: "Guía imprimible",
    generate_weekly_summary: "Resumen semanal",
    generate_message_short: "Mensaje a apoderado",
    generate_message_task: "Mensaje desde tarea",
    generate_message_alert: "Mensaje de alerta",
    generate_reinforcement_suggestion: "Apoyo a estudiantes",
    run_quality_check: "Revisión pedagógica",
    generate_grading: "Corrección con IA",
    generate_memory: "Perfil de estudiante",
    generate_style: "Mi estilo de redacción",
  };
  return labels[operationType] ?? "Uso de IA";
}

// ── getAiCreditHistoryState ───────────────────────────────────────────────────
// Safe read-only helper. Never throws. Returns available:false on any failure.
// Uses service client for all credit table queries (consistent with engine pattern).
// userId always obtained from server session — never from client input.

export async function getAiCreditHistoryState(): Promise<AiCreditHistoryState> {
  try {
    if (!isAiCreditsUiEnabled()) {
      return {
        available: false,
        reason: "ui_disabled",
        message: "La UI de Créditos IA está desactivada.",
      };
    }
    if (!isAiCreditsEnforcementEnabled()) {
      return {
        available: false,
        reason: "enforcement_disabled",
        message: "El motor de Créditos IA no está activo aún.",
      };
    }

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return {
        available: false,
        reason: "not_authenticated",
        message: "Inicia sesión para ver tu historial de créditos.",
      };
    }

    // Balance via existing RPC (service_role, idempotent, returns 0 if no wallet)
    let balance;
    try {
      balance = await getCreditBalance(user.id);
    } catch (err) {
      if (err instanceof CreditError && err.code === "CREDIT_ENGINE_UNAVAILABLE") {
        return {
          available: false,
          reason: "engine_unavailable",
          message: "El historial de Créditos IA no está disponible temporalmente.",
        };
      }
      return {
        available: false,
        reason: "engine_unavailable",
        message: "El historial de Créditos IA no está disponible temporalmente.",
      };
    }

    const serviceClient = createServiceClient();

    // Active lots — includes credits_granted and created_at beyond what getCreditBalance returns
    const { data: lotsRaw, error: lotsError } = await serviceClient
      .from("credit_lots")
      .select("id, source_type, credits_granted, credits_remaining, expires_at, created_at")
      .eq("user_id", user.id)
      .eq("status", "active")
      .gt("credits_remaining", 0)
      .order("expires_at", { ascending: true, nullsFirst: false })
      .limit(10);

    if (lotsError && isEngineError(lotsError)) {
      return {
        available: false,
        reason: "engine_unavailable",
        message: "El historial de Créditos IA no está disponible temporalmente.",
      };
    }

    // Ledger entries: grants, user-facing refunds, expirations, adjustments.
    // Excludes: reserve (internal), commit (amount=0 marker), commit_adjustment refunds (internal).
    const { data: ledgerRaw, error: ledgerError } = await serviceClient
      .from("credit_ledger")
      .select("id, type, amount, operation_type, source, created_at")
      .eq("user_id", user.id)
      .in("type", [
        "grant_monthly",
        "grant_recharge",
        "grant_promo",
        "refund",
        "expire",
        "adjustment",
      ])
      .or("type.neq.refund,source.is.null,source.neq.commit_adjustment")
      .order("created_at", { ascending: false })
      .limit(15);

    if (ledgerError && isEngineError(ledgerError)) {
      return {
        available: false,
        reason: "engine_unavailable",
        message: "El historial de Créditos IA no está disponible temporalmente.",
      };
    }

    // Committed reservations — one entry per completed AI operation,
    // with the actual credit cost in final_credits.
    const { data: reservationsRaw, error: resError } = await serviceClient
      .from("credit_reservations")
      .select("id, operation_type, estimated_credits, final_credits, resolved_at, created_at")
      .eq("user_id", user.id)
      .eq("status", "committed")
      .order("resolved_at", { ascending: false, nullsFirst: false })
      .limit(15);

    if (resError && isEngineError(resError)) {
      return {
        available: false,
        reason: "engine_unavailable",
        message: "El historial de Créditos IA no está disponible temporalmente.",
      };
    }

    // Build movements list: merge ledger entries + consumption entries
    type Movement = {
      id: string;
      type: string;
      label: string;
      amount: number;
      createdAt: string;
      operationType?: string | null;
      sourceType?: string | null;
    };

    const movementList: Movement[] = [];

    for (const entry of ledgerRaw ?? []) {
      movementList.push({
        id: entry.id as string,
        type: entry.type as string,
        label: getLedgerLabel(entry.type as string),
        amount: entry.amount as number,
        createdAt: entry.created_at as string,
        operationType: (entry.operation_type as string | null) ?? null,
        sourceType: null,
      });
    }

    for (const res of reservationsRaw ?? []) {
      const cost = (res.final_credits as number | null) ?? (res.estimated_credits as number);
      movementList.push({
        id: res.id as string,
        type: "commit",
        label: getOperationLabel((res.operation_type as string | null) ?? null),
        amount: -cost,
        createdAt:
          (res.resolved_at as string | null) ?? (res.created_at as string),
        operationType: (res.operation_type as string | null) ?? null,
        sourceType: null,
      });
    }

    // Sort by date descending, keep top 20
    movementList.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    const recentMovements = movementList.slice(0, 20);

    const activeLots = (lotsRaw ?? []).map((lot) => ({
      id: lot.id as string,
      sourceType: lot.source_type as string,
      creditsGranted: lot.credits_granted as number,
      creditsRemaining: lot.credits_remaining as number,
      expiresAt: (lot.expires_at as string | null) ?? null,
      createdAt: lot.created_at as string,
    }));

    return {
      available: true,
      balance: {
        currentBalance: balance.balance,
        monthlyGrant: balance.monthlyGrant,
        usedThisPeriod: balance.usedThisPeriod,
        periodStart: balance.periodStart,
        periodEnd: balance.periodEnd,
        planType: balance.planType,
      },
      activeLots,
      recentMovements,
    };
  } catch {
    return {
      available: false,
      reason: "engine_unavailable",
      message: "El historial de Créditos IA no está disponible temporalmente.",
    };
  }
}

// Detects engine-unavailable errors from Supabase table queries
function isEngineError(error: { message?: string; code?: string }): boolean {
  if (
    error.code === "PGRST202" || // PostgREST function not found
    error.code === "42P01" ||    // Postgres undefined_table
    error.code === "42883"       // Postgres undefined_function
  ) {
    return true;
  }

  const text = `${error.message ?? ""}`.toLowerCase();
  return text.includes("schema cache");
}
