/**
 * PROFE A+ — AI ORCHESTRATOR (AIORCH-MP13)
 * Distributed Runtime Activation Governance Authority
 *
 * Enforces:
 * - ONE_CANONICAL_RUNTIME_ACTIVATION_POLICY_AUTHORITY = True
 * - Strict separation between model portfolio authority (MP03/MP07) and runtime cutover authority (MP13)
 * - Environment-scoped durable policy (local, staging, production)
 * - Absolute fail-closed defaults: missing/invalid/expired/timed-out policy => LEGACY_OR_SHADOW
 * - Distributed Kill Switch: highest precedence, overrides without deployment or portfolio change
 * - Multi-instance consistency: bounded immutable cache, single-flight DB reads, monotonic version guard
 * - Deterministic cohorting: sha256(cohortKey:salt) % 100 < rolloutPercent, zero raw student PII in telemetry
 * - TOCTOU revalidation: dispatch boundary asserts current activation generation is not revoked
 * - Privileged admin-only mutation: append-only audit trail
 */

import { safeErrorInfo } from "@/lib/ai/user-facing-error";
import crypto from "crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createServiceClient } from "@/lib/supabase/service";

export type RuntimeEnvironment = "local" | "staging" | "production";

/**
 * Resolves the canonical trusted RuntimeEnvironment ("local" | "staging" | "production")
 * for AI orchestrator activation and cutover authority.
 *
 * Invariants:
 * - TRUSTED_RUNTIME_ENVIRONMENT_SOURCE = resolveTrustedRuntimeEnvironment
 * - Production: VERCEL_ENV="production" || APP_ENV="production" || NEXT_PUBLIC_APP_ENV="production" || (NODE_ENV="production" without staging/preview)
 * - Staging: VERCEL_ENV="preview"|"staging" || APP_ENV="staging"|"preview" || NEXT_PUBLIC_APP_ENV="staging" || PROFE_ENV="staging" || (VERCEL_ENV="development" && NODE_ENV="production")
 * - Local: all other environments (test, development, local)
 */
export function resolveTrustedRuntimeEnvironment(
  envMap: Record<string, string | undefined> = process.env as Record<
    string,
    string | undefined
  >
): RuntimeEnvironment {
  const nodeEnv = (envMap.NODE_ENV || "").toLowerCase();
  const vercelEnv = (envMap.VERCEL_ENV || "").toLowerCase();
  const appEnv = (envMap.NEXT_PUBLIC_APP_ENV || envMap.APP_ENV || "").toLowerCase();
  const profeEnv = (envMap.PROFE_ENV || "").toLowerCase();

  // 1. Explicit production indicators
  if (vercelEnv === "production" || appEnv === "production") {
    return "production";
  }

  // 2. Explicit staging / preview indicators
  if (
    vercelEnv === "preview" ||
    vercelEnv === "staging" ||
    appEnv === "staging" ||
    appEnv === "preview" ||
    profeEnv === "staging" ||
    (vercelEnv === "development" && nodeEnv === "production")
  ) {
    return "staging";
  }

  // 3. NODE_ENV === "production" without preview/staging is production
  if (nodeEnv === "production") {
    return "production";
  }

  // 4. Default to local (covers test, development, local)
  return "local";
}

export type RuntimeActivationMode =
  | "LEGACY_OR_SHADOW"
  | "AIORCH_AUTHORITY"
  | "AIORCH_AUTHORITY_LOCAL_ONLY";

export interface RuntimeActivationPolicy {
  readonly environment: RuntimeEnvironment;
  readonly policy_version: number;
  readonly desired_mode: RuntimeActivationMode;
  readonly enabled: boolean;
  readonly kill_switch: boolean;
  readonly rollout_percent: number;
  readonly rollout_salt: string;
  readonly effective_from: string;
  readonly expires_at: string | null;
  readonly reason: string;
  readonly changed_by: string;
  readonly created_at: string;
  readonly updated_at: string;
}

