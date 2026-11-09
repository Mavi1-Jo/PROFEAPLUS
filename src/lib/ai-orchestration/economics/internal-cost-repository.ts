/**
 * PROFE A+ — AI ORCHESTRATION (AIORCH-MP05)
 * Internal Cost Repository, Self-Budget & ROI Evaluation Authority
 *
 * Implements append-only cost tracking, transport-agnostic budget limits,
 * FX-aware normalization, and deterministic ROI computation.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  AiInternalCostEvent,
  RecordInternalCostEventInput,
  AiOrchSelfBudgetEvaluation,
  SavingsComparisonInput,
  AiOrchRoiComputationResult,
  AiOrchInternalCostCategory,
  CogsProvenance,
} from "./internal-cost-types";

export class InternalCostRepository {
  constructor(private readonly supabase: SupabaseClient) {}

  // ---------------------------------------------------------------------------
  // 1. Record Internal Cost Event (Append-Only)
  // ---------------------------------------------------------------------------
  async recordCostEvent(input: RecordInternalCostEventInput): Promise<AiInternalCostEvent> {
    const environment = input.environment ?? "local";
    const currency = input.currency ?? "USD";

    // FX Normalization Logic:
    // If USD, normalized amount is simply the amount.
    // If non-USD and fxRate is provided, compute normalizedUsdAmount = amount * fxRate.
    // If non-USD and fxRate is absent, normalizedUsdAmount MUST be null (UNKNOWN, NEVER ZERO!).
    let normalizedUsd: number | null = null;
    if (currency.toUpperCase() === "USD") {
      normalizedUsd = input.amount;
    } else if (input.fxRate && input.fxRate > 0) {
      normalizedUsd = Number((input.amount * input.fxRate).toFixed(6));
    } else {
      normalizedUsd = null; // UNKNOWN FX -> UNKNOWN USD
    }

    const { data, error } = await this.supabase
      .from("ai_internal_cost_events")
      .insert({
        cost_category: input.costCategory,
        environment,
        operation_ref: input.operationRef ?? null,
        provider: input.provider ?? null,
        model_id: input.modelId ?? null,
        transport: input.transport ?? null,
        inference_provider: input.inferenceProvider ?? null,
        amount: input.amount,
        currency,
        normalized_usd_amount: normalizedUsd,
        cost_provenance: input.costProvenance,
        fx_rate: input.fxRate ?? null,
        fx_source: input.fxSource ?? null,
        fx_observed_at: input.fxObservedAt ?? null,
        price_snapshot_id: input.priceSnapshotId ?? null,
        occurred_at: input.occurredAt ?? new Date().toISOString(),
        metadata: input.metadata ?? {},
      })
      .select()
      .single();

    if (error || !data) {
      throw new Error(`Failed to record internal cost event: ${error?.message ?? "unknown error"}`);
    }

    return this.mapCostEventRow(data);
  }

  // ---------------------------------------------------------------------------
  // 2. Query Events in Time Window
  // ---------------------------------------------------------------------------
  async queryEvents(
    environment: string,
    startDate: string,
    endDate: string
  ): Promise<readonly AiInternalCostEvent[]> {
    const { data, error } = await this.supabase
      .from("ai_internal_cost_events")
      .select("*")
      .eq("environment", environment)
      .gte("occurred_at", startDate)
      .lte("occurred_at", endDate)
      .order("occurred_at", { ascending: true });

    if (error) {
      throw new Error(`Failed to query internal cost events: ${error.message}`);
    }

    return (data ?? []).map((r) => this.mapCostEventRow(r));
  }

  // ---------------------------------------------------------------------------
  // 3. Self-Budget State Evaluation
  // ---------------------------------------------------------------------------
  async getAiOrchSelfBudgetState(
    environment = "local",
    asOfDate = new Date().toISOString()
  ): Promise<AiOrchSelfBudgetEvaluation> {
    // 1. Fetch budget policy strictly scoped to the exact environment (no cross-env fallback)
    const { data: policyData } = await this.supabase
      .from("ai_self_budget_policies")
      .select("monthly_budget_usd, warning_threshold_pct")
      .eq("environment", environment)
      .maybeSingle();

    const policyConfigured = Boolean(policyData);
    let monthlyBudgetUsd: number | null = null;
    let warningPct = 80.0;

    if (policyData) {
      monthlyBudgetUsd = Number(policyData.monthly_budget_usd);
      warningPct = Number(policyData.warning_threshold_pct);
    } else if (environment === "local") {
      monthlyBudgetUsd = 5.0; // Invariant: DEVELOPMENT_SELF_BUDGET_USD=5
    } else {
      monthlyBudgetUsd = null; // Invariant: PRODUCTION and STAGING remain UNSET
    }

    // 2. Determine monthly window start (1st of the month)
    const asOf = new Date(asOfDate);
    const windowStart = new Date(Date.UTC(asOf.getUTCFullYear(), asOf.getUTCMonth(), 1)).toISOString();

    // 3. Query internal cost events in current month
    const events = await this.queryEvents(environment, windowStart, asOfDate);

    let measuredSpend = 0;
    let estimatedSpend = 0;
    let hasUnknownCosts = false;

    for (const ev of events) {
      if (ev.normalizedUsdAmount === null || ev.costProvenance === "UNKNOWN") {
        hasUnknownCosts = true;
        // Invariant: Never convert unknown into zero, but do not hallucinate an exact value
        continue;
      }

      if (ev.costProvenance === "DIRECT_MEASURED") {
        measuredSpend += ev.normalizedUsdAmount;
      } else {
        estimatedSpend += ev.normalizedUsdAmount;
      }
    }

    const totalSpendUsd = Number((measuredSpend + estimatedSpend).toFixed(6));

    let budgetState: "OK" | "WARNING" | "EXHAUSTED" | "UNKNOWN" = "OK";
    let remainingBudgetUsd: number | null = null;
    let isOptimizationAllowed = true;

    if (monthlyBudgetUsd === null) {
      // Invariant: MISSING_BUDGET_POLICY_MEANS_UNLIMITED=False
      budgetState = "UNKNOWN";
      remainingBudgetUsd = null;
      isOptimizationAllowed = false; // Fail-closed for paid internal automation in unbudgeted envs
    } else {
      remainingBudgetUsd = Number(Math.max(0, monthlyBudgetUsd - totalSpendUsd).toFixed(6));
      if (totalSpendUsd >= monthlyBudgetUsd) {
        budgetState = "EXHAUSTED";
        isOptimizationAllowed = false;
      } else if (totalSpendUsd >= monthlyBudgetUsd * (warningPct / 100)) {
        budgetState = "WARNING";
        isOptimizationAllowed = true;
      } else {
        budgetState = "OK";
        isOptimizationAllowed = true;
      }
    }

    return {
      environment,
      monthlyBudgetUsd,
      policyConfigured,
      measuredSpendUsd: Number(measuredSpend.toFixed(6)),
      estimatedSpendUsd: Number(estimatedSpend.toFixed(6)),
      totalSpendUsd,
      remainingBudgetUsd,
      hasUnknownCosts,
      budgetState,
      isOptimizationAllowed,
      isProductTrafficAffected: false, // Invariant: teacher requests are NEVER blocked
      isPassiveHealthDisabled: false, // Invariant: core passive health is NEVER disabled
    };
  }

  // ---------------------------------------------------------------------------
  // 4. Deterministic ROI & Savings Computation
  // ---------------------------------------------------------------------------
  computeAiOrchRoi(
    selfCostUsd: number | null,
    savingsComparison?: SavingsComparisonInput | null
  ): AiOrchRoiComputationResult {
    // 1. Check if comparison is present and valid
    if (!savingsComparison || !savingsComparison.isComparable) {
      return {
        aiOrchSelfCostUsd: selfCostUsd,
        savingsGeneratedUsd: "UNKNOWN",
        netAiOrchBenefitUsd: "UNKNOWN",
        roi: "UNKNOWN",
        confidence: "UNKNOWN",
        semanticState: "INVALID_OR_MISSING_BASELINE",
        reason: "Savings cannot be claimed without an attributable and comparable baseline.",
      };
    }

    // 2. Check if self-cost is unknown
    if (selfCostUsd === null) {
      return {
        aiOrchSelfCostUsd: null,
        savingsGeneratedUsd: "UNKNOWN",
        netAiOrchBenefitUsd: "UNKNOWN",
        roi: "UNKNOWN",
        confidence: "UNKNOWN",
        semanticState: "UNKNOWN_SELF_COST",
        reason: "Internal AIORCH self-cost is unknown, preventing exact ROI computation.",
      };
    }

    // 3. Compute Savings: baseline - current
    const savings = Number(
      (savingsComparison.baselineTotalCostUsd - savingsComparison.currentTotalCostUsd).toFixed(6)
    );

    // 4. Net Benefit: savings - selfCost
    const netBenefit = Number((savings - selfCostUsd).toFixed(6));

    // 5. Zero self-cost handling: Invariant: NEVER return Infinity
    if (selfCostUsd === 0) {
      return {
        aiOrchSelfCostUsd: 0,
        savingsGeneratedUsd: savings,
        netAiOrchBenefitUsd: netBenefit,
        roi: "NOT_APPLICABLE_ZERO_COST",
        confidence: "HIGH",
        semanticState: "ZERO_INTERNAL_COST",
        reason: "AIORCH incurred zero internal cost; ROI ratio is not mathematically applicable.",
      };
    }

    // 6. Normal ROI calculation: net benefit / self cost
    const roiRatio = Number((netBenefit / selfCostUsd).toFixed(4));

    return {
      aiOrchSelfCostUsd: selfCostUsd,
      savingsGeneratedUsd: savings,
      netAiOrchBenefitUsd: netBenefit,
      roi: roiRatio,
      confidence: "HIGH",
      semanticState: "COMPUTED_WITH_EVIDENCE",
      reason: `Net benefit of $${netBenefit} achieved with internal cost of $${selfCostUsd}.`,
    };
  }

  // ---------------------------------------------------------------------------
  // Helper Mapper
  // ---------------------------------------------------------------------------
  private mapCostEventRow(row: Record<string, unknown>): AiInternalCostEvent {
    return {
      eventId: String(row.event_id),
      costCategory: row.cost_category as AiOrchInternalCostCategory,
      environment: String(row.environment),
      operationRef: row.operation_ref ? String(row.operation_ref) : null,
      provider: row.provider ? String(row.provider) : null,
      modelId: row.model_id ? String(row.model_id) : null,
      transport: row.transport ? String(row.transport) : null,
      inferenceProvider: row.inference_provider ? String(row.inference_provider) : null,
      amount: Number(row.amount),
      currency: String(row.currency),
      normalizedUsdAmount: row.normalized_usd_amount !== null && row.normalized_usd_amount !== undefined ? Number(row.normalized_usd_amount) : null,
      costProvenance: row.cost_provenance as CogsProvenance,
      fxRate: row.fx_rate !== null && row.fx_rate !== undefined ? Number(row.fx_rate) : null,
      fxSource: row.fx_source ? String(row.fx_source) : null,
      fxObservedAt: row.fx_observed_at ? String(row.fx_observed_at) : null,
      priceSnapshotId: row.price_snapshot_id ? String(row.price_snapshot_id) : null,
      occurredAt: String(row.occurred_at),
      metadata: (row.metadata as Record<string, unknown>) ?? {},
      createdAt: String(row.created_at),
    };
  }
}
