/**
 * PROFE A+ — AI ORCHESTRATOR ECONOMICS
 * MP04: Isolated Effective Route Resolver & Hot Failover Engine
 * Strictly isolated future resolver; NOT wired into live Product execution.
 */

import type {
  CandidateTargetRoute,
  EffectiveRouteAttempt,
  EffectiveRoutePlan,
  RouteResolutionInput,
  BackupDiversityStatus,
  TerminalDegradationPolicy,
  ConfigurationRecoveryInput,
  ConfigurationRecoveryResult,
} from "./types";
import { createHealthTargetKey } from "@/lib/ai-orchestration/health/types";
import type { AiRoutingEmergencyOverride } from "@/lib/ai-orchestrator-economics/portfolio/types";
import type { AiTransportId } from "@/lib/ai-orchestration/types";

export class EffectiveRouteResolver {
  /**
   * Resolves the effective routing attempt plan according to the canonical 9-step precedence.
   * LKG is NOT a default request hot backup (Section 11, 12, 14).
   * In-flight failed targets are immediately excluded from retry plans.
   */
  resolveEffectivePlan(input: RouteResolutionInput, now: Date = new Date()): EffectiveRoutePlan {
    const activeOverrides = (input.activeOverrides || []).filter((ov) =>
      this.isOverrideActive(ov, now)
    );

    const manualDisables = activeOverrides.filter((ov) => ov.action.startsWith("disable_"));
    const forceOverrides = activeOverrides.filter((ov) => ov.action === "force_approved_model");

    // 1. Gather candidate targets: Primary + Preapproved Fallbacks
    // Invariant: LKG_IS_DEFAULT_REQUEST_HOT_BACKUP = False
    const candidatesToConsider: CandidateTargetRoute[] = [];

    // Evaluate Force Override (Precedence Step 3)
    let forcedCandidate: CandidateTargetRoute | null = null;
    let manualOverrideApplied = false;

    if (forceOverrides.length > 0) {
      const forceOv = forceOverrides[0];
      const match = [input.primaryCandidate, ...input.fallbackCandidates].find(
        (c) => c.modelId === forceOv.forcedModelId || c.candidateId === forceOv.forcedModelId
      );

      // Precedence Step 1 check on forced target: Hard rules still apply!
      if (
        match &&
        match.passesPrivacy &&
        match.passesSafety &&
        match.passesCapability &&
        !match.unexecutableForProfeA &&
        !match.deterministicModelRetired
      ) {
        forcedCandidate = match;
        manualOverrideApplied = true;
      }
    }

    if (forcedCandidate) {
      candidatesToConsider.push(forcedCandidate);
    }

    // Add configured primary (Precedence Step 6)
    if (!forcedCandidate || forcedCandidate.candidateId !== input.primaryCandidate.candidateId) {
      candidatesToConsider.push(input.primaryCandidate);
    }

    // Add preapproved hot backups (Precedence Step 8)
    for (const fb of input.fallbackCandidates) {
      if (!candidatesToConsider.some((c) => c.candidateId === fb.candidateId)) {
        candidatesToConsider.push(fb);
      }
    }

    // 2. Filter through Canonical Precedence Gates
    const eligibleAttempts: EffectiveRouteAttempt[] = [];
    const seenTargetSignatures = new Set<string>();

    for (const candidate of candidatesToConsider) {
      // Gate 1: Privacy / Safety / Capability Hard Rules (Precedence Step 1)
      if (!candidate.passesPrivacy || !candidate.passesSafety || !candidate.passesCapability) {
        continue;
      }

      // Gate 1.1: Unexecutable / Retired Target Isolation (Sections 17 & 18)
      if (candidate.unexecutableForProfeA || candidate.deterministicModelRetired) {
        continue;
      }

      // Gate 2: Manual Emergency Disables (Precedence Step 2)
      // Invariant: MANUAL_DISABLE_TARGET_SELECTED = False
      if (this.isTargetDisabledByOverride(candidate, manualDisables)) {
        continue;
      }

      // Gate 3: Resolve Transport & Transport Health (Precedence Step 5)
      const resolvedTransport = this.resolveEligibleTransport(
        candidate,
        input.environment,
        input.targetHealthStates
      );
      if (!resolvedTransport) {
        // Both preferred and emergency transports are unhealthy / open circuit
        continue;
      }

      // Gate 4: Target Health / Circuit Breaker & In-Flight Exclusion (Precedence Step 5)
      const targetKey = createHealthTargetKey({
        environment: input.environment,
        scopeType: "MODEL",
        scopeKey: candidate.modelId,
        inferenceProvider: candidate.inferenceProvider,
        providerRegion: candidate.providerRegion,
        transport: resolvedTransport,
      });

      // Invariant: CURRENT_REQUEST_DOES_NOT_RETRY_TARGET_THAT_JUST_FAILED = True
      if (input.inFlightFailedTargets?.has(targetKey)) {
        continue;
      }

      const healthState = input.targetHealthStates?.get(targetKey) ?? "HEALTHY";
      if (healthState === "CIRCUIT_OPEN") {
        // Target circuit is open; skip automatic selection
        continue;
      }

      // Deduplication Invariant: FAILOVER_PLAN_CONTAINS_DUPLICATE_TARGETS = False
      const signature = `${candidate.candidateId}::${resolvedTransport}`;
      if (seenTargetSignatures.has(signature)) {
        continue;
      }
      seenTargetSignatures.add(signature);

      // Determine priority and role
      const currentPriority = eligibleAttempts.length + 1;
      let role: EffectiveRouteAttempt["role"] = "HOT_BACKUP_2";
      if (currentPriority === 1) role = "PRIMARY";
      else if (currentPriority === 2) role = "HOT_BACKUP_1";

      let selectionSource: EffectiveRouteAttempt["selectionSource"] = "CONFIGURED_PRIMARY";
      if (forcedCandidate && candidate.candidateId === forcedCandidate.candidateId) {
        selectionSource = "MANUAL_FORCE_OVERRIDE";
      } else if (input.safeModeEnabled) {
        selectionSource = "SAFE_MODE_EMERGENCY";
      } else if (currentPriority > 1) {
        selectionSource = "HOT_BACKUP";
      }

      eligibleAttempts.push(
        Object.freeze({
          priority: currentPriority,
          role,
          target: candidate,
          resolvedTransport,
          targetKey,
          healthState,
          selectionSource,
        })
      );

      // Bounded retry loop: maximum 3 physical attempts (Primary, Backup1, Backup2)
      if (eligibleAttempts.length >= 3) {
        break;
      }
    }

    // 3. Compute Diversity Status
    const backupDiversityStatus = this.computeDiversityStatus(
      eligibleAttempts,
      input.fallbackCandidates
    );

    const terminalPolicy: TerminalDegradationPolicy = input.terminalPolicy || "FAIL_CLOSED";

    return Object.freeze({
      operationKey: input.operationKey,
      environment: input.environment,
      configuredActivePortfolioId: input.configuredActivePortfolio.portfolioId,
      attempts: Object.freeze(eligibleAttempts),
      selectedPrimaryAttempt: eligibleAttempts[0] || null,
      backupDiversityStatus,
      terminalPolicy,
      safeModeActive: Boolean(input.safeModeEnabled),
      manualOverrideApplied,
      generatedAt: now.toISOString(),
    });
  }

