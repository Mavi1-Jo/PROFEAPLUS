"use server";

import { requireAdmin } from "@/lib/admin-access";
import { createServiceClient } from "@/lib/supabase/service";
import {
  DATA_RETENTION_DAYS,
  RETENTION_POLICIES,
  RetentionDryRunResult,
  daysAgoIso,
} from "@/lib/data-retention";
import { safeErrorInfo } from "@/lib/ai/user-facing-error";

// PROFEA-942: si la operación falla, el resultado es desconocido (null), nunca cero.
function knownRows(target: string, result: { count: number | null; error: unknown }): number | null {
  if (result.error) {
    console.warn("[DATA_RETENTION_UNKNOWN_RESULT]", target, safeErrorInfo(result.error));
    return null;
  }
  return result.count;
}

export async function getDataRetentionDryRun(): Promise<RetentionDryRunResult[]> {
  await requireAdmin();
  const supabase = createServiceClient();

  const usageCutoff = daysAgoIso(DATA_RETENTION_DAYS.usageEventsDetail);
  const sysInfoCutoff = daysAgoIso(DATA_RETENTION_DAYS.systemEventsInfo);
  const sysWarnCutoff = daysAgoIso(DATA_RETENTION_DAYS.systemEventsWarning);
  const sysErrorCutoff = daysAgoIso(DATA_RETENTION_DAYS.systemEventsError);
  const qcDraftCutoff = daysAgoIso(DATA_RETENTION_DAYS.qualityChecksDraft);
  const nowIso = new Date().toISOString();

  // Non-qc counts run in parallel — no schema dependency risk
  const [usage, sysInfo, sysWarn, sysError] = await Promise.all([
    supabase
      .from("usage_events")
      .select("*", { count: "exact", head: true })
      .lt("created_at", usageCutoff),
    supabase
      .from("system_events")
      .select("*", { count: "exact", head: true })
      .eq("severity", "info")
      .lt("created_at", sysInfoCutoff),
    supabase
      .from("system_events")
      .select("*", { count: "exact", head: true })
      .eq("severity", "warning")
      .lt("created_at", sysWarnCutoff),
    supabase
      .from("system_events")
      .select("*", { count: "exact", head: true })
      .eq("severity", "critical")
      .lt("created_at", sysErrorCutoff),
  ]);

  // quality_checks: OR query counts drafts eligible by age OR by explicit expiry.
  // Falls back to age-only count if expires_at column is not yet in remote schema.
  let qcDraftCount: number | null;
  const { count: combinedCount, error: qcError } = await supabase
    .from("quality_checks")
    .select("*", { count: "exact", head: true })
    .eq("status", "draft")
    .or(`created_at.lt.${qcDraftCutoff},expires_at.lt.${nowIso}`);

  if (qcError) {
    // expires_at likely not migrated yet on this environment
    console.warn("[DATA_RETENTION_EXPIRES_AT_FALLBACK]", safeErrorInfo(qcError));
    const fallback = await supabase
      .from("quality_checks")
      .select("*", { count: "exact", head: true })
      .eq("status", "draft")
      .lt("created_at", qcDraftCutoff);
    qcDraftCount = knownRows("quality_checks_draft", fallback);
  } else {
    qcDraftCount = combinedCount;
  }

  return [
    {
      target: "usage_events",
      policy: RETENTION_POLICIES.usage_events,
      cutoffDate: usageCutoff,
      matchingRows: knownRows("usage_events", usage),
      mode: "dry-run",
    },
    {
      target: "system_events_info",
      policy: RETENTION_POLICIES.system_events_info,
      cutoffDate: sysInfoCutoff,
      matchingRows: knownRows("system_events_info", sysInfo),
      mode: "dry-run",
    },
    {
      target: "system_events_warning",
      policy: RETENTION_POLICIES.system_events_warning,
      cutoffDate: sysWarnCutoff,
      matchingRows: knownRows("system_events_warning", sysWarn),
      mode: "dry-run",
    },
    {
      target: "system_events_error",
      policy: RETENTION_POLICIES.system_events_error,
      cutoffDate: sysErrorCutoff,
      matchingRows: knownRows("system_events_error", sysError),
      mode: "dry-run",
    },
    {
      target: "quality_checks_draft",
      policy: RETENTION_POLICIES.quality_checks_draft,
      cutoffDate: qcDraftCutoff,
      matchingRows: qcDraftCount,
      mode: "dry-run",
    },
  ];
}

