"use server";

import { requireAdmin } from "@/lib/admin-access";
import { createServiceClient } from "@/lib/supabase/service";
import { safeErrorInfo } from "@/lib/ai/user-facing-error";
import {
  MonthlyUsageAggregationPreviewRow,
  MonthlyUsageAggregationResult,
  getDefaultAggregationBeforeMonth,
} from "@/lib/monthly-usage-aggregation";

function parseBeforeMonth(raw: string | undefined): string {
  const value = raw ?? getDefaultAggregationBeforeMonth();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new Error("beforeMonth debe tener formato YYYY-MM-DD.");
  }
  // Enforce first day of month
  const [year, month] = value.split("-").map(Number);
  const normalized = new Date(Date.UTC(year, month - 1, 1)).toISOString().slice(0, 10);
  return normalized;
}

export async function previewMonthlyUsageAggregation(input?: {
  beforeMonth?: string;
}): Promise<MonthlyUsageAggregationPreviewRow[]> {
  await requireAdmin();
  const beforeMonth = parseBeforeMonth(input?.beforeMonth);
  const supabase = createServiceClient();

  const { data, error } = await supabase.rpc("preview_monthly_usage_aggregation", {
    p_before_month: beforeMonth,
  });

  if (error) {
    console.error("[MONTHLY_USAGE_PREVIEW_ERROR]", safeErrorInfo(error));
    if (error.message.includes("does not exist") || error.message.includes("function")) {
      throw new Error(
        "La función de preview no está disponible. Verifica que la migración 20260509110000 esté aplicada."
      );
    }
    throw new Error(`Error al previsualizar agregación: ${error.message}`);
  }

  return (data ?? []).map((row: Record<string, unknown>) => ({
    month_start: String(row.month_start ?? ""),
    event_type: String(row.event_type ?? ""),
    user_count: Number(row.user_count ?? 0),
    event_count: Number(row.event_count ?? 0),
    total_units: Number(row.total_units ?? 0),
    first_event_at: row.first_event_at ? String(row.first_event_at) : null,
    last_event_at: row.last_event_at ? String(row.last_event_at) : null,
  }));
}

// Not called automatically. Requires explicit confirmation and admin role.
// Idempotent: uses upsert, safe to run multiple times on the same data.
// Does NOT delete usage_events.
export async function runMonthlyUsageAggregation(input: {
  beforeMonth?: string;
  confirm: "RUN_MONTHLY_USAGE_AGGREGATION";
}): Promise<MonthlyUsageAggregationResult> {
  if (input.confirm !== "RUN_MONTHLY_USAGE_AGGREGATION") {
    throw new Error("Confirmación inválida.");
  }
  await requireAdmin();
  const beforeMonth = parseBeforeMonth(input.beforeMonth);
  const supabase = createServiceClient();

  const { data, error } = await supabase.rpc("aggregate_monthly_usage_summaries", {
    p_before_month: beforeMonth,
  });

  if (error) {
    console.error("[MONTHLY_USAGE_AGGREGATE_ERROR]", safeErrorInfo(error));
    if (error.message.includes("does not exist") || error.message.includes("function")) {
      throw new Error(
        "La función de agregación no está disponible. Verifica que la migración 20260509110000 esté aplicada."
      );
    }
    throw new Error(`Error al ejecutar agregación: ${error.message}`);
  }

  const affectedRows = Array.isArray(data) && data.length > 0
    ? Number((data[0] as Record<string, unknown>).affected_rows ?? 0)
    : 0;

  return { affected_rows: affectedRows };
}
