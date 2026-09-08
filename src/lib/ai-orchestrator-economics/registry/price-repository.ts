/**
 * PROFE A+ — AI ORCHESTRATOR ECONOMICS (AIORCH-ECO-P1)
 * Server-Authoritative Price Snapshot Repository
 *
 * Append-only data access for multi-dimensional AI model pricing snapshots.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { createServiceClient } from "@/lib/supabase/service";
import type { AiModelPriceSnapshot, CreatePriceSnapshotInput } from "./types";

export class PriceRepository {
  private readonly client: SupabaseClient;

  constructor(client?: SupabaseClient) {
    this.client = client ?? createServiceClient();
  }

  /**
   * Appends an immutable price snapshot for a candidate/registry version.
   */
  async createPriceSnapshot(
    input: CreatePriceSnapshotInput
  ): Promise<AiModelPriceSnapshot> {
    if (!input.costBasisId || !input.costBasisId.trim()) {
      throw new Error("Price snapshot costBasisId must be non-empty.");
    }
    if (!input.costBasisSource || !input.costBasisSource.trim()) {
      throw new Error("Price snapshot costBasisSource must be non-empty.");
    }

    const { data, error } = await this.client
      .from("ai_model_price_snapshots")
      .insert({
        candidate_id: input.candidateId,
        registry_version_id: input.registryVersionId,
        input_cost_per_1m_usd: input.inputCostPer1mUsd ?? null,
        cached_input_cost_per_1m_usd: input.cachedInputCostPer1mUsd ?? null,
        output_cost_per_1m_usd: input.outputCostPer1mUsd ?? null,
        reasoning_cost_per_1m_usd: input.reasoningCostPer1mUsd ?? null,
        provider_meter_rates_json: input.providerMeterRatesJson ?? {},
        cost_basis_id: input.costBasisId.trim(),
        cost_basis_source: input.costBasisSource.trim(),
        cost_basis_version: input.costBasisVersion.trim(),
        effective_from: input.effectiveFrom ?? new Date().toISOString(),
        effective_until: input.effectiveUntil ?? null,
      })
      .select()
      .single();

    if (error || !data) {
      throw new Error(`Failed to create price snapshot: ${error?.message}`);
    }

    return Object.freeze({
      priceSnapshotId: data.price_snapshot_id,
      candidateId: data.candidate_id,
      registryVersionId: data.registry_version_id,
      inputCostPer1mUsd: data.input_cost_per_1m_usd !== null ? Number(data.input_cost_per_1m_usd) : null,
      cachedInputCostPer1mUsd: data.cached_input_cost_per_1m_usd !== null ? Number(data.cached_input_cost_per_1m_usd) : null,
      outputCostPer1mUsd: data.output_cost_per_1m_usd !== null ? Number(data.output_cost_per_1m_usd) : null,
      reasoningCostPer1mUsd: data.reasoning_cost_per_1m_usd !== null ? Number(data.reasoning_cost_per_1m_usd) : null,
      providerMeterRatesJson: Object.freeze(data.provider_meter_rates_json ?? {}),
      costBasisId: data.cost_basis_id,
      costBasisSource: data.cost_basis_source,
      costBasisVersion: data.cost_basis_version,
      effectiveFrom: data.effective_from,
      effectiveUntil: data.effective_until,
      createdAt: data.created_at,
    });
  }

  /**
   * Retrieves a price snapshot by ID.
   */
  async getPriceSnapshotById(
    priceSnapshotId: string
  ): Promise<AiModelPriceSnapshot | null> {
    const { data, error } = await this.client
      .from("ai_model_price_snapshots")
      .select()
      .eq("price_snapshot_id", priceSnapshotId)
      .maybeSingle();

    if (error || !data) return null;

    return Object.freeze({
      priceSnapshotId: data.price_snapshot_id,
      candidateId: data.candidate_id,
      registryVersionId: data.registry_version_id,
      inputCostPer1mUsd: data.input_cost_per_1m_usd !== null ? Number(data.input_cost_per_1m_usd) : null,
      cachedInputCostPer1mUsd: data.cached_input_cost_per_1m_usd !== null ? Number(data.cached_input_cost_per_1m_usd) : null,
      outputCostPer1mUsd: data.output_cost_per_1m_usd !== null ? Number(data.output_cost_per_1m_usd) : null,
      reasoningCostPer1mUsd: data.reasoning_cost_per_1m_usd !== null ? Number(data.reasoning_cost_per_1m_usd) : null,
      providerMeterRatesJson: Object.freeze(data.provider_meter_rates_json ?? {}),
      costBasisId: data.cost_basis_id,
      costBasisSource: data.cost_basis_source,
      costBasisVersion: data.cost_basis_version,
      effectiveFrom: data.effective_from,
      effectiveUntil: data.effective_until,
      createdAt: data.created_at,
    });
  }

  /**
   * Resolves effective price snapshot for a candidate at a given evaluation timestamp.
   */
  async getEffectivePriceSnapshot(
    candidateId: string,
    registryVersionId: string,
    atTime?: string
  ): Promise<AiModelPriceSnapshot | null> {
    const targetTime = atTime ?? new Date().toISOString();

    const { data, error } = await this.client
      .from("ai_model_price_snapshots")
      .select()
      .eq("candidate_id", candidateId)
      .eq("registry_version_id", registryVersionId)
      .lte("effective_from", targetTime)
      .order("effective_from", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error || !data) return null;

    // Check effective_until if set
    if (data.effective_until && new Date(data.effective_until).getTime() < new Date(targetTime).getTime()) {
      return null;
    }

    return Object.freeze({
      priceSnapshotId: data.price_snapshot_id,
      candidateId: data.candidate_id,
      registryVersionId: data.registry_version_id,
      inputCostPer1mUsd: data.input_cost_per_1m_usd !== null ? Number(data.input_cost_per_1m_usd) : null,
      cachedInputCostPer1mUsd: data.cached_input_cost_per_1m_usd !== null ? Number(data.cached_input_cost_per_1m_usd) : null,
      outputCostPer1mUsd: data.output_cost_per_1m_usd !== null ? Number(data.output_cost_per_1m_usd) : null,
      reasoningCostPer1mUsd: data.reasoning_cost_per_1m_usd !== null ? Number(data.reasoning_cost_per_1m_usd) : null,
      providerMeterRatesJson: Object.freeze(data.provider_meter_rates_json ?? {}),
      costBasisId: data.cost_basis_id,
      costBasisSource: data.cost_basis_source,
      costBasisVersion: data.cost_basis_version,
      effectiveFrom: data.effective_from,
      effectiveUntil: data.effective_until,
      createdAt: data.created_at,
    });
  }
}