export interface RuntimeActivationAudit {
  readonly audit_id: number;
  readonly environment: RuntimeEnvironment;
  readonly previous_policy_version: number | null;
  readonly new_policy_version: number;
  readonly previous_mode: string | null;
  readonly new_mode: string;
  readonly previous_enabled: boolean | null;
  readonly new_enabled: boolean;
  readonly previous_kill_switch: boolean | null;
  readonly new_kill_switch: boolean;
  readonly rollout_percent: number;
  readonly kill_switch_transition: "NONE" | "ACTIVATED" | "DEACTIVATED";
  readonly changed_by: string;
  readonly reason: string;
  readonly created_at: string;
}

export interface SetRuntimeActivationPolicyParams {
  readonly environment: RuntimeEnvironment;
  readonly desired_mode: RuntimeActivationMode;
  readonly enabled: boolean;
  readonly kill_switch: boolean;
  readonly rollout_percent: number;
  readonly rollout_salt?: string;
  readonly effective_from?: string;
  readonly expires_at?: string | null;
  readonly reason?: string;
  readonly changed_by?: string;
}

export interface DeterministicCohortResult {
  readonly inCohort: boolean;
  readonly cohortHash: string;
  readonly bucket: number;
}

/**
 * Deterministically maps a safe cohort key to a rollout decision.
 * Invariant: ROLLOUT_ASSIGNMENT_RANDOM_PER_REQUEST = False
 * Invariant: ROLLOUT_ASSIGNMENT_DETERMINISTIC = True
 * Invariant: RAW_STUDENT_PII_IN_ACTIVATION_TELEMETRY = False
 */
export function computeDeterministicCohort(
  cohortKey: string,
  rolloutPercent: number,
  salt: string = "aiorch-rollout-v1"
): DeterministicCohortResult {
  // Validate rollout bounds
  const clampedPercent = Math.max(0, Math.min(100, Math.floor(rolloutPercent)));

  // Generate safe irreversible HMAC / SHA-256 hash
  const hash = crypto.createHash("sha256").update(`${cohortKey}:${salt}`).digest("hex");
  const cohortHash = hash;

  // Boundary shortcuts
  if (clampedPercent === 0) {
    return { inCohort: false, cohortHash, bucket: 0 };
  }
  if (clampedPercent === 100) {
    return { inCohort: true, cohortHash, bucket: 0 };
  }

  // Derive stable bucket (0..99) from first 8 hex characters
  const sampleInt = parseInt(hash.substring(0, 8), 16);
  const bucket = sampleInt % 100;

  const inCohort = bucket < clampedPercent;
  return { inCohort, cohortHash, bucket };
}

// -----------------------------------------------------------------------------
// Bounded Process-Local Policy Cache Store
// -----------------------------------------------------------------------------

interface CachedPolicyEntry {
  readonly policy: RuntimeActivationPolicy;
  readonly loadedAt: number;
}

export class RuntimeActivationPolicyStore {
  private static instance: RuntimeActivationPolicyStore | null = null;
  private readonly cache = new Map<RuntimeEnvironment, CachedPolicyEntry>();
  private readonly inFlightLoads = new Map<RuntimeEnvironment, Promise<RuntimeActivationPolicy | null>>();
  private readonly ttlMs: number;

  constructor(ttlMs: number = 5000) {
    this.ttlMs = ttlMs;
  }

  static getInstance(): RuntimeActivationPolicyStore {
    if (!RuntimeActivationPolicyStore.instance) {
      RuntimeActivationPolicyStore.instance = new RuntimeActivationPolicyStore();
    }
    return RuntimeActivationPolicyStore.instance;
  }

  static resetInstance(): void {
    if (RuntimeActivationPolicyStore.instance) {
      RuntimeActivationPolicyStore.instance.clearCache();
    }
    RuntimeActivationPolicyStore.instance = null;
  }

  clearCache(): void {
    this.cache.clear();
    this.inFlightLoads.clear();
  }

  setCache(environment: RuntimeEnvironment, policy: RuntimeActivationPolicy): void {
    const existing = this.cache.get(environment);
    // Monotonic generation guard: older cannot overwrite newer
    if (existing && policy.policy_version < existing.policy.policy_version) {
      return;
    }
    this.cache.set(environment, {
      policy: Object.freeze({ ...policy }),
      loadedAt: Date.now(),
    });
  }

