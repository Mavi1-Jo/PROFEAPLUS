/**
 * PROFE A+ — AI ORCHESTRATOR ECONOMICS
 * MP04: Health State Machine with Hysteresis & Multi-Scope Parent Protection
 */

import {
  type HealthState,
  type HealthObservation,
  type AiModelHealthStateRecord,
  type HealthPolicyConfig,
  type ParentScopeAggregationPolicy,
  DEFAULT_HEALTH_POLICY,
  DEFAULT_PARENT_AGGREGATION_POLICY,
  FAILURE_SEMANTICS_REGISTRY,
  createHealthTargetKey,
} from "./types";

export class HealthStateMachine {
  private readonly config: HealthPolicyConfig;

  constructor(config: Partial<HealthPolicyConfig> = {}) {
    this.config = Object.freeze({
      ...DEFAULT_HEALTH_POLICY,
      ...config,
    });
  }

  /**
   * Applies an incoming observation to the current state record and computes the next state.
   */
  transition(
    currentState: AiModelHealthStateRecord | null,
    observation: HealthObservation,
    now: Date = new Date()
  ): AiModelHealthStateRecord {
    const targetKey = createHealthTargetKey(observation.target);
    const prev = currentState ?? this.createInitialRecord(observation, targetKey, now);

    // 1. If observation is a failure, check if failure category impacts health
    if (!observation.success && observation.failureCategory) {
      // Special case: AUTH_CONFIGURATION marks target unexecutable for Profe A+, not provider outage
      if (observation.failureCategory === "AUTH_CONFIGURATION") {
        return Object.freeze({
          ...prev,
          metadata: {
            ...prev.metadata,
            unexecutableForProfeA: true,
            authConfigurationError: true,
          },
          lastFailureCategory: "AUTH_CONFIGURATION",
          lastFailureAt: now.toISOString(),
          updatedAt: now.toISOString(),
        });
      }

      // Special case: MODEL_NOT_FOUND_OR_RETIRED immediately isolates exact target
      if (observation.failureCategory === "MODEL_NOT_FOUND_OR_RETIRED") {
        return Object.freeze({
          ...prev,
          healthState: "CIRCUIT_OPEN",
          consecutiveFailures: Math.max(prev.consecutiveFailures + 1, this.config.circuitOpenFailureThreshold),
          circuitOpenedAt: now.toISOString(),
          cooldownUntil: new Date(now.getTime() + 86400000).toISOString(), // 24h isolation
          metadata: {
            ...prev.metadata,
            deterministicModelRetired: true,
          },
          lastFailureCategory: "MODEL_NOT_FOUND_OR_RETIRED",
          lastFailureAt: now.toISOString(),
          updatedAt: now.toISOString(),
        });
      }

      const semantics = FAILURE_SEMANTICS_REGISTRY[observation.failureCategory];
      // Non-contributing categories (e.g. INVALID_REQUEST, CONTENT_OR_SAFETY_BLOCK)
      // do NOT trip the infrastructure health state machine!
      if (!semantics || !semantics.contributesToHealth) {
        return Object.freeze({
          ...prev,
          updatedAt: now.toISOString(),
        });
      }
    }

    // 2. Process Success Observation
    if (observation.success) {
      return this.processSuccess(prev, now);
    }

    // 3. Process Qualifying Failure Observation
    return this.processFailure(prev, observation, now);
  }

