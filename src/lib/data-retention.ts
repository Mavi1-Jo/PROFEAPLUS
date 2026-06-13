export const DATA_RETENTION_DAYS = {
  usageEventsDetail: 90,
  systemEventsInfo: 30,
  systemEventsWarning: 90,
  systemEventsError: 365,
  qualityChecksDraft: 180,
} as const;

export type RetentionTarget =
  | "usage_events"
  | "system_events_info"
  | "system_events_warning"
  | "system_events_error"
  | "quality_checks_draft";

export type RetentionDryRunResult = {
  target: RetentionTarget;
  policy: string;
  cutoffDate: string;
  matchingRows: number;
  mode: "dry-run" | "execute";
};

export const RETENTION_POLICIES: Record<RetentionTarget, string> = {
  usage_events: `Eventos de uso detallados > ${DATA_RETENTION_DAYS.usageEventsDetail} días`,
  system_events_info: `Eventos de sistema info/debug > ${DATA_RETENTION_DAYS.systemEventsInfo} días`,
  system_events_warning: `Eventos de sistema warning > ${DATA_RETENTION_DAYS.systemEventsWarning} días`,
  system_events_error: `Eventos de sistema critical > ${DATA_RETENTION_DAYS.systemEventsError} días`,
  quality_checks_draft: `Revisiones pedagógicas borrador > ${DATA_RETENTION_DAYS.qualityChecksDraft} días sin actividad`,
};

export function daysAgoIso(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return date.toISOString();
}

export function formatRetentionCutoff(isoDate: string): string {
  const date = new Date(isoDate);
  if (isNaN(date.getTime())) {
    throw new RangeError("Invalid time value");
  }
  return date.toLocaleDateString("es-CL", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC"
  });
}