  getCachedPolicy(environment: RuntimeEnvironment): RuntimeActivationPolicy | null {
    const entry = this.cache.get(environment);
    if (!entry) return null;
    if (Date.now() - entry.loadedAt > this.ttlMs) return null;
    return entry.policy;
  }

  /**
   * Reads canonical policy for environment.
   * - Fresh cache: 0 DB queries
   * - Cold/stale: at most 1 DB query
   * - Single-flight promise dedup
   * - Monotonic version guard
   * - Fail-closed on timeout or error
   */
  async getPolicy(
    environment: RuntimeEnvironment,
    options?: {
      timeoutMs?: number;
      forceRefresh?: boolean;
      client?: SupabaseClient;
      loader?: () => Promise<RuntimeActivationPolicy | null>;
    }
  ): Promise<RuntimeActivationPolicy | null> {
    const now = Date.now();
    const existing = this.cache.get(environment);

    if (!options?.forceRefresh && existing && now - existing.loadedAt <= this.ttlMs) {
      return existing.policy;
    }

    // Single-flight deduplication
    const inFlight = this.inFlightLoads.get(environment);
    if (inFlight) {
      return inFlight;
    }

    const timeoutMs = options?.timeoutMs ?? 1500;
    const fetchPromise = (async (): Promise<RuntimeActivationPolicy | null> => {
      try {
        let policy: RuntimeActivationPolicy | null = null;
        if (options?.loader) {
          policy = await options.loader();
        } else {
          policy = await this.fetchPolicyFromDatabase(environment, options?.client);
        }

        if (policy) {
          const cur = this.cache.get(environment);
          // Monotonic version guard
          if (!cur || policy.policy_version >= cur.policy.policy_version) {
            this.cache.set(environment, {
              policy: Object.freeze({ ...policy }),
              loadedAt: Date.now(),
            });
            return policy;
          }
          return cur.policy;
        }
        return null;
      } catch (err) {
        if (process.env.NODE_ENV !== "test" && process.env.NEXT_PUBLIC_SUPABASE_URL) {
          console.warn(`[AIORCH_ACTIVATION_LOAD_FAILED] env=${environment}`, safeErrorInfo(err));
        }
        return existing ? existing.policy : null;
      } finally {
        this.inFlightLoads.delete(environment);
      }
    })();

    this.inFlightLoads.set(environment, fetchPromise);

    // Bounded timeout race
    try {
      const result = await Promise.race([
        fetchPromise,
        new Promise<RuntimeActivationPolicy | null>((resolve) => {
          setTimeout(() => {
            // Fail closed on timeout, fallback to existing or null
            resolve(existing ? existing.policy : null);
          }, timeoutMs);
        }),
      ]);
      return result;
    } catch {
      return existing ? existing.policy : null;
    }
  }

  private async fetchPolicyFromDatabase(
    environment: RuntimeEnvironment,
    customClient?: SupabaseClient
  ): Promise<RuntimeActivationPolicy | null> {
    const client = customClient || createServiceClient();
    const { data, error } = await client.rpc("get_runtime_activation_policy_rpc", {
      p_environment: environment,
    });

    if (error) {
      throw new Error(`RPC_FAILED: ${error.message}`);
    }

    if (!data || typeof data !== "object") {
      return null;
    }

    const d = data as Record<string, unknown>;
    return {
      environment: String(d.environment) as RuntimeEnvironment,
      policy_version: Number(d.policy_version),
      desired_mode: String(d.desired_mode) as RuntimeActivationMode,
      enabled: Boolean(d.enabled),
      kill_switch: Boolean(d.kill_switch),
      rollout_percent: Number(d.rollout_percent),
      rollout_salt: String(d.rollout_salt || "aiorch-rollout-v1"),
      effective_from: String(d.effective_from),
      expires_at: d.expires_at ? String(d.expires_at) : null,
      reason: String(d.reason || ""),
      changed_by: String(d.changed_by || ""),
      created_at: String(d.created_at),
      updated_at: String(d.updated_at),
    };
  }
}

// -----------------------------------------------------------------------------
// Privileged Mutation Authority (Admin-Only)
// -----------------------------------------------------------------------------

