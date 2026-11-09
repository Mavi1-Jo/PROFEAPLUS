/**
 * PROFE A+ — AI ORCHESTRATOR ECONOMICS (AIORCH-ECO)
 * MP03: Server-Authoritative Portfolio & Emergency Overrides Repository
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { createServiceClient } from "@/lib/supabase/service";
import {
  AiModelPortfolio,
  AiPortfolioRuntimeState,
  AiPortfolioTransition,
  AiRoutingEmergencyOverride,
  PortfolioEnvironment,
  PortfolioStatus,
  PermanentPortfolioTransitionReason,
  OperationalRoutingEventReason,
  PortfolioTransitionSource,
  EmergencyOverrideScopeType,
  EmergencyOverrideAction,
  EmergencyOverrideStatus,
  ConfiguredRoutingState,
  EffectiveRoutingControlState,
  isPermanentPortfolioTransitionReason,
} from "./types";
import { AiTransportId } from "@/lib/ai-orchestration/types";

export class PortfolioRepository {
  private readonly client: SupabaseClient;

  constructor(client?: SupabaseClient) {
    this.client = client ?? createServiceClient();
  }

  /**
   * Creates a new versioned portfolio manifest in DRAFT status.
   * Enforces monotonic portfolio_version sequence.
   */
  async createPortfolio(input: {
    readonly environment: PortfolioEnvironment;
    readonly manifestHash: string;
    readonly createdBy: string;
    readonly sourceEvaluationGroupId?: string | null;
    readonly sourceRecommendationId?: string | null;
    readonly manifestSnapshot?: Record<string, unknown> | null;
  }): Promise<AiModelPortfolio> {
    if (!input.manifestHash || input.manifestHash.trim() === "") {
      throw new Error("Portfolio requires a non-empty manifestHash.");
    }

    // Determine next monotonic portfolio version with retry on concurrent race
    let attempts = 0;
    while (attempts < 5) {
      attempts++;
      const { data: latestVersionData } = await this.client
        .from("ai_model_portfolios")
        .select("portfolio_version")
        .order("portfolio_version", { ascending: false })
        .limit(1)
        .maybeSingle();

      const nextVersion = (latestVersionData?.portfolio_version ?? 0) + 1;

      const { data, error } = await this.client
        .from("ai_model_portfolios")
        .insert({
          portfolio_version: nextVersion,
          manifest_hash: input.manifestHash,
          status: "DRAFT",
          environment: input.environment,
          source_evaluation_group_id: input.sourceEvaluationGroupId ?? null,
          source_recommendation_id: input.sourceRecommendationId ?? null,
          created_by: input.createdBy,
          manifest_snapshot: input.manifestSnapshot ?? null,
        })
        .select()
        .single();

      if (!error && data) {
        return this.mapPortfolioRow(data);
      }

      if (error && error.code === "23505" && error.message.includes("ai_model_portfolios_portfolio_version_key")) {
        // Concurrent test race condition: retry with fresh max version
        continue;
      }

      throw new Error(`Failed to create portfolio: ${error?.message}`);
    }

    throw new Error("Failed to create portfolio after 5 concurrency retries.");
  }

  /**
   * Seals a draft portfolio so its manifest cannot be altered.
   */
  async sealPortfolio(portfolioId: string): Promise<AiModelPortfolio> {
    const { data, error } = await this.client
      .from("ai_model_portfolios")
      .update({ status: "SEALED" })
      .eq("portfolio_id", portfolioId)
      .eq("status", "DRAFT")
      .select()
      .single();

    if (error || !data) {
      throw new Error(`Failed to seal portfolio ${portfolioId}: ${error?.message}`);
    }

    return this.mapPortfolioRow(data);
  }

  /**
   * Approves a sealed or draft portfolio, recording approved_at and approved_by.
   */
  async approvePortfolio(
    portfolioId: string,
    approvedBy: string
  ): Promise<AiModelPortfolio> {
    const now = new Date().toISOString();
    const { data, error } = await this.client
      .from("ai_model_portfolios")
      .update({
        status: "APPROVED",
        approved_at: now,
        approved_by: approvedBy,
      })
      .eq("portfolio_id", portfolioId)
      .select()
      .single();

    if (error || !data) {
      throw new Error(`Failed to approve portfolio ${portfolioId}: ${error?.message}`);
    }

    return this.mapPortfolioRow(data);
  }

  /**
   * Atomically activates a portfolio for an environment via database RPC.
   * Updates configured ACTIVE to new portfolio, sets LKG to previous ACTIVE,
   * and records append-only transition history.
   *
   * Rejects temporary operational event reasons fail-closed.
   */
  async activatePortfolioAtomic(input: {
    readonly environment: PortfolioEnvironment;
    readonly portfolioId: string;
    readonly actorId: string;
    readonly reasonCode: PermanentPortfolioTransitionReason;
    readonly reasonDetail?: string | null;
    readonly transitionSource: PortfolioTransitionSource;
    readonly incidentId?: string | null;
  }): Promise<string> {
    if (!isPermanentPortfolioTransitionReason(input.reasonCode)) {
      throw new Error(
        `INVALID_PORTFOLIO_TRANSITION_REASON: Reason '${input.reasonCode}' is not a valid permanent portfolio transition reason. Temporary operational events (failover, recovery, override, safe mode) must not mutate configured portfolio authority.`
      );
    }

    const { data: transitionId, error } = await this.client.rpc(
      "activate_portfolio_atomic_rpc",
      {
        p_environment: input.environment,
        p_new_portfolio_id: input.portfolioId,
        p_actor_id: input.actorId,
        p_reason_code: input.reasonCode,
        p_reason_detail: input.reasonDetail ?? null,
        p_transition_source: input.transitionSource,
        p_incident_id: input.incidentId ?? null,
      }
    );

    if (error || !transitionId) {
      throw new Error(`Failed to activate portfolio atomically: ${error?.message}`);
    }

    return transitionId as string;
  }

  /**
   * Retrieves configured active portfolio and runtime pointers for an environment.
   */
  async getActivePortfolio(
    environment: PortfolioEnvironment = "local"
  ): Promise<{
    readonly portfolio: AiModelPortfolio;
    readonly runtimeState: AiPortfolioRuntimeState;
  } | null> {
    const { data: stateData, error: stateError } = await this.client
      .from("ai_portfolio_runtime_state")
      .select()
      .eq("environment", environment)
      .maybeSingle();

    if (stateError || !stateData) return null;

    const portfolio = await this.getPortfolioById(stateData.active_portfolio_id);
    if (!portfolio) return null;

    const runtimeState: AiPortfolioRuntimeState = Object.freeze({
      environment: stateData.environment as PortfolioEnvironment,
      activePortfolioId: stateData.active_portfolio_id,
      lastKnownGoodPortfolioId: stateData.last_known_good_portfolio_id ?? null,
      emergencyPortfolioId: stateData.emergency_portfolio_id ?? null,
      safeModeEnabled: stateData.safe_mode_enabled ?? false,
      optimizerFrozen: stateData.optimizer_frozen ?? false,
      updatedAt: stateData.updated_at,
      updatedBy: stateData.updated_by,
    });

    return Object.freeze({ portfolio, runtimeState });
  }

  /**
   * Retrieves runtime state directly for an environment.
   */
  async getRuntimeState(
    environment: PortfolioEnvironment = "local"
  ): Promise<AiPortfolioRuntimeState | null> {
    const { data: stateData, error: stateError } = await this.client
      .from("ai_portfolio_runtime_state")
      .select()
      .eq("environment", environment)
      .maybeSingle();

    if (stateError || !stateData) return null;

    return Object.freeze({
      environment: stateData.environment as PortfolioEnvironment,
      activePortfolioId: stateData.active_portfolio_id,
      lastKnownGoodPortfolioId: stateData.last_known_good_portfolio_id ?? null,
      emergencyPortfolioId: stateData.emergency_portfolio_id ?? null,
      safeModeEnabled: stateData.safe_mode_enabled ?? false,
      optimizerFrozen: stateData.optimizer_frozen ?? false,
      updatedAt: stateData.updated_at,
      updatedBy: stateData.updated_by,
    });
  }

  /**
   * Retrieves full configured routing authority for an environment.
   */
  async getConfiguredRoutingState(
    environment: PortfolioEnvironment = "local"
  ): Promise<ConfiguredRoutingState | null> {
    const { data: stateData, error: stateError } = await this.client
      .from("ai_portfolio_runtime_state")
      .select()
      .eq("environment", environment)
      .maybeSingle();

    if (stateError || !stateData) return null;

    const activePortfolio = await this.getPortfolioById(stateData.active_portfolio_id);
    if (!activePortfolio) return null;

    const lastKnownGoodPortfolio = stateData.last_known_good_portfolio_id
      ? await this.getPortfolioById(stateData.last_known_good_portfolio_id)
      : null;

    const emergencyPortfolio = stateData.emergency_portfolio_id
      ? await this.getPortfolioById(stateData.emergency_portfolio_id)
      : null;

    return Object.freeze({
      environment: stateData.environment as PortfolioEnvironment,
      activePortfolio,
      lastKnownGoodPortfolio,
      emergencyPortfolio,
      updatedAt: stateData.updated_at,
      updatedBy: stateData.updated_by,
    });
  }

  /**
   * Resolves the Effective Routing Control State, combining configured active
   * portfolio authority with active operational overlays (Safe Mode, unexpired manual overrides).
   */
  async getEffectiveRoutingControlState(
    environment: PortfolioEnvironment = "local",
    atTime?: Date
  ): Promise<EffectiveRoutingControlState | null> {
    const configuredState = await this.getConfiguredRoutingState(environment);
    if (!configuredState) return null;

    const { data: stateData } = await this.client
      .from("ai_portfolio_runtime_state")
      .select("safe_mode_enabled")
      .eq("environment", environment)
      .maybeSingle();

    const safeModeActive = stateData?.safe_mode_enabled ?? false;
    const activeOverrides = await this.getActiveEmergencyOverrides(environment, atTime);

    let effectivePortfolio = configuredState.activePortfolio;
    let effectiveControlSource: "CONFIGURED_ACTIVE" | "SAFE_MODE_EMERGENCY" | "MANUAL_OVERLAY" =
      "CONFIGURED_ACTIVE";

    // Safe Mode routes through pre-approved emergency portfolio while active
    if (safeModeActive && configuredState.emergencyPortfolio) {
      effectivePortfolio = configuredState.emergencyPortfolio;
      effectiveControlSource = "SAFE_MODE_EMERGENCY";
    } else if (activeOverrides.length > 0) {
      effectiveControlSource = "MANUAL_OVERLAY";
    }

    return Object.freeze({
      environment,
      configuredActivePortfolio: configuredState.activePortfolio,
      effectivePortfolio,
      safeModeActive,
      activeEmergencyOverrides: activeOverrides,
      effectiveControlSource,
      evaluatedAt: atTime ? atTime.toISOString() : new Date().toISOString(),
    });
  }

  /**
   * Sets the Emergency Portfolio pointer without mutating configured Active.
   */
  async setEmergencyPortfolio(input: {
    readonly environment: PortfolioEnvironment;
    readonly emergencyPortfolioId: string;
    readonly actorId: string;
  }): Promise<void> {
    const portfolio = await this.getPortfolioById(input.emergencyPortfolioId);
    if (!portfolio || portfolio.status !== "APPROVED") {
      throw new Error("Emergency portfolio must exist and have APPROVED status.");
    }

    const { error } = await this.client
      .from("ai_portfolio_runtime_state")
      .update({
        emergency_portfolio_id: input.emergencyPortfolioId,
        updated_at: new Date().toISOString(),
        updated_by: input.actorId,
      })
      .eq("environment", input.environment);

    if (error) {
      throw new Error(`Failed to set emergency portfolio: ${error.message}`);
    }
  }

  /**
   * Atomically toggles Safe Mode without altering configured Active authority.
   * Records audit event in ai_routing_audit_events.
   */
  async setSafeModeAtomic(input: {
    readonly environment: PortfolioEnvironment;
    readonly enabled: boolean;
    readonly actorId: string;
    readonly reason: string;
  }): Promise<boolean> {
    const auditEventHash = `safe_mode_${input.environment}_${input.enabled}_${Date.now()}`;
    const { data, error } = await this.client.rpc("set_safe_mode_atomic_rpc", {
      p_environment: input.environment,
      p_enabled: input.enabled,
      p_actor_id: input.actorId,
      p_reason: input.reason,
      p_audit_event_hash: auditEventHash,
    });

    if (error) {
      throw new Error(`Failed to set Safe Mode atomically: ${error.message}`);
    }

    return data as boolean;
  }

  /**
   * Retrieves Safe Mode audit history from ai_routing_audit_events.
   */
  async getSafeModeHistory(
    environment: PortfolioEnvironment = "local"
  ): Promise<readonly Record<string, unknown>[]> {
    const { data, error } = await this.client
      .from("ai_routing_audit_events")
      .select()
      .eq("routing_decision_key", "GLOBAL:SAFE_MODE")
      .order("created_at", { ascending: false });

    if (error || !data) return [];
    return Object.freeze(
      data.filter((row) => (row.metadata as Record<string, unknown>)?.environment === environment)
    );
  }

  /**
   * Retrieves portfolio by ID.
   */
  async getPortfolioById(portfolioId: string): Promise<AiModelPortfolio | null> {
    const { data, error } = await this.client
      .from("ai_model_portfolios")
      .select()
      .eq("portfolio_id", portfolioId)
      .maybeSingle();

    if (error || !data) return null;
    return this.mapPortfolioRow(data);
  }

  /**
   * Reconstructs the exact configured active portfolio at timestamp T.
   */
  async reconstructActivePortfolioAtTime(
    targetTimestamp: string,
    environment: PortfolioEnvironment = "local"
  ): Promise<{
    readonly transition: AiPortfolioTransition;
    readonly portfolio: AiModelPortfolio;
    readonly assignments: readonly Record<string, unknown>[];
  } | null> {
    // 1. Query transition record active at timestamp T
    const { data: transitionData, error: transError } = await this.client
      .from("ai_portfolio_transitions")
      .select()
      .eq("environment", environment)
      .lte("activated_at", targetTimestamp)
      .or(`deactivated_at.is.null,deactivated_at.gt.${targetTimestamp}`)
      .order("activated_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (transError || !transitionData) {
      return null;
    }

    const transition: AiPortfolioTransition = Object.freeze({
      transitionId: transitionData.transition_id,
      environment: transitionData.environment as PortfolioEnvironment,
      previousActivePortfolioId: transitionData.previous_active_portfolio_id,
      newActivePortfolioId: transitionData.new_active_portfolio_id,
      previousLkgPortfolioId: transitionData.previous_lkg_portfolio_id,
      newLkgPortfolioId: transitionData.new_lkg_portfolio_id,
      reasonCode: transitionData.reason_code as PermanentPortfolioTransitionReason,
      reasonDetail: transitionData.reason_detail,
      transitionSource: transitionData.transition_source as PortfolioTransitionSource,
      actorId: transitionData.actor_id,
      incidentId: transitionData.incident_id,
      activatedAt: transitionData.activated_at,
      deactivatedAt: transitionData.deactivated_at,
      createdAt: transitionData.created_at,
    });

    // 2. Fetch portfolio header
    const portfolio = await this.getPortfolioById(transition.newActivePortfolioId);
    if (!portfolio) return null;

    // 3. Fetch member routing assignments for portfolio
    const { data: assignmentsData } = await this.client
      .from("ai_model_routing_assignments")
      .select(`
        *,
        fallbacks:ai_model_routing_fallbacks(*)
      `)
      .eq("portfolio_id", portfolio.portfolioId);

    return Object.freeze({
      transition,
      portfolio,
      assignments: Object.freeze((assignmentsData as Record<string, unknown>[]) ?? []),
    });
  }

  /**
   * Retrieves all currently active and unexpired emergency overrides for an environment.
   */
  async getActiveEmergencyOverrides(
    environment: PortfolioEnvironment = "local",
    atTime?: Date
  ): Promise<readonly AiRoutingEmergencyOverride[]> {
    const { data, error } = await this.client
      .from("ai_routing_emergency_overrides")
      .select()
      .eq("environment", environment)
      .eq("status", "ACTIVE")
      .is("released_at", null);

    if (error || !data) return [];

    const validOverrides = data
      .map((row) => this.mapOverrideRow(row))
      .filter((ov) => this.evaluateOverrideValidity(ov, atTime));

    return Object.freeze(validOverrides);
  }

  /**
   * Creates an expiring manual emergency override (operational overlay).
   */
  async createEmergencyOverride(input: {
    readonly environment: PortfolioEnvironment;
    readonly scopeType: EmergencyOverrideScopeType;
    readonly scopeKey: string;
    readonly action: EmergencyOverrideAction;
    readonly reasonCode: OperationalRoutingEventReason | PermanentPortfolioTransitionReason;
    readonly reasonDetail?: string | null;
    readonly activatedBy: string;
    readonly durationMinutes: number;
    readonly forcedProviderId?: string | null;
    readonly forcedModelId?: string | null;
    readonly forcedModelVersion?: string | null;
    readonly forcedTransportId?: AiTransportId | null;
    readonly forcedInferenceProvider?: string | null;
    readonly incidentId?: string | null;
  }): Promise<AiRoutingEmergencyOverride> {
    const now = new Date();
    const expiresAt = new Date(now.getTime() + input.durationMinutes * 60 * 1000).toISOString();

    const { data, error } = await this.client
      .from("ai_routing_emergency_overrides")
      .insert({
        environment: input.environment,
        scope_type: input.scopeType,
        scope_key: input.scopeKey,
        action: input.action,
        forced_provider_id: input.forcedProviderId ?? null,
        forced_model_id: input.forcedModelId ?? null,
        forced_model_version: input.forcedModelVersion ?? null,
        forced_transport_id: input.forcedTransportId ?? null,
        forced_inference_provider: input.forcedInferenceProvider ?? null,
        reason_code: input.reasonCode,
        reason_detail: input.reasonDetail ?? null,
        activated_at: now.toISOString(),
        activated_by: input.activatedBy,
        expires_at: expiresAt,
        status: "ACTIVE",
        incident_id: input.incidentId ?? null,
      })
      .select()
      .single();

    if (error || !data) {
      throw new Error(`Failed to create emergency override: ${error?.message}`);
    }

    return this.mapOverrideRow(data);
  }

  /**
   * Releases an active manual override explicitly.
   */
  async releaseEmergencyOverride(
    overrideId: string,
    releasedBy: string
  ): Promise<AiRoutingEmergencyOverride> {
    const now = new Date().toISOString();
    const { data, error } = await this.client
      .from("ai_routing_emergency_overrides")
      .update({
        status: "RELEASED",
        released_at: now,
        released_by: releasedBy,
      })
      .eq("override_id", overrideId)
      .eq("status", "ACTIVE")
      .select()
      .single();

    if (error || !data) {
      throw new Error(`Failed to release emergency override ${overrideId}: ${error?.message}`);
    }

    return this.mapOverrideRow(data);
  }

  /**
   * Checks runtime validity of an override.
   * Automatically invalidates expired overrides even if background cron has not run.
   */
  evaluateOverrideValidity(
    override: AiRoutingEmergencyOverride,
    atTime?: Date
  ): boolean {
    if (override.status !== "ACTIVE") return false;
    if (override.releasedAt) return false;

    const checkTime = atTime ? atTime.getTime() : Date.now();
    const expirationTime = new Date(override.expiresAt).getTime();

    // Expired override is automatically invalid
    return expirationTime > checkTime;
  }

  /**
   * Enforces that manual emergency overrides cannot bypass privacy, safety, or capability gates.
   */
  validateOverrideHardGates(
    override: AiRoutingEmergencyOverride,
    candidateEligibility: {
      readonly passesPrivacy: boolean;
      readonly passesSafety: boolean;
      readonly passesCapability: boolean;
    }
  ): boolean {
    void override;
    return (
      candidateEligibility.passesPrivacy &&
      candidateEligibility.passesSafety &&
      candidateEligibility.passesCapability
    );
  }

  private mapPortfolioRow(data: Record<string, unknown>): AiModelPortfolio {
    return Object.freeze({
      portfolioId: data.portfolio_id as string,
      portfolioVersion: data.portfolio_version as number,
      manifestHash: data.manifest_hash as string,
      status: data.status as PortfolioStatus,
      environment: data.environment as PortfolioEnvironment,
      sourceEvaluationGroupId: (data.source_evaluation_group_id as string) ?? null,
      sourceRecommendationId: (data.source_recommendation_id as string) ?? null,
      createdAt: data.created_at as string,
      createdBy: data.created_by as string,
      approvedAt: (data.approved_at as string) ?? null,
      approvedBy: (data.approved_by as string) ?? null,
      manifestSnapshot: (data.manifest_snapshot as Record<string, unknown>) ?? null,
    });
  }

  private mapOverrideRow(data: Record<string, unknown>): AiRoutingEmergencyOverride {
    return Object.freeze({
      overrideId: data.override_id as string,
      environment: data.environment as PortfolioEnvironment,
      scopeType: data.scope_type as EmergencyOverrideScopeType,
      scopeKey: data.scope_key as string,
      action: data.action as EmergencyOverrideAction,
      forcedProviderId: (data.forced_provider_id as string) ?? null,
      forcedModelId: (data.forced_model_id as string) ?? null,
      forcedModelVersion: (data.forced_model_version as string) ?? null,
      forcedTransportId: (data.forced_transport_id as AiTransportId) ?? null,
      forcedInferenceProvider: (data.forced_inference_provider as string) ?? null,
      reasonCode: data.reason_code as OperationalRoutingEventReason | PermanentPortfolioTransitionReason,
      reasonDetail: (data.reason_detail as string) ?? null,
      activatedAt: data.activated_at as string,
      activatedBy: data.activated_by as string,
      expiresAt: data.expires_at as string,
      releasedAt: (data.released_at as string) ?? null,
      releasedBy: (data.released_by as string) ?? null,
      incidentId: (data.incident_id as string) ?? null,
      status: data.status as EmergencyOverrideStatus,
      createdAt: data.created_at as string,
    });
  }
}