  private processSuccess(
    prev: AiModelHealthStateRecord,
    now: Date
  ): AiModelHealthStateRecord {
    const consecutiveSuccesses = prev.consecutiveSuccesses + 1;
    let nextState: HealthState = prev.healthState;
    let recoveryConfirmations = prev.recoveryConfirmations;
    let circuitOpenedAt = prev.circuitOpenedAt;
    let cooldownUntil = prev.cooldownUntil;

    switch (prev.healthState) {
      case "CIRCUIT_OPEN": {
        // Can only begin recovery if cooldown expired
        const cooldownPassed = !prev.cooldownUntil || new Date(prev.cooldownUntil).getTime() <= now.getTime();
        if (cooldownPassed) {
          nextState = "RECOVERING";
          recoveryConfirmations = 1;
        }
        break;
      }

      case "RECOVERING": {
        recoveryConfirmations += 1;
        // Invariant: FIRST_RECOVERY_SUCCESS_RESTORES_FULL_HEALTH = False
        // Requires required number of recovery confirmations
        if (recoveryConfirmations >= this.config.recoveryConfirmationsRequired) {
          nextState = "HEALTHY";
          recoveryConfirmations = 0;
          circuitOpenedAt = null;
          cooldownUntil = null;
        }
        break;
      }

      case "DEGRADED":
      case "SUSPECT": {
        // Gradual recovery from degraded/suspect
        if (consecutiveSuccesses >= this.config.recoveryConfirmationsRequired) {
          nextState = "HEALTHY";
        }
        break;
      }

      case "HEALTHY":
      default:
        nextState = "HEALTHY";
        break;
    }

    return Object.freeze({
      ...prev,
      healthState: nextState,
      consecutiveFailures: 0,
      consecutiveSuccesses,
      recoveryConfirmations,
      circuitOpenedAt,
      cooldownUntil,
      lastSuccessAt: now.toISOString(),
      updatedAt: now.toISOString(),
    });
  }

  private processFailure(
    prev: AiModelHealthStateRecord,
    observation: HealthObservation,
    now: Date
  ): AiModelHealthStateRecord {
    const consecutiveFailures = prev.consecutiveFailures + 1;
    const failureCountWindow = Math.min(prev.failureCountWindow + 1, this.config.rollingWindowSize);
    const totalRequestsWindow = Math.min(prev.totalRequestsWindow + 1, this.config.rollingWindowSize);

    let nextState: HealthState = prev.healthState;
    let circuitOpenedAt = prev.circuitOpenedAt;
    let cooldownUntil = prev.cooldownUntil;
    let recoveryConfirmations = prev.recoveryConfirmations;

    switch (prev.healthState) {
      case "HEALTHY": {
        // Invariant: SINGLE_FAILURE_PERMANENTLY_OPENS_CIRCUIT = False
        // Single failure at most moves to SUSPECT if threshold met
        if (consecutiveFailures >= this.config.circuitOpenFailureThreshold) {
          nextState = "CIRCUIT_OPEN";
          circuitOpenedAt = now.toISOString();
          cooldownUntil = new Date(now.getTime() + this.config.circuitCooldownMs).toISOString();
        } else if (consecutiveFailures >= this.config.degradedFailureThreshold) {
          nextState = "DEGRADED";
        } else if (consecutiveFailures >= this.config.suspectFailureThreshold) {
          nextState = "SUSPECT";
        }
        break;
      }

      case "SUSPECT": {
        if (consecutiveFailures >= this.config.circuitOpenFailureThreshold) {
          nextState = "CIRCUIT_OPEN";
          circuitOpenedAt = now.toISOString();
          cooldownUntil = new Date(now.getTime() + this.config.circuitCooldownMs).toISOString();
        } else if (consecutiveFailures >= this.config.degradedFailureThreshold) {
          nextState = "DEGRADED";
        }
        break;
      }

      case "DEGRADED": {
        if (consecutiveFailures >= this.config.circuitOpenFailureThreshold) {
          nextState = "CIRCUIT_OPEN";
          circuitOpenedAt = now.toISOString();
          cooldownUntil = new Date(now.getTime() + this.config.circuitCooldownMs).toISOString();
        }
        break;
      }

      case "RECOVERING": {
        // Failure during recovery trips circuit open again immediately with new cooldown
        nextState = "CIRCUIT_OPEN";
        circuitOpenedAt = now.toISOString();
        cooldownUntil = new Date(now.getTime() + this.config.circuitCooldownMs).toISOString();
        recoveryConfirmations = 0;
        break;
      }

      case "CIRCUIT_OPEN": {
        // Extend cooldown on repeated failures while already open
        circuitOpenedAt = prev.circuitOpenedAt || now.toISOString();
        cooldownUntil = new Date(now.getTime() + this.config.circuitCooldownMs).toISOString();
        recoveryConfirmations = 0;
        break;
      }
    }

    return Object.freeze({
      ...prev,
      healthState: nextState,
      consecutiveFailures,
      consecutiveSuccesses: 0,
      failureCountWindow,
      totalRequestsWindow,
      lastFailureCategory: observation.failureCategory ?? prev.lastFailureCategory,
      lastFailureAt: now.toISOString(),
      circuitOpenedAt,
      cooldownUntil,
      recoveryConfirmations,
      updatedAt: now.toISOString(),
    });
  }

