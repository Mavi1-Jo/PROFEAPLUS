import "server-only";

export type ShadowObservabilityQuery = Readonly<{
  eventIds?: readonly string[];
  createdFrom?: string;
  createdTo?: string;
  operationKeys?: readonly string[];
}>;

export type ShadowObservabilitySummary = Readonly<{
  totalEvents: number;
  distinctEvents: number;
  duplicateEvents: number;
  distinctOperations: number;
  eventsByOperation: Readonly<Record<string, number>>;
  missingRequiredFields: number;
  unknownOperationEvents: number;
  failedSafeEvents: number;
  persistenceTimeoutEvents: number | "not_available";
  personalDataFieldsDetected: number;
  rawContentFieldsDetected: number;
  secretFieldsDetected: number;
  providerCallDelta: number | "not_available";
  creditMutationDelta: number | "not_available";
  operationResultDelta: number | "not_available";
  latency: Readonly<{
    count: number;
    p50Bucket: string | "not_available";
    p95Bucket: string | "not_available";
    maxBucket: string | "not_available";
  }>;
}>;

export type ShadowObservabilityGate = Readonly<{
  qualified: boolean;
  syntheticQualification: boolean;
  enforcementAllowed: false;
  blockers: readonly string[];
  warnings: readonly string[];
}>;

const ALLOWED_COLUMNS = [
  "event_id",
  "operation_key",
  "duplicate_execution_suspected",
  "contains_raw_input",
  "contains_raw_output",
  "contains_student_data",
  "latency_bucket"
] as const;

export type AggregationRow = {
  event_id: string;
  operation_key: string;
  duplicate_execution_suspected: boolean;
  contains_raw_input: boolean;
  contains_raw_output: boolean;
  contains_student_data: boolean;
  latency_bucket: string;
};

export function evaluateShadowObservabilityGate(
  summary: ShadowObservabilitySummary,
  isSynthetic: boolean = false
): ShadowObservabilityGate {
  const blockers: string[] = [];
  const warnings: string[] = [];

  if (summary.totalEvents < (isSynthetic ? 20 : 1)) {
    blockers.push(`Insufficient events: expected at least ${isSynthetic ? 20 : 1}, got ${summary.totalEvents}`);
  }

  if (summary.distinctOperations < (isSynthetic ? 3 : 1)) {
    blockers.push(`Insufficient operations covered: expected at least ${isSynthetic ? 3 : 1}, got ${summary.distinctOperations}`);
  }

  if (summary.duplicateEvents > 0) {
    blockers.push(`Duplicates detected: ${summary.duplicateEvents}`);
  }

  if (summary.missingRequiredFields > 0) {
    blockers.push(`Missing fields detected: ${summary.missingRequiredFields}`);
  }

  if (summary.unknownOperationEvents > 0) {
    blockers.push(`Unknown operations detected: ${summary.unknownOperationEvents}`);
  }

  if (summary.personalDataFieldsDetected > 0) {
    blockers.push(`PII detected: ${summary.personalDataFieldsDetected}`);
  }

  if (summary.rawContentFieldsDetected > 0) {
    blockers.push(`Raw content detected: ${summary.rawContentFieldsDetected}`);
  }

  if (summary.secretFieldsDetected > 0) {
    blockers.push(`Secrets detected: ${summary.secretFieldsDetected}`);
  }

  const qualified = blockers.length === 0;

  return {
    qualified,
    syntheticQualification: isSynthetic && qualified,
    enforcementAllowed: false,
    blockers,
    warnings
  };
}

export function aggregateShadowEvidence(
  rows: readonly Partial<AggregationRow>[]
): ShadowObservabilitySummary {
  let totalEvents = 0;
  let duplicateEvents = 0;
  let missingRequiredFields = 0;
  let unknownOperationEvents = 0;
  let personalDataFieldsDetected = 0;
  let rawContentFieldsDetected = 0;
  const secretFieldsDetected = 0;
  let validLatencyCount = 0;

  const eventIds = new Set<string>();
  const operations = new Set<string>();
  const eventsByOp: Record<string, number> = {};

  for (const row of rows) {
    totalEvents++;

    if (!row.event_id || !row.operation_key) {
      missingRequiredFields++;
      continue;
    }

    eventIds.add(row.event_id);

    if (row.operation_key === "unknown") {
      unknownOperationEvents++;
    } else {
      operations.add(row.operation_key);
      eventsByOp[row.operation_key] = (eventsByOp[row.operation_key] || 0) + 1;
    }

    if (row.duplicate_execution_suspected === true) {
      duplicateEvents++;
    }

    if (row.contains_student_data === true) {
      personalDataFieldsDetected++;
    }

    if (row.contains_raw_input === true || row.contains_raw_output === true) {
      rawContentFieldsDetected++;
    }
    
    // We don't have a specific secret field, but if we did, we'd check it here.
    // For now it remains 0 as per the database schema absent of secrets.

    if (row.latency_bucket) {
      validLatencyCount++;
    }
  }

  return {
    totalEvents,
    distinctEvents: eventIds.size,
    duplicateEvents,
    distinctOperations: operations.size,
    eventsByOperation: eventsByOp,
    missingRequiredFields,
    unknownOperationEvents,
    failedSafeEvents: 0,
    persistenceTimeoutEvents: "not_available",
    personalDataFieldsDetected,
    rawContentFieldsDetected,
    secretFieldsDetected,
    providerCallDelta: "not_available",
    creditMutationDelta: "not_available",
    operationResultDelta: "not_available",
    latency: {
      count: validLatencyCount,
      p50Bucket: "not_available",
      p95Bucket: "not_available",
      maxBucket: "not_available",
    }
  };
}

export async function readShadowObservability(
  query: ShadowObservabilityQuery,
  fetchRows: (columns: string, eventIds: readonly string[]) => Promise<readonly Partial<AggregationRow>[]>
): Promise<ShadowObservabilitySummary> {
  if (!query.eventIds || query.eventIds.length === 0) {
    throw new Error("Queries without eventIds filter are rejected to protect privacy.");
  }

  const columns = ALLOWED_COLUMNS.join(", ");
  const rows = await fetchRows(columns, query.eventIds);

  return aggregateShadowEvidence(rows);
}
