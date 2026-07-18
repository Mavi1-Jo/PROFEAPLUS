import type {
  AulaGuardShadowEvidenceRecord,
  AulaGuardPrivateAggregateSnapshot
} from "./private-persistence-types";

export interface AulaGuardShadowEvidenceStore {
  insertIfAbsent(
    record: AulaGuardShadowEvidenceRecord
  ): Promise<{
    status: "inserted" | "duplicate" | "failed_safe";
  }>;

  readAggregate(input: {
    fromMinuteBucket: number;
    toMinuteBucket: number;
  }): Promise<AulaGuardPrivateAggregateSnapshot>;

  purgeExpired?(input: {
    nowMs: number;
  }): Promise<{
    deletedRows: number;
  }>;

  countProbeEvidenceByEventId?(eventId: string): Promise<number>;
  deleteProbeEvidenceByEventId?(eventId: string): Promise<number>;
}