  private isOverrideActive(override: AiRoutingEmergencyOverride, now: Date): boolean {
    if (override.status !== "ACTIVE" || override.releasedAt) return false;
    return new Date(override.expiresAt).getTime() > now.getTime();
  }

  private isTargetDisabledByOverride(
    candidate: CandidateTargetRoute,
    disables: readonly AiRoutingEmergencyOverride[]
  ): boolean {
    for (const ov of disables) {
      if (ov.action === "disable_model" && ov.scopeKey === candidate.modelId) return true;
      if (ov.action === "disable_provider" && ov.scopeKey === candidate.providerId) return true;
      if (
        ov.action === "disable_inference_provider" &&
        candidate.inferenceProvider &&
        ov.scopeKey === candidate.inferenceProvider
      )
        return true;
      if (
        ov.action === "disable_region" &&
        candidate.providerRegion &&
        ov.scopeKey === candidate.providerRegion
      )
        return true;
      if (
        ov.action === "disable_transport" &&
        (ov.scopeKey === candidate.preferredTransport || ov.scopeKey === candidate.emergencyTransport)
      )
        return true;
    }
    return false;
  }

  private resolveEligibleTransport(
    candidate: CandidateTargetRoute,
    environment: "local" | "staging" | "production",
    healthStates?: ReadonlyMap<string, string>
  ): AiTransportId | null {
    // Check preferred transport health
    const prefTransportKey = createHealthTargetKey({
      environment,
      scopeType: "TRANSPORT",
      scopeKey: candidate.preferredTransport,
    });

    const prefState = healthStates?.get(prefTransportKey);
    if (prefState !== "CIRCUIT_OPEN") {
      return candidate.preferredTransport;
    }

    // Preferred transport is CIRCUIT_OPEN -> check emergency transport
    if (candidate.emergencyTransport) {
      const emgTransportKey = createHealthTargetKey({
        environment,
        scopeType: "TRANSPORT",
        scopeKey: candidate.emergencyTransport,
      });

      const emgState = healthStates?.get(emgTransportKey);
      if (emgState !== "CIRCUIT_OPEN") {
        return candidate.emergencyTransport;
      }
    }

    return null;
  }

  private computeDiversityStatus(
    eligibleAttempts: readonly EffectiveRouteAttempt[],
    availableFallbacks: readonly CandidateTargetRoute[]
  ): BackupDiversityStatus {
    if (eligibleAttempts.length === 0) {
      return "NO_ELIGIBLE_BACKUP";
    }

    const primaryProvider = eligibleAttempts[0].target.providerId;
    const backups = eligibleAttempts.slice(1);

    if (backups.length === 0) {
      return availableFallbacks.length > 0 ? "SAME_PROVIDER_ONLY_AVAILABLE" : "NO_ELIGIBLE_BACKUP";
    }

    const hasDiverseBackup = backups.some((b) => b.target.providerId !== primaryProvider);
    return hasDiverseBackup ? "DIVERSE" : "SAME_PROVIDER_ONLY_AVAILABLE";
  }