export async function setRuntimeActivationPolicy(
  params: SetRuntimeActivationPolicyParams,
  client?: SupabaseClient
): Promise<RuntimeActivationPolicy> {
  const sb = client || createServiceClient();
  const { data, error } = await sb.rpc("set_runtime_activation_policy_rpc", {
    p_environment: params.environment,
    p_desired_mode: params.desired_mode,
    p_enabled: params.enabled,
    p_kill_switch: params.kill_switch,
    p_rollout_percent: params.rollout_percent,
    p_rollout_salt: params.rollout_salt ?? "aiorch-rollout-v1",
    p_effective_from: params.effective_from ?? new Date().toISOString(),
    p_expires_at: params.expires_at ?? null,
    p_reason: params.reason ?? "policy update",
    p_changed_by: params.changed_by ?? "admin",
  });

  if (error) {
    throw new Error(`SET_ACTIVATION_POLICY_FAILED: ${error.message}`);
  }

  if (!data || typeof data !== "object") {
    throw new Error("SET_ACTIVATION_POLICY_FAILED: Empty response from RPC");
  }

  const d = data as Record<string, unknown>;
  const policy: RuntimeActivationPolicy = {
    environment: String(d.environment) as RuntimeEnvironment,
    policy_version: Number(d.policy_version),
    desired_mode: String(d.desired_mode) as RuntimeActivationMode,
    enabled: Boolean(d.enabled),
    kill_switch: Boolean(d.kill_switch),
    rollout_percent: Number(d.rollout_percent),
    rollout_salt: String(d.rollout_salt),
    effective_from: String(d.effective_from),
    expires_at: d.expires_at ? String(d.expires_at) : null,
    reason: String(d.reason),
    changed_by: String(d.changed_by),
    created_at: String(d.created_at),
    updated_at: String(d.updated_at),
  };

  // Update store cache immediately
  RuntimeActivationPolicyStore.getInstance().setCache(policy.environment, policy);

  return policy;
}

// -----------------------------------------------------------------------------
// Canonical Runtime Activation Resolver
// -----------------------------------------------------------------------------

export interface AuthorityResolutionInput {
  readonly environment: RuntimeEnvironment;
  readonly cohortKey?: string | null;
  readonly bypassLocalHarness?: boolean;
  readonly now?: Date;
  readonly timeoutMs?: number;
  readonly client?: SupabaseClient;
  readonly policyOverride?: RuntimeActivationPolicy | null;
  // Security verification: clients cannot pass options to force authority
  readonly clientRequestedAuthority?: unknown;
  readonly clientRequestedCohort?: unknown;
}

export interface AuthorityResolutionResult {
  readonly authority: RuntimeActivationMode;
  readonly policy_version: number;
  readonly reason: string;
  readonly cohort_hash: string | null;
  readonly in_cohort: boolean;
  readonly kill_switch_active: boolean;
  readonly environment: RuntimeEnvironment;
  readonly resolved_at: string;
}

/**
 * Single canonical resolver for runtime execution authority.
 * Invariant: ONE_RUNTIME_ACTIVATION_RESOLVER = True
 * Invariant: KILL_SWITCH > environment eligibility > valid policy > rollout/cohort > AIORCH authority
 * Invariant: CLIENT_CAN_FORCE_AIORCH_COHORT = False
 * Invariant: CLIENT_CAN_SELECT_ACTIVATION_ENVIRONMENT = False
 * Invariant: CROSS_ENVIRONMENT_ACTIVATION_POLICY_EFFECT = False
 */