// Not called automatically. Requires explicit confirmation and admin role.
// quality_checks drafts are archived (status → 'archived'), not deleted.
// usage_events and system_events rows are deleted (no personal content stored).
// expires_at filtering for quality_checks activates automatically via fallback pattern.
export async function runDataRetentionCleanup(input: {
  confirm: "RUN_RETENTION_CLEANUP";
}): Promise<RetentionDryRunResult[]> {
  if (input.confirm !== "RUN_RETENTION_CLEANUP") {
    throw new Error("Confirmación inválida.");
  }
  await requireAdmin();
  const supabase = createServiceClient();

  const usageCutoff = daysAgoIso(DATA_RETENTION_DAYS.usageEventsDetail);
  const sysInfoCutoff = daysAgoIso(DATA_RETENTION_DAYS.systemEventsInfo);
  const sysWarnCutoff = daysAgoIso(DATA_RETENTION_DAYS.systemEventsWarning);
  const sysErrorCutoff = daysAgoIso(DATA_RETENTION_DAYS.systemEventsError);
  const qcDraftCutoff = daysAgoIso(DATA_RETENTION_DAYS.qualityChecksDraft);
  const nowIso = new Date().toISOString();

  const [usage, sysInfo, sysWarn, sysError] = await Promise.all([
    supabase
      .from("usage_events")
      .delete({ count: "exact" })
      .lt("created_at", usageCutoff),
    supabase
      .from("system_events")
      .delete({ count: "exact" })
      .eq("severity", "info")
      .lt("created_at", sysInfoCutoff),
    supabase
      .from("system_events")
      .delete({ count: "exact" })
      .eq("severity", "warning")
      .lt("created_at", sysWarnCutoff),
    supabase
      .from("system_events")
      .delete({ count: "exact" })
      .eq("severity", "critical")
      .lt("created_at", sysErrorCutoff),
  ]);

  // Archive drafts: eligible by age OR explicit expiry, with same fallback as dry-run
  let qcArchivedCount: number | null;
  const { count: combinedArchived, error: qcCleanupError } = await supabase
    .from("quality_checks")
    .update({ status: "archived" }, { count: "exact" })
    .eq("status", "draft")
    .or(`created_at.lt.${qcDraftCutoff},expires_at.lt.${nowIso}`);

  if (qcCleanupError) {
    console.warn("[DATA_RETENTION_CLEANUP_EXPIRES_AT_FALLBACK]", safeErrorInfo(qcCleanupError));
    const fallback = await supabase
      .from("quality_checks")
      .update({ status: "archived" }, { count: "exact" })
      .eq("status", "draft")
      .lt("created_at", qcDraftCutoff);
    qcArchivedCount = knownRows("quality_checks_draft", fallback);
  } else {
    qcArchivedCount = combinedArchived;
  }

  return [
    {
      target: "usage_events",
      policy: RETENTION_POLICIES.usage_events,
      cutoffDate: usageCutoff,
      matchingRows: knownRows("usage_events", usage),
      mode: "execute",
    },
    {
      target: "system_events_info",
      policy: RETENTION_POLICIES.system_events_info,
      cutoffDate: sysInfoCutoff,
      matchingRows: knownRows("system_events_info", sysInfo),
      mode: "execute",
    },
    {
      target: "system_events_warning",
      policy: RETENTION_POLICIES.system_events_warning,
      cutoffDate: sysWarnCutoff,
      matchingRows: knownRows("system_events_warning", sysWarn),
      mode: "execute",
    },
    {
      target: "system_events_error",
      policy: RETENTION_POLICIES.system_events_error,
      cutoffDate: sysErrorCutoff,
      matchingRows: knownRows("system_events_error", sysError),
      mode: "execute",
    },
    {
      target: "quality_checks_draft",
      policy: RETENTION_POLICIES.quality_checks_draft,
      cutoffDate: qcDraftCutoff,
      matchingRows: qcArchivedCount,
      mode: "execute",
    },
  ];
}