  /**
   * Evaluates parent scope health based on child target states and centralized aggregation policy.
   * Enforces: SINGLE_CHILD_FAILURE_OPENS_PARENT_BREAKER = False
   * Enforces: PARENT_BREAKER_REQUIRES_INDEPENDENT_CHILD_EVIDENCE = True
   */
  evaluateParentScopeHealth(
    childRecords: readonly AiModelHealthStateRecord[],
    policy: ParentScopeAggregationPolicy = DEFAULT_PARENT_AGGREGATION_POLICY
  ): HealthState {
    if (childRecords.length === 0) return "HEALTHY";

    // Filter qualifying children that failed due to qualifying infrastructure outage categories
    const qualifyingOpenChildren = childRecords.filter((r) => {
      if (r.healthState !== "CIRCUIT_OPEN") return false;
      if (!r.lastFailureCategory) return true;
      return policy.qualifyingCategories.includes(r.lastFailureCategory);
    });

    const qualifyingDegradedChildren = childRecords.filter((r) => {
      if (r.healthState !== "DEGRADED") return false;
      if (!r.lastFailureCategory) return true;
      return policy.qualifyingCategories.includes(r.lastFailureCategory);
    });

    // Enforce: Single child failure NEVER opens parent breaker
    if (qualifyingOpenChildren.length < policy.minIndependentChildren) {
      if (qualifyingOpenChildren.length === 1 || qualifyingDegradedChildren.length > 0) {
        return "SUSPECT";
      }
      return "HEALTHY";
    }

    // Multiple independent qualifying children are open (>= minIndependentChildren)
    const totalObservations = qualifyingOpenChildren.reduce(
      (sum, r) => sum + r.consecutiveFailures,
      0
    );

    if (totalObservations >= policy.minObservations) {
      return "CIRCUIT_OPEN";
    }

    return "DEGRADED";
  }

  private createInitialRecord(
    observation: HealthObservation,
    targetKey: string,
    now: Date
  ): AiModelHealthStateRecord {
    return Object.freeze({
      targetKey,
      environment: observation.target.environment,
      scopeType: observation.target.scopeType,
      scopeKey: observation.target.scopeKey,
      modelOwner: observation.target.modelOwner ?? null,
      canonicalModel: observation.target.canonicalModel ?? null,
      exactModelVersion: observation.target.exactModelVersion ?? null,
      inferenceProvider: observation.target.inferenceProvider ?? null,
      providerRegion: observation.target.providerRegion ?? null,
      transport: observation.target.transport ?? null,
      endpointScope: observation.target.endpointScope ?? null,
      healthState: "HEALTHY",
      consecutiveFailures: 0,
      consecutiveSuccesses: 0,
      failureCountWindow: 0,
      totalRequestsWindow: 0,
      lastFailureCategory: null,
      lastFailureAt: null,
      lastSuccessAt: null,
      circuitOpenedAt: null,
      cooldownUntil: null,
      recoveryConfirmations: 0,
      metadata: {},
      updatedAt: now.toISOString(),
    });
  }
}