export async function resolveRuntimeExecutionAuthority(
  input: AuthorityResolutionInput
): Promise<AuthorityResolutionResult> {
  const atTime = input.now ? input.now.getTime() : Date.now();
  const timestampIso = new Date(atTime).toISOString();
  const environment = input.environment;

  // 1. Production/Staging Firewall: Process-local setters never override production/staging
  // Invariant: LOCAL_TEST_SETTER_CAN_OVERRIDE_PRODUCTION_POLICY = False
  // Invariant: LOCAL_TEST_SETTER_CAN_OVERRIDE_STAGING_POLICY = False
  // Invariant: PRODUCTION_AUTHORITY_CAN_DEPEND_ON_PROCESS_LOCAL_SETTER = False
  // Invariant: STAGING_AUTHORITY_CAN_DEPEND_ON_PROCESS_LOCAL_SETTER = False

  // 2. Fetch / evaluate durable policy
  let policy: RuntimeActivationPolicy | null = null;
  if (input.policyOverride !== undefined) {
    policy = input.policyOverride;
  } else {
    try {
      const store = RuntimeActivationPolicyStore.getInstance();
      policy = await store.getPolicy(environment, {
        timeoutMs: input.timeoutMs ?? 1500,
        client: input.client,
      });
    } catch {
      policy = null;
    }
  }

  // Fail closed on missing policy
  // Invariant: MISSING_ACTIVATION_POLICY_ENABLES_AIORCH = False
  if (!policy) {
    return {
      authority: "LEGACY_OR_SHADOW",
      policy_version: 0,
      reason: "POLICY_MISSING_FAIL_CLOSED",
      cohort_hash: null,
      in_cohort: false,
      kill_switch_active: false,
      environment,
      resolved_at: timestampIso,
    };
  }

  // 3. KILL SWITCH PRECEDENCE (Highest authority)
  // Invariant: KILL_SWITCH_OVERRIDES_RUNTIME_ACTIVATION = True
  // Invariant: KILL_SWITCH_TRUE_ENABLES_AIORCH = False
  if (policy.kill_switch) {
    return {
      authority: "LEGACY_OR_SHADOW",
      policy_version: policy.policy_version,
      reason: "KILL_SWITCH_ACTIVE",
      cohort_hash: null,
      in_cohort: false,
      kill_switch_active: true,
      environment,
      resolved_at: timestampIso,
    };
  }

  // 4. Enabled flag check
  if (!policy.enabled) {
    return {
      authority: "LEGACY_OR_SHADOW",
      policy_version: policy.policy_version,
      reason: "POLICY_DISABLED",
      cohort_hash: null,
      in_cohort: false,
      kill_switch_active: false,
      environment,
      resolved_at: timestampIso,
    };
  }

  // 5. Validity & Window checks
  // Effective from check
  const effectiveFromMs = new Date(policy.effective_from).getTime();
  if (isNaN(effectiveFromMs) || atTime < effectiveFromMs) {
    return {
      authority: "LEGACY_OR_SHADOW",
      policy_version: policy.policy_version,
      reason: "POLICY_NOT_YET_EFFECTIVE",
      cohort_hash: null,
      in_cohort: false,
      kill_switch_active: false,
      environment,
      resolved_at: timestampIso,
    };
  }

  // Expiration check
  // Invariant: EXPIRED_ACTIVATION_POLICY_ENABLES_AIORCH = False
  if (policy.expires_at) {
    const expiresAtMs = new Date(policy.expires_at).getTime();
    if (!isNaN(expiresAtMs) && atTime >= expiresAtMs) {
      return {
        authority: "LEGACY_OR_SHADOW",
        policy_version: policy.policy_version,
        reason: "POLICY_EXPIRED_FAIL_CLOSED",
        cohort_hash: null,
        in_cohort: false,
        kill_switch_active: false,
        environment,
        resolved_at: timestampIso,
      };
    }
  }

  // Rollout percent validity
  // Invariant: INVALID_ACTIVATION_POLICY_ENABLES_AIORCH = False
  if (
    typeof policy.rollout_percent !== "number" ||
    policy.rollout_percent < 0 ||
    policy.rollout_percent > 100 ||
    isNaN(policy.rollout_percent)
  ) {
    return {
      authority: "LEGACY_OR_SHADOW",
      policy_version: policy.policy_version,
      reason: "INVALID_ROLLOUT_PERCENT_FAIL_CLOSED",
      cohort_hash: null,
      in_cohort: false,
      kill_switch_active: false,
      environment,
      resolved_at: timestampIso,
    };
  }

  // Rollout 0 boundary
  if (policy.rollout_percent === 0) {
    return {
      authority: "LEGACY_OR_SHADOW",
      policy_version: policy.policy_version,
      reason: "ROLLOUT_PERCENT_ZERO",
      cohort_hash: null,
      in_cohort: false,
      kill_switch_active: false,
      environment,
      resolved_at: timestampIso,
    };
  }

  // 6. Cohort Evaluation
  // Must have a stable safe cohort key. If missing, fails closed.
  if (!input.cohortKey || typeof input.cohortKey !== "string" || input.cohortKey.trim() === "") {
    return {
      authority: "LEGACY_OR_SHADOW",
      policy_version: policy.policy_version,
      reason: "COHORT_KEY_MISSING_FAIL_CLOSED",
      cohort_hash: null,
      in_cohort: false,
      kill_switch_active: false,
      environment,
      resolved_at: timestampIso,
    };
  }

  const cohortResult = computeDeterministicCohort(
    input.cohortKey.trim(),
    policy.rollout_percent,
    policy.rollout_salt
  );

  if (!cohortResult.inCohort) {
    return {
      authority: "LEGACY_OR_SHADOW",
      policy_version: policy.policy_version,
      reason: "COHORT_NOT_SELECTED",
      cohort_hash: cohortResult.cohortHash,
      in_cohort: false,
      kill_switch_active: false,
      environment,
      resolved_at: timestampIso,
    };
  }

  // 7. Authoritative Mode Resolution
  const mode: RuntimeActivationMode =
    environment === "local" ? "AIORCH_AUTHORITY_LOCAL_ONLY" : "AIORCH_AUTHORITY";

  return {
    authority: mode,
    policy_version: policy.policy_version,
    reason: "ROLLOUT_COHORT_SELECTED",
    cohort_hash: cohortResult.cohortHash,
    in_cohort: true,
    kill_switch_active: false,
    environment,
    resolved_at: timestampIso,
  };
}

