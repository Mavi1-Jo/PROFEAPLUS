import type { AulaGuardEvidenceSink } from "./sink";
import type { AulaGuardOperationalEvent } from "./types";
import type { AulaGuardShadowEvidenceRecord } from "./private-persistence-types";
import type { AulaGuardShadowEvidenceStore } from "./shadow-evidence-store";
import { AULAGUARD_SHADOW_EVIDENCE_RETENTION_DAYS, AULAGUARD_PRIVATE_PERSISTENCE_TIMEOUT_MS } from "./private-persistence-constants";

export class PrivateAulaGuardShadowEvidenceSink implements AulaGuardEvidenceSink {
  readonly sinkName = "PrivateAulaGuardShadowEvidenceSink";
  private store: AulaGuardShadowEvidenceStore;
  private timeoutMs: number;

  constructor(input: {
    store: AulaGuardShadowEvidenceStore;
    timeoutMs?: number;
  }) {
    this.store = input.store;
    this.timeoutMs = input.timeoutMs ?? AULAGUARD_PRIVATE_PERSISTENCE_TIMEOUT_MS;
  }

  async record(event: AulaGuardOperationalEvent): Promise<"recorded" | "failed_safe" | "noop"> {
    try {
      const record = this.mapToRecord(event);

      const operation = this.store.insertIfAbsent(record).then(res => {
        if (res.status === "failed_safe") return "failed_safe" as const;
        return "recorded" as const;
      }).catch(() => "failed_safe" as const);

      const timeout = new Promise<"failed_safe">(resolve => {
        setTimeout(() => resolve("failed_safe" as const), this.timeoutMs);
      });

      return Promise.race([operation, timeout]);
    } catch (error) {
      return "failed_safe";
    }
  }

  private mapToRecord(event: AulaGuardOperationalEvent): AulaGuardShadowEvidenceRecord {
    // occurredAtMinuteBucket is already a Unix timestamp in ms (floor to minute)
    const nowMs = event.occurredAtMinuteBucket;
    const retentionMs = AULAGUARD_SHADOW_EVIDENCE_RETENTION_DAYS * 24 * 60 * 60 * 1000;
    const expiresAt = new Date(nowMs + retentionMs).toISOString();

    return {
      schemaVersion: "1",
      eventId: event.eventId,
      requestFingerprint: event.requestFingerprint,
      occurredAtMinuteBucket: nowMs,
      expiresAt: expiresAt,
      phase: event.phase,
      operationKey: event.operationKey.substring(0, 50),
      moduleKey: event.moduleKey ? event.moduleKey.substring(0, 50) : null,
      planTier: event.planTier ? event.planTier.substring(0, 50) : null,
      source: event.source.substring(0, 50),
      scopeProposedDecision: event.scopeProposedDecision.substring(0, 50),
      scopeEffectiveDecision: event.scopeEffectiveDecision.substring(0, 50),
      hardCostDecision: event.hardCostDecision ? event.hardCostDecision.substring(0, 50) : null,
      reasonGroups: event.reasonGroups.slice(0, 10).map(r => r.substring(0, 50)),
      integrationWarnings: event.integrationWarnings.slice(0, 10).map(w => w.substring(0, 100)),
      inputSizeBucket: event.inputSizeBucket,
      outputSizeBucket: event.outputSizeBucket,
      latencyBucket: event.latencyBucket,
      fileCountBucket: event.fileCountBucket,
      resultClass: event.resultClass,
      executorCallsObserved: event.executorCallsObserved,
      duplicateExecutionSuspected: event.duplicateExecutionSuspected,
      containsRawInput: false,
      containsRawOutput: false,
      containsStudentData: false
    };
  }
}
