/**
 * PROFE A+ — AI ORCHESTRATOR ECONOMICS
 * MP04: Effective Route Resolution Types & Canonical Contracts
 */

import type { AiRoutingEmergencyOverride, AiModelPortfolio } from "@/lib/ai-orchestrator-economics/portfolio/types";
import type { HealthState } from "@/lib/ai-orchestration/health/types";
import type { AiTransportId } from "@/lib/ai-orchestration/types";

export const CANONICAL_EFFECTIVE_ROUTING_PRECEDENCE = Object.freeze([
  "1_PRIVACY_SAFETY_CAPABILITY_HARD_RULES",
  "2_MANUAL_EMERGENCY_DISABLES",
  "3_MANUAL_SCOPED_FORCE_OVERRIDE",
  "4_SAFE_MODE_EMERGENCY_CONFIGURATION_OVERLAY",
  "5_HEALTH_CIRCUIT_BREAKERS",
  "6_CONFIGURED_ACTIVE_PORTFOLIO",
  "7_ADAPTIVE_STEP_ROLE_POLICY",
  "8_PREAPPROVED_HOT_BACKUPS",
  "9_OPERATION_SPECIFIC_SAFE_TERMINAL_RESULT",
] as const);

export const BACKUP_DIVERSITY_STATUS_VALUES = [
  "DIVERSE",
  "SAME_PROVIDER_ONLY_AVAILABLE",
  "NO_ELIGIBLE_BACKUP",
] as const;

export type BackupDiversityStatus = (typeof BACKUP_DIVERSITY_STATUS_VALUES)[number];

export const TERMINAL_DEGRADATION_POLICY_VALUES = [
  "FAIL_CLOSED",
  "SAFE_DETERMINISTIC_FALLBACK",
  "DEFER_ALLOWED",
] as const;

export type TerminalDegradationPolicy = (typeof TERMINAL_DEGRADATION_POLICY_VALUES)[number];

export interface CandidateTargetRoute {
  readonly candidateId: string;
  readonly modelId: string;
  readonly providerId: string;
  readonly inferenceProvider?: string | null;
  readonly providerRegion?: string | null;
  readonly preferredTransport: AiTransportId;
  readonly emergencyTransport?: AiTransportId | null;
  readonly passesPrivacy: boolean;
  readonly passesSafety: boolean;
  readonly passesCapability: boolean;
  readonly unexecutableForProfeA?: boolean;
  readonly deterministicModelRetired?: boolean;
}

export interface EffectiveRouteAttempt {
  readonly priority: number; // 1 = Primary, 2 = Hot Backup 1, 3 = Hot Backup 2
  readonly role: "PRIMARY" | "HOT_BACKUP_1" | "HOT_BACKUP_2" | "SAFE_TERMINAL_FALLBACK";
  readonly target: CandidateTargetRoute;
  readonly resolvedTransport: AiTransportId;
  readonly targetKey: string;
  readonly healthState: HealthState;
  readonly selectionSource:
    | "CONFIGURED_PRIMARY"
    | "MANUAL_FORCE_OVERRIDE"
    | "HOT_BACKUP"
    | "SAFE_MODE_EMERGENCY"
    | "CONFIGURATION_RECOVERY_LKG"
    | "TERMINAL_FALLBACK";
}

export interface RouteResolutionInput {
  readonly environment: "local" | "staging" | "production";
  readonly operationKey: string;
  readonly configuredActivePortfolio: AiModelPortfolio;
  readonly emergencyPortfolio?: AiModelPortfolio | null;
  readonly lkgPortfolio?: AiModelPortfolio | null;
  readonly primaryCandidate: CandidateTargetRoute;
  readonly fallbackCandidates: readonly CandidateTargetRoute[];
  readonly activeOverrides?: readonly AiRoutingEmergencyOverride[];
  readonly safeModeEnabled?: boolean;
  readonly targetHealthStates?: ReadonlyMap<string, HealthState>;
  readonly terminalPolicy?: TerminalDegradationPolicy;
  readonly inFlightFailedTargets?: ReadonlySet<string>;
}

export interface ConfigurationRecoveryInput {
  readonly environment: "local" | "staging" | "production";
  readonly operationKey: string;
  readonly lkgPortfolio: AiModelPortfolio;
  readonly lkgCandidates: readonly CandidateTargetRoute[];
  readonly activeOverrides?: readonly AiRoutingEmergencyOverride[];
  readonly targetHealthStates?: ReadonlyMap<string, HealthState>;
  readonly terminalPolicy?: TerminalDegradationPolicy;
}

export interface ConfigurationRecoveryResult {
  readonly recoverySuccessful: boolean;
  readonly recoveredAttempt: EffectiveRouteAttempt | null;
  readonly rejectedCandidates: readonly {
    readonly candidateId: string;
    readonly rejectionReason: "PRIVACY_VIOLATION" | "SAFETY_VIOLATION" | "CAPABILITY_INCOMPATIBLE" | "MANUAL_DISABLED" | "CIRCUIT_OPEN" | "UNEXECUTABLE";
  }[];
  readonly lkgPortfolioId: string;
  readonly evaluatedAt: string;
}

export interface EffectiveRoutePlan {
  readonly operationKey: string;
  readonly environment: "local" | "staging" | "production";
  readonly configuredActivePortfolioId: string;
  readonly attempts: readonly EffectiveRouteAttempt[];
  readonly selectedPrimaryAttempt: EffectiveRouteAttempt | null;
  readonly backupDiversityStatus: BackupDiversityStatus;
  readonly terminalPolicy: TerminalDegradationPolicy;
  readonly safeModeActive: boolean;
  readonly manualOverrideApplied: boolean;
  readonly generatedAt: string;
}