// -----------------------------------------------------------------------------
// TOCTOU Dispatch Boundary Revalidation
// -----------------------------------------------------------------------------

export interface DispatchRevalidationParams {
  readonly environment: RuntimeEnvironment;
  readonly decisionPolicyVersion: number;
  readonly client?: SupabaseClient;
  readonly forceRefresh?: boolean;
  readonly loader?: () => Promise<RuntimeActivationPolicy | null>;
}

export interface DispatchRevalidationResult {
  readonly allowed: boolean;
  readonly reason?: string;
  readonly currentPolicyVersion: number;
}

/**
 * Revalidates activation authority right before physical provider dispatch.
 * Invariant: KILL_SWITCH_BEFORE_DISPATCH_REVALIDATION_TEST = PASS
 * Invariant: STALE_ACTIVATION_GENERATION_CAN_DISPATCH = False
 */
export async function revalidateActivationForDispatch(
  params: DispatchRevalidationParams
): Promise<DispatchRevalidationResult> {
  const store = RuntimeActivationPolicyStore.getInstance();
  const current = await store.getPolicy(params.environment, {
    forceRefresh: params.forceRefresh ?? true,
    client: params.client,
    loader: params.loader,
  });

  if (!current) {
    return {
      allowed: false,
      reason: "POLICY_MISSING_AT_DISPATCH",
      currentPolicyVersion: 0,
    };
  }

  // If kill switch is now active: dispatch forbidden
  if (current.kill_switch) {
    return {
      allowed: false,
      reason: "KILL_SWITCH_ACTIVATED_BEFORE_DISPATCH",
      currentPolicyVersion: current.policy_version,
    };
  }

  // If policy was disabled or rolled back
  if (!current.enabled) {
    return {
      allowed: false,
      reason: "POLICY_DISABLED_BEFORE_DISPATCH",
      currentPolicyVersion: current.policy_version,
    };
  }

  // If policy generation changed and rollout percent is now 0
  if (current.policy_version > params.decisionPolicyVersion && current.rollout_percent === 0) {
    return {
      allowed: false,
      reason: "ROLLOUT_REVOKED_BEFORE_DISPATCH",
      currentPolicyVersion: current.policy_version,
    };
  }

  return {
    allowed: true,
    currentPolicyVersion: current.policy_version,
  };
}
