"use server";

import { requireAdmin } from "@/lib/admin-access";
import { createServiceClient } from "@/lib/supabase/service";
import {
  DATA_RETENTION_DAYS,
  RETENTION_POLICIES,
  RetentionDryRunResult,
  daysAgoIso,
} from "@/lib/data-retention";

export async function getDataRetentionDryRun(): Promise<RetentionDryRunResult[]> {
  await requireAdmin();
  const supabase = createServiceClient();

  const usageCutoff = daysAgoIso(DATA_RETENTION_DAYS.usageEventsDetail);
  const sysInfoCutoff = daysAgoIso(DATA_RETENTION_DAYS.systemEventsInfo);
  const sysWarnCutoff = daysAgoIso(DATA_RETENTION_DAYS.systemEventsWarning);
  const sysErrorCutoff = daysAgoIso(DATA_RETENTION_DAYS.systemEventsError);
  const qcDraftCutoff = daysAgoIso(DATA_RETENTION_DAYS.qualityChecksDraft);

  const [
    { count: usageCount },
    { count: sysInfoCount },
    { count: sysWarnCount },
    { count: sysErrorCount },
    { count: qcDraftByAge },
    { count: qcDraftByExpiry },
  ] = await Promise.all([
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
    supabase
      .from("quality_checks")
      .select("*", { count: "exact", head: true })
      .eq("status", "draft")
      .lt("created_at", qcDraftCutoff),
    supabase
      .from("quality_checks")
      .select("*", { count: "exact", head: true })
      .eq("status", "draft")
      .not("expires_at", "is", null)
      .lt("expires_at", new Date().toISOString()),
  ]);

  // Union: drafts older than 180 days OR explicitly expired
  const qcTotal = Math.max(qcDraftByAge ?? 0, qcDraftByExpiry ?? 0);

  return [
    {
      target: "usage_events",
      policy: RETENTION_POLICIES.usage_events,
      cutoffDate: usageCutoff,
      matchingRows: usageCount ?? 0,
      mode: "dry-run",
    },
    {
      target: "system_events_info",
      policy: RETENTION_POLICIES.system_events_info,
      cutoffDate: sysInfoCutoff,
      matchingRows: sysInfoCount ?? 0,
      mode: "dry-run",
    },
    {
      target: "system_events_warning",
      policy: RETENTION_POLICIES.system_events_warning,
      cutoffDate: sysWarnCutoff,
      matchingRows: sysWarnCount ?? 0,
      mode: "dry-run",
    },
    {
      target: "system_events_error",
      policy: RETENTION_POLICIES.system_events_error,
      cutoffDate: sysErrorCutoff,
      matchingRows: sysErrorCount ?? 0,
      mode: "dry-run",
    },
    {
      target: "quality_checks_draft",
      policy: RETENTION_POLICIES.quality_checks_draft,
      cutoffDate: qcDraftCutoff,
      matchingRows: qcTotal,
      mode: "dry-run",
    },
  ];
}

// Not called automatically. Requires explicit confirmation and admin role.
// quality_checks drafts are archived (status → 'archived'), not deleted.
// usage_events and system_events rows are deleted (no personal content stored).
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

  const [
    { count: usageCount },
    { count: sysInfoCount },
    { count: sysWarnCount },
    { count: sysErrorCount },
    { count: qcArchivedCount },
  ] = await Promise.all([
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
    // Archive drafts instead of deleting — preserves teacher work history
    supabase
      .from("quality_checks")
      .update({ status: "archived" }, { count: "exact" })
      .eq("status", "draft")
      .lt("created_at", qcDraftCutoff),
  ]);

  return [
    {
      target: "usage_events",
      policy: RETENTION_POLICIES.usage_events,
      cutoffDate: usageCutoff,
      matchingRows: usageCount ?? 0,
      mode: "execute",
    },
    {
      target: "system_events_info",
      policy: RETENTION_POLICIES.system_events_info,
      cutoffDate: sysInfoCutoff,
      matchingRows: sysInfoCount ?? 0,
      mode: "execute",
    },
    {
      target: "system_events_warning",
      policy: RETENTION_POLICIES.system_events_warning,
      cutoffDate: sysWarnCutoff,
      matchingRows: sysWarnCount ?? 0,
      mode: "execute",
    },
    {
      target: "system_events_error",
      policy: RETENTION_POLICIES.system_events_error,
      cutoffDate: sysErrorCutoff,
      matchingRows: sysErrorCount ?? 0,
      mode: "execute",
    },
    {
      target: "quality_checks_draft",
      policy: RETENTION_POLICIES.quality_checks_draft,
      cutoffDate: qcDraftCutoff,
      matchingRows: qcArchivedCount ?? 0,
      mode: "execute",
    },
  ];
}