  /**
   * Resolves a configuration recovery route using the approved Last-Known-Good portfolio
   * when active control-plane state is unavailable or corrupted (Section 11, 12, 15).
   * Strictly subjects all LKG candidates to current hard eligibility and health gates.
   * Invariants:
   * LKG_BYPASSES_CURRENT_PRIVACY = False
   * LKG_BYPASSES_CURRENT_SAFETY = False
   * LKG_BYPASSES_CURRENT_CAPABILITY = False
   * LKG_BYPASSES_CURRENT_HEALTH = False
   * LKG_BYPASSES_MANUAL_DISABLES = False
   * LKG_IS_CONFIGURATION_RECOVERY_AUTHORITY = True
   * CONTROL_PLANE_OUTAGE_DOES_NOT_TURN_LKG_INTO_UNVALIDATED_TARGET = True
   */
  resolveConfigurationRecoveryRoute(
    input: ConfigurationRecoveryInput,
    now: Date = new Date()
  ): ConfigurationRecoveryResult {
    const activeOverrides = (input.activeOverrides || []).filter((ov) =>
      this.isOverrideActive(ov, now)
    );
    const manualDisables = activeOverrides.filter((ov) => ov.action.startsWith("disable_"));

    const rejectedCandidates: {
      readonly candidateId: string;
      readonly rejectionReason: "PRIVACY_VIOLATION" | "SAFETY_VIOLATION" | "CAPABILITY_INCOMPATIBLE" | "MANUAL_DISABLED" | "CIRCUIT_OPEN" | "UNEXECUTABLE";
    }[] = [];

    for (const candidate of input.lkgCandidates) {
      // Invariant: LKG_BYPASSES_CURRENT_PRIVACY = False
      if (!candidate.passesPrivacy) {
        rejectedCandidates.push({ candidateId: candidate.candidateId, rejectionReason: "PRIVACY_VIOLATION" });
        continue;
      }

      // Invariant: LKG_BYPASSES_CURRENT_SAFETY = False
      if (!candidate.passesSafety) {
        rejectedCandidates.push({ candidateId: candidate.candidateId, rejectionReason: "SAFETY_VIOLATION" });
        continue;
      }

      // Invariant: LKG_BYPASSES_CURRENT_CAPABILITY = False
      if (!candidate.passesCapability) {
        rejectedCandidates.push({ candidateId: candidate.candidateId, rejectionReason: "CAPABILITY_INCOMPATIBLE" });
        continue;
      }

      // Invariant: LKG_BYPASSES_MANUAL_DISABLES = False
      if (this.isTargetDisabledByOverride(candidate, manualDisables)) {
        rejectedCandidates.push({ candidateId: candidate.candidateId, rejectionReason: "MANUAL_DISABLED" });
        continue;
      }

      if (candidate.unexecutableForProfeA || candidate.deterministicModelRetired) {
        rejectedCandidates.push({ candidateId: candidate.candidateId, rejectionReason: "UNEXECUTABLE" });
        continue;
      }

      // Check transport health
      const resolvedTransport = this.resolveEligibleTransport(
        candidate,
        input.environment,
        input.targetHealthStates
      );
      if (!resolvedTransport) {
        rejectedCandidates.push({ candidateId: candidate.candidateId, rejectionReason: "CIRCUIT_OPEN" });
        continue;
      }

      // Invariant: LKG_BYPASSES_CURRENT_HEALTH = False
      const targetKey = createHealthTargetKey({
        environment: input.environment,
        scopeType: "MODEL",
        scopeKey: candidate.modelId,
        inferenceProvider: candidate.inferenceProvider,
        providerRegion: candidate.providerRegion,
        transport: resolvedTransport,
      });

      const healthState = input.targetHealthStates?.get(targetKey) ?? "HEALTHY";
      if (healthState === "CIRCUIT_OPEN") {
        rejectedCandidates.push({ candidateId: candidate.candidateId, rejectionReason: "CIRCUIT_OPEN" });
        continue;
      }

      // Candidate is valid for configuration recovery
      const recoveredAttempt: EffectiveRouteAttempt = Object.freeze({
        priority: 1,
        role: "PRIMARY",
        target: candidate,
        resolvedTransport,
        targetKey,
        healthState,
        selectionSource: "CONFIGURATION_RECOVERY_LKG",
      });

      return Object.freeze({
        recoverySuccessful: true,
        recoveredAttempt,
        rejectedCandidates: Object.freeze(rejectedCandidates),
        lkgPortfolioId: input.lkgPortfolio.portfolioId,
        evaluatedAt: now.toISOString(),
      });
    }

    return Object.freeze({
      recoverySuccessful: false,
      recoveredAttempt: null,
      rejectedCandidates: Object.freeze(rejectedCandidates),
      lkgPortfolioId: input.lkgPortfolio.portfolioId,
      evaluatedAt: now.toISOString(),
    });
  }
}
