import "server-only";
import { createServiceClient } from "@/lib/supabase/service";
import type { AulaGuardShadowEvidenceStore } from "./shadow-evidence-store";
import type {
  AulaGuardShadowEvidenceRecord,
  AulaGuardPrivateAggregateSnapshot
} from "./private-persistence-types";

export function createPrivateAulaGuardShadowEvidenceStore(): AulaGuardShadowEvidenceStore {
  return {
    async insertIfAbsent(
      record: AulaGuardShadowEvidenceRecord
    ): Promise<{ status: "inserted" | "duplicate" | "failed_safe" }> {
      try {
        const supabase = createServiceClient();
        const { error } = await supabase
          .from("aulaguard_shadow_evidence")
          .insert({
            schema_version: record.schemaVersion,
            event_id: record.eventId,
            request_fingerprint: record.requestFingerprint,
            occurred_at_minute_bucket: record.occurredAtMinuteBucket,
            expires_at: record.expiresAt,
            phase: record.phase,
            operation_key: record.operationKey,
            module_key: record.moduleKey,
            plan_tier: record.planTier,
            source: record.source,
            scope_proposed_decision: record.scopeProposedDecision,
            scope_effective_decision: record.scopeEffectiveDecision,
            hard_cost_decision: record.hardCostDecision,
            reason_groups: record.reasonGroups,
            integration_warnings: record.integrationWarnings,
            input_size_bucket: record.inputSizeBucket,
            output_size_bucket: record.outputSizeBucket,
            latency_bucket: record.latencyBucket,
            file_count_bucket: record.fileCountBucket,
            result_class: record.resultClass,
            executor_calls_observed: record.executorCallsObserved,
            duplicate_execution_suspected: record.duplicateExecutionSuspected,
            contains_raw_input: record.containsRawInput,
            contains_raw_output: record.containsRawOutput,
            contains_student_data: record.containsStudentData
          });
          
        if (error) {
          if (error.code === "23505") {
            return { status: "duplicate" };
          }
          return { status: "failed_safe" };
        }
        
        return { status: "inserted" };
      } catch (e) {
        return { status: "failed_safe" };
      }
    },

    async readAggregate(): Promise<AulaGuardPrivateAggregateSnapshot> {
      throw new Error("readAggregate not implemented for 18.43B");
    },

    async countProbeEvidenceByEventId(eventId: string): Promise<number> {
      if (!eventId.startsWith("probe-")) return 0;
      const supabase = createServiceClient();
      const { count } = await supabase
        .from("aulaguard_shadow_evidence")
        .select("*", { count: "exact", head: true })
        .eq("event_id", eventId);
      return count ?? 0;
    },

    async deleteProbeEvidenceByEventId(eventId: string): Promise<number> {
      if (!eventId.startsWith("probe-")) return 0;
      const supabase = createServiceClient();
      const { data } = await supabase
        .from("aulaguard_shadow_evidence")
        .delete()
        .eq("event_id", eventId)
        .select("event_id");
      return data?.length ?? 0;
    }
  };
}
