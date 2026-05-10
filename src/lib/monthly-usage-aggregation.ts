export type MonthlyUsageAggregationPreviewRow = {
  month_start: string;
  event_type: string;
  user_count: number;
  event_count: number;
  total_units: number;
  first_event_at: string | null;
  last_event_at: string | null;
};

export type MonthlyUsageAggregationResult = {
  affected_rows: number;
};

export function getDefaultAggregationBeforeMonth(): string {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))
    .toISOString()
    .slice(0, 10);
}

export function formatAggregationMonth(dateStr: string): string {
  const [year, month] = dateStr.split("-");
  const d = new Date(Date.UTC(Number(year), Number(month) - 1, 1));
  return d.toLocaleDateString("es-CL", { month: "long", year: "numeric" });
}

export function summarizePreviewRows(rows: MonthlyUsageAggregationPreviewRow[]): {
  totalEvents: number;
  totalUnits: number;
  distinctMonths: number;
  distinctEventTypes: number;
} {
  const months = new Set<string>();
  const types = new Set<string>();
  let totalEvents = 0;
  let totalUnits = 0;
  for (const r of rows) {
    months.add(r.month_start);
    types.add(r.event_type);
    totalEvents += r.event_count;
    totalUnits += r.total_units;
  }
  return {
    totalEvents,
    totalUnits,
    distinctMonths: months.size,
    distinctEventTypes: types.size,
  };
}
