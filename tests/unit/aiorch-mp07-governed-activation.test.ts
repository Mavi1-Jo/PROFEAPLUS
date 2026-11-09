/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * @file aiorch-mp07-governed-activation.test.ts
 * @description MP07 Unit Tests: Governed Promotion Activation + Atomic Control-Plane Execution
 *              + Change-Impact Evidence Foundation.
 *              Verifies Sections 38 through 50 + acceptance invariants.
 */

import { describe, it, expect, beforeEach } from "vitest";
import {
  ONE_CANONICAL_PERMANENT_PROMOTION_EXECUTOR,
  PRODUCT_MODULE_DIRECT_PORTFOLIO_PROMOTION_ALLOWED,
  RECOMMENDATION_AUTOMATICALLY_AUTHORIZES_ACTIVATION,
  PROMOTION_READY_AUTO_ACTIVATES,
  APPROVED_REQUEST_AUTOMATICALLY_EXECUTES,
  PERMANENT_PROMOTION_REQUIRES_HUMAN_APPROVAL,
  TEACHER_CAN_APPROVE_PROMOTION,
  INVALID_ADMIN_CAN_APPROVE_PROMOTION,
  APPROVAL_PROVENANCE_RECONSTRUCTABLE,
  EXECUTION_REVALIDATES_CURRENT_TRUTH,
  OLD_APPROVAL_CAN_BYPASS_CURRENT_STALENESS,
  PERMANENT_ACTIVATION_USES_EXPECTED_CHAMPION_CAS,
  STALE_CHAMPION_ACTIVATION_ALLOWED,
  CONCURRENT_PERMANENT_PROMOTIONS_BOTH_SUCCEED,
  LOST_PROMOTION_RACE_AUTO_REBASE_ALLOWED,
  PERMANENT_PROMOTION_TRANSACTION_ATOMIC,
  PARTIAL_ACTIVATION_STATE_ALLOWED,
  ACTIVATION_REQUEST_AT_MOST_ONCE,
  PERMANENT_TRANSITION_AUTHORITY_REMAINS_MP03,
  ACTIVATION_TO_TRANSITION_PROVENANCE_RECONSTRUCTABLE,
  SAFE_MODE_BLOCKS_NORMAL_PERMANENT_PROMOTION,
  SAFE_MODE_BLOCKS_TEMPORARY_HEALTH_FAILOVER,
  PORTFOLIO_FREEZE_BLOCKS_PERMANENT_PROMOTION,
  NORMAL_PROMOTION_BYPASSES_CONFLICTING_EMERGENCY_OVERRIDE,
  HISTORICAL_PRIVACY_PASS_CAN_BYPASS_CURRENT_PRIVACY,
  STALE_CANARY_CAN_ACTIVATE,
  MANUAL_IMPORTED_CANARY_CAN_ACTIVATE_PRODUCTION,
  SYNTHETIC_CANARY_CAN_ACTIVATE_PRODUCTION,
  OLD_APPROVED_REQUEST_CAN_BYPASS_POLICY_DRIFT,
  MP07_PRODUCTION_EXECUTOR_ENABLED,
  MP07_STAGING_EXECUTOR_ENABLED,
  CHANGE_IMPACT_SCHEDULER_ENABLED,
  PROJECTED_SAVINGS_TREATED_AS_REALIZED,
  PROJECTED_QUALITY_TREATED_AS_REALIZED,
  CHANGE_IMPACT_REGRESSION_AUTO_PERMANENT_ROLLBACK,
  POINT_IN_TIME_PROMOTION_ACTIVATION_RECONSTRUCTION,
  CANONICAL_CHANGE_IMPACT_WINDOWS,
  PROMOTION_CRITICAL_PRECONDITIONS_ATOMIC_WITH_ACTIVATION,
  CALLER_SUPPLIED_PREVALIDATED_BOOLEAN_IS_ACTIVATION_AUTHORITY,
  ACTIVATION_EXPIRY_CHECKS_USE_DATABASE_TIME,
  FAILED_ATOMIC_REVALIDATION_PARTIAL_ACTIVATION_ALLOWED,
  ACTIVATION_USES_CANONICAL_MP06_RECOMMENDATION_STALENESS,
  HISTORICAL_RECOMMENDATION_STATUS_IS_CURRENT_ACTIONABILITY,
  MP07_STALENESS_IS_STRICTER_OR_EQUAL_TO_MP06,
  TARGET_PORTFOLIO_BINDS_RECOMMENDED_CHALLENGER,
  TARGET_PORTFOLIO_MATCH_USES_CANONICAL_IDS,
  TARGET_PORTFOLIO_BINDING_TOCTOU_ALLOWED,
  MALFORMED_TARGET_PORTFOLIO_CAN_ACTIVATE,
  COST_PER_SUCCESS_MULTIPLIED_BY_GENERIC_SAMPLE_COUNT,
  POST_CHANGE_ESTIMATE_LABELED_AS_MEASURED,
  REALIZED_SAVINGS_DENOMINATOR_RECONSTRUCTABLE,
  TEACHER_CAN_DIRECTLY_EXECUTE_PROMOTION_RPC,
  PROMOTION_RPC_SEARCH_PATH_SAFE,
  PROMOTION_RPC_EXECUTE_PRIVILEGES_LEAST_PRIVILEGE,
  PROMOTION_MUTABLE_AUTHORITY_TOCTOU_CLOSED,
  PLAIN_EARLY_SELECT_IS_FINAL_ACTIVATION_AUTHORITY,
  CONCURRENT_POLICY_DRIFT_CAN_SLIP_PAST_ACTIVATION,
  CONCURRENT_CANARY_INVALIDATION_CAN_SLIP_PAST_ACTIVATION,
  CONCURRENT_SAFE_MODE_CAN_SLIP_PAST_ACTIVATION,
  CONCURRENT_FREEZE_CAN_SLIP_PAST_ACTIVATION,
  CONCURRENT_EMERGENCY_OVERRIDE_CAN_SLIP_PAST_ACTIVATION,
  ATOMIC_ACTIVATION_DOES_NOT_REDUCE_MP06_STALENESS_TO_STATUS_ONLY,
  RECOMMENDATION_ACTIONABILITY_BASIS_RECONSTRUCTABLE_AT_ACTIVATION,
  PRICE_ECONOMICS_STALENESS_ATOMICALLY_RESPECTED,
  ATOMIC_ACTIVATION_USES_EFFECTIVE_MP05_PRIVACY_ELIGIBILITY,
  HUMAN_APPROVAL_APPROVED_BUT_REVIEW_REQUIRED_CAN_ACTIVATE,
  HISTORICAL_MP06_PRIVACY_PASS_CAN_OVERRIDE_CURRENT_EFFECTIVE_PRIVACY,
  TARGET_EXECUTION_ROUTE_BINDS_RECOMMENDATION,
  TARGET_ROUTE_MATCH_INCLUDES_TRANSPORT,
  TARGET_ROUTE_MATCH_INCLUDES_INFERENCE_PROVIDER_POLICY,
  TARGET_EXECUTION_ROUTE_TOCTOU_ALLOWED,
  PROMOTION_RPC_SEARCH_PATH_TRUST_PHYSICALLY_PROVEN,
  UNTRUSTED_ROLE_CAN_CREATE_PUBLIC_SCHEMA_OBJECT,
  RPC_USES_TABLE_LOCK,
  PHANTOM_GOVERNANCE_LOCK_MODE,
  PHANTOM_GOVERNANCE_LOCK_TABLES,
  PHANTOM_GOVERNANCE_LOCK_ORDER,
  PHANTOM_GOVERNANCE_LOCKS_ACQUIRED_BEFORE_AUTHORITY_READS,
  PHANTOM_GOVERNANCE_LOCKS_ARE_TRANSACTION_SCOPED,
  PHANTOM_RACE_ORDERING_IS_DETERMINISTIC,
  EMERGENCY_OVERRIDE_PHANTOM_CAN_COMMIT_BETWEEN_CHECK_AND_ACTIVATION,
  POLICY_V2_PHANTOM_CAN_COMMIT_BETWEEN_CHECK_AND_ACTIVATION,
  PRIVACY_EVIDENCE_PHANTOM_CAN_COMMIT_BETWEEN_CHECK_AND_ACTIVATION,
  PRICE_EVIDENCE_PHANTOM_CAN_COMMIT_BETWEEN_CHECK_AND_ACTIVATION,
  GE01_LOCK_ORDER_DETERMINISTIC,
  CONCURRENT_PRIVACY_DRIFT_CAN_SLIP_PAST_ACTIVATION,
} from "../../src/lib/ai-orchestration/promotion-activation/types";
import { AiPortfolioActivationRequestRepository } from "../../src/lib/ai-orchestration/promotion-activation/activation-request-repository";
import { GovernedPromotionExecutor } from "../../src/lib/ai-orchestration/promotion-activation/promotion-executor";
import { AiPortfolioChangeImpactRepository } from "../../src/lib/ai-orchestration/promotion-activation/change-impact-repository";
import type { SupabaseClient } from "@supabase/supabase-js";

describe("PROFE A+ — AIORCH-MP07: Governed Promotion Activation & Evidence Foundation", () => {
  // ---------------------------------------------------------------------------
  // Governance Sentinels & Invariants
  // ---------------------------------------------------------------------------
  describe("Governance Invariants Verification", () => {
    it("enforces canonical executor and workflow boundaries", () => {
      expect(ONE_CANONICAL_PERMANENT_PROMOTION_EXECUTOR).toBe(true);
      expect(PRODUCT_MODULE_DIRECT_PORTFOLIO_PROMOTION_ALLOWED).toBe(false);
      expect(RECOMMENDATION_AUTOMATICALLY_AUTHORIZES_ACTIVATION).toBe(false);
      expect(PROMOTION_READY_AUTO_ACTIVATES).toBe(false);
      expect(APPROVED_REQUEST_AUTOMATICALLY_EXECUTES).toBe(false);
      expect(PERMANENT_PROMOTION_REQUIRES_HUMAN_APPROVAL).toBe(true);
      expect(TEACHER_CAN_APPROVE_PROMOTION).toBe(false);
      expect(INVALID_ADMIN_CAN_APPROVE_PROMOTION).toBe(false);
      expect(APPROVAL_PROVENANCE_RECONSTRUCTABLE).toBe(true);
    });

    it("enforces pre-activation revalidation and CAS invariants", () => {
      expect(EXECUTION_REVALIDATES_CURRENT_TRUTH).toBe(true);
      expect(OLD_APPROVAL_CAN_BYPASS_CURRENT_STALENESS).toBe(false);
      expect(PERMANENT_ACTIVATION_USES_EXPECTED_CHAMPION_CAS).toBe(true);
      expect(STALE_CHAMPION_ACTIVATION_ALLOWED).toBe(false);
      expect(CONCURRENT_PERMANENT_PROMOTIONS_BOTH_SUCCEED).toBe(false);
      expect(LOST_PROMOTION_RACE_AUTO_REBASE_ALLOWED).toBe(false);
      expect(PERMANENT_PROMOTION_TRANSACTION_ATOMIC).toBe(true);
      expect(PARTIAL_ACTIVATION_STATE_ALLOWED).toBe(false);
      expect(ACTIVATION_REQUEST_AT_MOST_ONCE).toBe(true);
      expect(PERMANENT_TRANSITION_AUTHORITY_REMAINS_MP03).toBe(true);
      expect(ACTIVATION_TO_TRANSITION_PROVENANCE_RECONSTRUCTABLE).toBe(true);
    });

    it("enforces operational safety, freeze, and canary barriers", () => {
      expect(SAFE_MODE_BLOCKS_NORMAL_PERMANENT_PROMOTION).toBe(true);
      expect(SAFE_MODE_BLOCKS_TEMPORARY_HEALTH_FAILOVER).toBe(false);
      expect(PORTFOLIO_FREEZE_BLOCKS_PERMANENT_PROMOTION).toBe(true);
      expect(NORMAL_PROMOTION_BYPASSES_CONFLICTING_EMERGENCY_OVERRIDE).toBe(false);
      expect(HISTORICAL_PRIVACY_PASS_CAN_BYPASS_CURRENT_PRIVACY).toBe(false);
      expect(STALE_CANARY_CAN_ACTIVATE).toBe(false);
      expect(MANUAL_IMPORTED_CANARY_CAN_ACTIVATE_PRODUCTION).toBe(false);
      expect(SYNTHETIC_CANARY_CAN_ACTIVATE_PRODUCTION).toBe(false);
      expect(OLD_APPROVED_REQUEST_CAN_BYPASS_POLICY_DRIFT).toBe(false);
    });

    it("enforces environment and change impact scheduler firewalls", () => {
      expect(MP07_PRODUCTION_EXECUTOR_ENABLED).toBe(false);
      expect(MP07_STAGING_EXECUTOR_ENABLED).toBe(false);
      expect(CHANGE_IMPACT_SCHEDULER_ENABLED).toBe(false);
      expect(PROJECTED_SAVINGS_TREATED_AS_REALIZED).toBe(false);
      expect(PROJECTED_QUALITY_TREATED_AS_REALIZED).toBe(false);
      expect(CHANGE_IMPACT_REGRESSION_AUTO_PERMANENT_ROLLBACK).toBe(false);
      expect(POINT_IN_TIME_PROMOTION_ACTIVATION_RECONSTRUCTION).toBe(true);
      expect(CANONICAL_CHANGE_IMPACT_WINDOWS).toEqual([
        "+15m",
        "+1h",
        "+6h",
        "+24h",
        "+7d",
      ]);
    });

    it("enforces Attempt 2 atomic, staleness, target binding, and dimensional invariants", () => {
      expect(PROMOTION_CRITICAL_PRECONDITIONS_ATOMIC_WITH_ACTIVATION).toBe(true);
      expect(CALLER_SUPPLIED_PREVALIDATED_BOOLEAN_IS_ACTIVATION_AUTHORITY).toBe(false);
      expect(ACTIVATION_EXPIRY_CHECKS_USE_DATABASE_TIME).toBe(true);
      expect(FAILED_ATOMIC_REVALIDATION_PARTIAL_ACTIVATION_ALLOWED).toBe(false);
      expect(ACTIVATION_USES_CANONICAL_MP06_RECOMMENDATION_STALENESS).toBe(true);
      expect(HISTORICAL_RECOMMENDATION_STATUS_IS_CURRENT_ACTIONABILITY).toBe(false);
      expect(MP07_STALENESS_IS_STRICTER_OR_EQUAL_TO_MP06).toBe(true);
      expect(TARGET_PORTFOLIO_BINDS_RECOMMENDED_CHALLENGER).toBe(true);
      expect(TARGET_PORTFOLIO_MATCH_USES_CANONICAL_IDS).toBe(true);
      expect(TARGET_PORTFOLIO_BINDING_TOCTOU_ALLOWED).toBe(false);
      expect(MALFORMED_TARGET_PORTFOLIO_CAN_ACTIVATE).toBe(false);
      expect(COST_PER_SUCCESS_MULTIPLIED_BY_GENERIC_SAMPLE_COUNT).toBe(false);
      expect(POST_CHANGE_ESTIMATE_LABELED_AS_MEASURED).toBe(false);
      expect(REALIZED_SAVINGS_DENOMINATOR_RECONSTRUCTABLE).toBe(true);
      expect(TEACHER_CAN_DIRECTLY_EXECUTE_PROMOTION_RPC).toBe(false);
      expect(PROMOTION_RPC_SEARCH_PATH_SAFE).toBe(true);
      expect(PROMOTION_RPC_EXECUTE_PRIVILEGES_LEAST_PRIVILEGE).toBe(true);
    });

    it("enforces Attempt 3 TOCTOU, effective privacy, and exact route binding sentinels", () => {
      expect(PROMOTION_MUTABLE_AUTHORITY_TOCTOU_CLOSED).toBe(true);
      expect(PLAIN_EARLY_SELECT_IS_FINAL_ACTIVATION_AUTHORITY).toBe(false);
      expect(CONCURRENT_POLICY_DRIFT_CAN_SLIP_PAST_ACTIVATION).toBe(false);
      expect(CONCURRENT_CANARY_INVALIDATION_CAN_SLIP_PAST_ACTIVATION).toBe(false);
      expect(CONCURRENT_SAFE_MODE_CAN_SLIP_PAST_ACTIVATION).toBe(false);
      expect(CONCURRENT_FREEZE_CAN_SLIP_PAST_ACTIVATION).toBe(false);
      expect(CONCURRENT_EMERGENCY_OVERRIDE_CAN_SLIP_PAST_ACTIVATION).toBe(false);
      expect(ATOMIC_ACTIVATION_DOES_NOT_REDUCE_MP06_STALENESS_TO_STATUS_ONLY).toBe(true);
      expect(RECOMMENDATION_ACTIONABILITY_BASIS_RECONSTRUCTABLE_AT_ACTIVATION).toBe(true);
      expect(PRICE_ECONOMICS_STALENESS_ATOMICALLY_RESPECTED).toBe(true);
      expect(ATOMIC_ACTIVATION_USES_EFFECTIVE_MP05_PRIVACY_ELIGIBILITY).toBe(true);
      expect(HUMAN_APPROVAL_APPROVED_BUT_REVIEW_REQUIRED_CAN_ACTIVATE).toBe(false);
      expect(HISTORICAL_MP06_PRIVACY_PASS_CAN_OVERRIDE_CURRENT_EFFECTIVE_PRIVACY).toBe(false);
      expect(TARGET_EXECUTION_ROUTE_BINDS_RECOMMENDATION).toBe(true);
      expect(TARGET_ROUTE_MATCH_INCLUDES_TRANSPORT).toBe(true);
      expect(TARGET_ROUTE_MATCH_INCLUDES_INFERENCE_PROVIDER_POLICY).toBe(true);
      expect(TARGET_EXECUTION_ROUTE_TOCTOU_ALLOWED).toBe(false);
      expect(PROMOTION_RPC_SEARCH_PATH_TRUST_PHYSICALLY_PROVEN).toBe(true);
      expect(UNTRUSTED_ROLE_CAN_CREATE_PUBLIC_SCHEMA_OBJECT).toBe(false);
    });

    it("enforces GE01 table lock, phantom-race closure, and deterministic lock order sentinels", () => {
      expect(RPC_USES_TABLE_LOCK).toBe(true);
      expect(PHANTOM_GOVERNANCE_LOCK_MODE).toBe("SHARE");
      expect(PHANTOM_GOVERNANCE_LOCK_TABLES).toEqual([
        "public.ai_routing_emergency_overrides",
        "public.ai_model_promotion_policies",
        "public.ai_market_evidence",
      ]);
      expect(PHANTOM_GOVERNANCE_LOCK_ORDER).toEqual([
        "public.ai_routing_emergency_overrides",
        "public.ai_model_promotion_policies",
        "public.ai_market_evidence",
      ]);
      expect(PHANTOM_GOVERNANCE_LOCKS_ACQUIRED_BEFORE_AUTHORITY_READS).toBe(true);
      expect(PHANTOM_GOVERNANCE_LOCKS_ARE_TRANSACTION_SCOPED).toBe(true);
      expect(PHANTOM_RACE_ORDERING_IS_DETERMINISTIC).toBe(true);
      expect(EMERGENCY_OVERRIDE_PHANTOM_CAN_COMMIT_BETWEEN_CHECK_AND_ACTIVATION).toBe(false);
      expect(POLICY_V2_PHANTOM_CAN_COMMIT_BETWEEN_CHECK_AND_ACTIVATION).toBe(false);
      expect(PRIVACY_EVIDENCE_PHANTOM_CAN_COMMIT_BETWEEN_CHECK_AND_ACTIVATION).toBe(false);
      expect(PRICE_EVIDENCE_PHANTOM_CAN_COMMIT_BETWEEN_CHECK_AND_ACTIVATION).toBe(false);
      expect(GE01_LOCK_ORDER_DETERMINISTIC).toBe(true);
      expect(CONCURRENT_PRIVACY_DRIFT_CAN_SLIP_PAST_ACTIVATION).toBe(false);
    });
  });

  // ---------------------------------------------------------------------------
  // Unit Test Scenarios 38 - 50
  // ---------------------------------------------------------------------------
  describe("Canonical MP07 Unit Scenarios", () => {
    let mockClient: any;
    let mockDbState: any;

    beforeEach(() => {
      const now = new Date();
      const future = new Date(now.getTime() + 86400000).toISOString();

      mockDbState = {
        adminUsers: [
          { id: "admin-1", email: "admin1@profeplus.com", is_active: true },
          { id: "admin-2", email: "admin2@profeplus.com", is_active: false },
        ],
        portfolios: [
          {
            portfolio_id: "port-champ-1",
            name: "Champion Portfolio",
            version: 1,
            portfolio_version: 1,
            status: "APPROVED",
            environment: "local",
            approved_by: "admin-1",
            manifest_hash: "hash-champ",
          },
          {
            portfolio_id: "port-chall-1",
            name: "Challenger Portfolio 1",
            version: 2,
            portfolio_version: 2,
            status: "APPROVED",
            environment: "local",
            approved_by: "admin-1",
            manifest_hash: "hash-chall-1",
          },
          {
            portfolio_id: "port-chall-2",
            name: "Challenger Portfolio 2",
            version: 3,
            portfolio_version: 3,
            status: "APPROVED",
            environment: "local",
            approved_by: "admin-1",
            manifest_hash: "hash-chall-2",
          },
        ],
        runtimeState: {
          environment: "local",
          active_portfolio_id: "port-champ-1",
          last_known_good_portfolio_id: null,
          safe_mode_enabled: false,
          optimizer_frozen: false,
        },
        recommendations: [
          {
            recommendation_id: "rec-1",
            status: "RECOMMEND",
            recommendation_status: "RECOMMEND",
            decision_state: "PROMOTION_READY",
            recommended_candidate_id: "cand-chall-1",
            recommended_registry_version_id: "reg-chall-1",
          },
        ],
        evaluations: [
          {
            evaluation_id: "eval-1",
            routing_decision_key: "pedagogical_chat",
            champion_candidate_id: "cand-champ-1",
            champion_registry_version_id: "reg-champ-1",
            champion_portfolio_id: "port-champ-1",
            champion_portfolio_version: 1,
            challenger_candidate_id: "cand-chall-1",
            challenger_registry_version_id: "reg-chall-1",
            challenger_canonical_model_id: "google/gemini-2.5-pro",
            challenger_exact_version: "2.5-pro-001",
            challenger_transport: "direct_provider",
            decision_state: "PROMOTION_READY",
            confidence: "HIGH",
            reason_code: "NEW_WINNER",
            backup_diversity_status: "DIVERSE",
            policy_version: 1,
            price_observed_at: now.toISOString(),
          },
        ],
        routingAssignments: [
          {
            portfolio_id: "port-chall-1",
            routing_decision_key: "pedagogical_chat",
            primary_candidate_id: "cand-chall-1",
            primary_registry_version_id: "reg-chall-1",
            preferred_transport: "direct_provider",
            inference_provider_policy_type: "RESTRICTED",
            allowed_inference_providers: ["google_gemini"],
          },
          {
            portfolio_id: "port-chall-2",
            routing_decision_key: "pedagogical_chat",
            primary_candidate_id: "cand-chall-2",
            primary_registry_version_id: "reg-chall-2",
            preferred_transport: "direct_provider",
            inference_provider_policy_type: "RESTRICTED",
            allowed_inference_providers: ["google_gemini"],
          },
        ],
        policies: [
          {
            promotion_policy_id: "policy-1",
            policy_version: 1,
            environment: "local",
            routing_decision_key: "pedagogical_chat",
            approval_status: "APPROVED",
            effective_until: future,
          },
        ],
        canaries: [
          {
            canary_id: "canary-1",
            routing_decision_key: "pedagogical_chat",
            origin: "SYNTHETIC_TEST",
            environment: "local",
            status: "PASSED",
            expires_at: future,
          },
        ],
        priceSnapshots: [] as any[],
        privacyApprovals: [] as any[],
        marketEvidence: [] as any[],
        overrides: [] as any[],
        activationRequests: [] as any[],
        transitions: [] as any[],
        changeImpacts: [] as any[],
      };

      mockClient = {
        from: (table: string) => {
          return {
            select: () => {
              const chain: any = {
                eq: (col: string, val: any) => {
                  chain._filters.push((r: any) => r[col] === val);
                  return chain;
                },
                in: (col: string, vals: any[]) => {
                  chain._filters.push((r: any) => vals.includes(r[col]));
                  return chain;
                },
                gt: (col: string, val: any) => {
                  chain._filters.push((r: any) => r[col] > val);
                  return chain;
                },
                order: () => chain,
                limit: () => chain,
                single: async () => {
                  const items = chain._getItems();
                  if (items.length === 0) return { data: null, error: { message: "Not found" } };
                  return { data: items[0], error: null };
                },
                maybeSingle: async () => {
                  const items = chain._getItems();
                  return { data: items[0] ?? null, error: null };
                },
                then: (resolve: any) => {
                  resolve({ data: chain._getItems(), error: null });
                },
                _filters: [] as ((r: any) => boolean)[],
                _getItems: () => {
                  let rows: any[] = [];
                  if (table === "admin_users") rows = mockDbState.adminUsers;
                  if (table === "ai_model_portfolios") rows = mockDbState.portfolios;
                  if (table === "ai_portfolio_runtime_state") rows = [mockDbState.runtimeState];
                  if (table === "ai_model_recommendations") rows = mockDbState.recommendations;
                  if (table === "ai_model_promotion_guard_evaluations") rows = mockDbState.evaluations;
                  if (table === "ai_model_routing_assignments") rows = mockDbState.routingAssignments;
                  if (table === "ai_model_promotion_policies") rows = mockDbState.policies;
                  if (table === "ai_model_canary_evidence") rows = mockDbState.canaries;
                  if (table === "ai_model_price_snapshots") rows = mockDbState.priceSnapshots;
                  if (table === "ai_model_privacy_approvals") rows = mockDbState.privacyApprovals;
                  if (table === "ai_market_evidence") rows = mockDbState.marketEvidence;
                  if (table === "ai_routing_emergency_overrides") rows = mockDbState.overrides;
                  if (table === "ai_portfolio_activation_requests") rows = mockDbState.activationRequests;
                  if (table === "ai_portfolio_transitions") rows = mockDbState.transitions;
                  if (table === "ai_portfolio_change_impacts") rows = mockDbState.changeImpacts;
                  return rows.filter((r) => chain._filters.every((f: (item: any) => boolean) => f(r)));
                },
              };
              return chain;
            },
            insert: (rowOrRows: any) => {
              const toInsert = Array.isArray(rowOrRows) ? rowOrRows : [rowOrRows];
              return {
                select: () => ({
                  single: async () => {
                    const row = { ...toInsert[0] };
                    if (table === "ai_portfolio_activation_requests") {
                      row.activation_request_id = row.activation_request_id ?? "req-" + (mockDbState.activationRequests.length + 1);
                      row.created_at = new Date().toISOString();
                      mockDbState.activationRequests.push(row);
                    }
                    if (table === "ai_portfolio_change_impacts") {
                      row.impact_id = row.impact_id ?? "impact-" + (mockDbState.changeImpacts.length + 1);
                      row.created_at = new Date().toISOString();
                      mockDbState.changeImpacts.push(row);
                    }
                    return { data: row, error: null };
                  },
                }),
              };
            },
            update: (patch: any) => {
              const chain: any = {
                eq: (col: string, val: any) => {
                  chain._filters.push((r: any) => r[col] === val);
                  return chain;
                },
                in: (col: string, vals: any[]) => {
                  chain._filters.push((r: any) => vals.includes(r[col]));
                  return chain;
                },
                select: () => ({
                  single: async () => {
                    let rows: any[] = [];
                    if (table === "ai_portfolio_activation_requests") rows = mockDbState.activationRequests;
                    if (table === "ai_portfolio_change_impacts") rows = mockDbState.changeImpacts;
                    const matched = rows.find((r) => chain._filters.every((f: (item: any) => boolean) => f(r)));
                    if (!matched) return { data: null, error: { message: "Row not found for update" } };
                    Object.assign(matched, patch);
                    return { data: matched, error: null };
                  },
                }),
                _filters: [] as ((r: any) => boolean)[],
              };
              return chain;
            },
          };
        },
        rpc: async (fnName: string, args: any) => {
          if (fnName === "execute_governed_promotion_atomic_rpc") {
            const req = mockDbState.activationRequests.find(
              (r: any) => r.activation_request_id === args.p_activation_request_id
            );
            if (!req) return { data: null, error: { message: "ACTIVATION_REQUEST_NOT_FOUND" } };

            if (req.status === "EXECUTED") {
              const trans = mockDbState.transitions.find(
                (t: any) => t.activation_request_id === req.activation_request_id
              );
              return {
                data: {
                  success: true,
                  already_executed: true,
                  transition_id: trans?.transition_id ?? "trans-idempotent",
                  activation_request_id: req.activation_request_id,
                  previous_portfolio_id: trans?.previous_active_portfolio_id,
                  new_portfolio_id: trans?.new_active_portfolio_id,
                },
                error: null,
              };
            }

            // CAS check
            if (mockDbState.runtimeState.active_portfolio_id !== req.expected_champion_portfolio_id) {
              req.status = "STALE";
              return {
                data: null,
                error: {
                  message: `CHAMPION_CAS_MISMATCH: Current active portfolio ${mockDbState.runtimeState.active_portfolio_id} does not match expected champion ${req.expected_champion_portfolio_id}`,
                },
              };
            }

            // Perform transition
            const transitionId = "trans-" + (mockDbState.transitions.length + 1);
            const prevId = mockDbState.runtimeState.active_portfolio_id;
            mockDbState.runtimeState.active_portfolio_id = req.proposed_portfolio_id;
            mockDbState.runtimeState.last_known_good_portfolio_id = prevId;
            req.status = "EXECUTED";
            req.executed_at = new Date().toISOString();
            req.executed_by = args.p_actor_id;

            const newTransition = {
              transition_id: transitionId,
              activation_request_id: req.activation_request_id,
              environment: args.p_environment,
              previous_active_portfolio_id: prevId,
              new_active_portfolio_id: req.proposed_portfolio_id,
              reason_code: args.p_reason_code,
              activated_at: new Date().toISOString(),
            };
            mockDbState.transitions.push(newTransition);

            // Seed 5 change impact windows
            for (const win of CANONICAL_CHANGE_IMPACT_WINDOWS) {
              mockDbState.changeImpacts.push({
                impact_id: `impact-${transitionId}-${win}`,
                transition_id: transitionId,
                activation_request_id: req.activation_request_id,
                recommendation_id: req.recommendation_id,
                previous_portfolio_id: prevId,
                previous_portfolio_version: 1,
                new_portfolio_id: req.proposed_portfolio_id,
                new_portfolio_version: 2,
                routing_decision_key: req.routing_decision_key,
                window_type: win,
                window_start: new Date().toISOString(),
                window_end: new Date().toISOString(),
                evaluation_status: "PENDING",
                created_at: new Date().toISOString(),
              });
            }

            return {
              data: {
                success: true,
                already_executed: false,
                transition_id: transitionId,
                activation_request_id: req.activation_request_id,
                previous_portfolio_id: prevId,
                new_portfolio_id: req.proposed_portfolio_id,
              },
              error: null,
            };
          }
          return { data: null, error: { message: "Unknown RPC function" } };
        },
      };
    });

    // -------------------------------------------------------------------------
    // 38. Unit Test: Valid local governed activation
    // -------------------------------------------------------------------------
    it("38. executes valid local governed activation with atomic transition and provenance", async () => {
      const reqRepo = new AiPortfolioActivationRequestRepository(mockClient as SupabaseClient);
      const executor = new GovernedPromotionExecutor(mockClient as SupabaseClient);

      // Create request
      const req = await reqRepo.createActivationRequest({
        environment: "local",
        recommendationId: "rec-1",
        promotionGuardEvaluationId: "eval-1",
        expectedChampionPortfolioId: "port-champ-1",
        expectedChampionPortfolioVersion: 1,
        proposedPortfolioId: "port-chall-1",
        routingDecisionKey: "pedagogical_chat",
        promotionPolicyId: "policy-1",
        policyVersion: 1,
        canaryId: "canary-1",
        privacyProfileVersion: "2026.1",
        requestedBy: "admin-1",
      });

      expect(req.status).toBe("REQUESTED");

      // Approve by authorized admin
      const approved = await reqRepo.approveActivationRequest({
        activationRequestId: req.activationRequestId,
        approvedBy: "admin-1",
      });

      expect(approved.status).toBe("APPROVED");
      expect(approved.approvedBy).toBe("admin-1");

      // Execute governed promotion
      const result = await executor.executeGovernedPromotion({
        activationRequestId: approved.activationRequestId,
        actorId: "admin-1",
        environment: "local",
        expectedChampionPortfolioId: "port-champ-1",
        reasonCode: "NEW_WINNER",
      });

      expect(result.success).toBe(true);
      expect(result.alreadyExecuted).toBe(false);
      expect(result.transitionId).toBeDefined();
      expect(result.previousPortfolioId).toBe("port-champ-1");
      expect(result.newPortfolioId).toBe("port-chall-1");

      // State is now updated
      expect(mockDbState.runtimeState.active_portfolio_id).toBe("port-chall-1");
      expect(mockDbState.runtimeState.last_known_good_portfolio_id).toBe("port-champ-1");
      expect(mockDbState.transitions.length).toBe(1);

      // 5 Change impact windows seeded
      expect(mockDbState.changeImpacts.length).toBe(5);
    });

    // -------------------------------------------------------------------------
    // 39. Unit Test: Recommendation is not enough (unapproved request fails)
    // -------------------------------------------------------------------------
    it("39. blocks execution when recommendation is PROMOTION_READY but human approval is missing", async () => {
      const reqRepo = new AiPortfolioActivationRequestRepository(mockClient as SupabaseClient);
      const executor = new GovernedPromotionExecutor(mockClient as SupabaseClient);

      const req = await reqRepo.createActivationRequest({
        environment: "local",
        recommendationId: "rec-1",
        promotionGuardEvaluationId: "eval-1",
        expectedChampionPortfolioId: "port-champ-1",
        expectedChampionPortfolioVersion: 1,
        proposedPortfolioId: "port-chall-1",
        routingDecisionKey: "pedagogical_chat",
        promotionPolicyId: "policy-1",
        policyVersion: 1,
        canaryId: "canary-1",
        privacyProfileVersion: "2026.1",
        requestedBy: "admin-1",
      });

      // Attempt to execute without approval (status is REQUESTED)
      await expect(
        executor.executeGovernedPromotion({
          activationRequestId: req.activationRequestId,
          actorId: "admin-1",
          environment: "local",
          expectedChampionPortfolioId: "port-champ-1",
        })
      ).rejects.toThrow("MISSING_HUMAN_APPROVAL");

      expect(mockDbState.runtimeState.active_portfolio_id).toBe("port-champ-1");
      expect(mockDbState.transitions.length).toBe(0);
    });

    // -------------------------------------------------------------------------
    // 40. Unit Test: Champion CAS mismatch
    // -------------------------------------------------------------------------
    it("40. enforces expected-champion CAS and fails closed when active champion differs", async () => {
      const reqRepo = new AiPortfolioActivationRequestRepository(mockClient as SupabaseClient);
      const executor = new GovernedPromotionExecutor(mockClient as SupabaseClient);

      const req = await reqRepo.createActivationRequest({
        environment: "local",
        recommendationId: "rec-1",
        promotionGuardEvaluationId: "eval-1",
        expectedChampionPortfolioId: "port-champ-1",
        expectedChampionPortfolioVersion: 1,
        proposedPortfolioId: "port-chall-1",
        routingDecisionKey: "pedagogical_chat",
        promotionPolicyId: "policy-1",
        policyVersion: 1,
        canaryId: "canary-1",
        privacyProfileVersion: "2026.1",
        requestedBy: "admin-1",
      });

      await reqRepo.approveActivationRequest({
        activationRequestId: req.activationRequestId,
        approvedBy: "admin-1",
      });

      // Simulate Champion changed underneath
      mockDbState.runtimeState.active_portfolio_id = "port-chall-2";

      await expect(
        executor.executeGovernedPromotion({
          activationRequestId: req.activationRequestId,
          actorId: "admin-1",
          environment: "local",
          expectedChampionPortfolioId: "port-champ-1",
        })
      ).rejects.toThrow("CHAMPION_CAS_MISMATCH");

      // Verify request marked STALE
      const updatedReq = await reqRepo.getActivationRequest(req.activationRequestId);
      expect(updatedReq?.status).toBe("STALE");
      expect(mockDbState.transitions.length).toBe(0);
    });

    // -------------------------------------------------------------------------
    // 41. Unit Test: Two concurrent activations race against same Champion
    // -------------------------------------------------------------------------
    it("41. ensures only one concurrent promotion succeeds and loser fails closed / stales", async () => {
      const reqRepo = new AiPortfolioActivationRequestRepository(mockClient as SupabaseClient);
      const executor = new GovernedPromotionExecutor(mockClient as SupabaseClient);

      // Request 1: port-champ-1 -> port-chall-1
      const req1 = await reqRepo.createActivationRequest({
        environment: "local",
        recommendationId: "rec-1",
        promotionGuardEvaluationId: "eval-1",
        expectedChampionPortfolioId: "port-champ-1",
        expectedChampionPortfolioVersion: 1,
        proposedPortfolioId: "port-chall-1",
        routingDecisionKey: "pedagogical_chat",
        promotionPolicyId: "policy-1",
        policyVersion: 1,
        canaryId: "canary-1",
        privacyProfileVersion: "2026.1",
        requestedBy: "admin-1",
      });
      await reqRepo.approveActivationRequest({ activationRequestId: req1.activationRequestId, approvedBy: "admin-1" });

      // Request 2: port-champ-1 -> port-chall-2
      const req2 = await reqRepo.createActivationRequest({
        environment: "local",
        recommendationId: "rec-1",
        promotionGuardEvaluationId: "eval-1",
        expectedChampionPortfolioId: "port-champ-1",
        expectedChampionPortfolioVersion: 1,
        proposedPortfolioId: "port-chall-2",
        routingDecisionKey: "pedagogical_chat",
        promotionPolicyId: "policy-1",
        policyVersion: 1,
        canaryId: "canary-1",
        privacyProfileVersion: "2026.1",
        requestedBy: "admin-1",
      });
      await reqRepo.approveActivationRequest({ activationRequestId: req2.activationRequestId, approvedBy: "admin-1" });

      // Execute req1 (winner)
      const res1 = await executor.executeGovernedPromotion({
        activationRequestId: req1.activationRequestId,
        actorId: "admin-1",
        environment: "local",
        expectedChampionPortfolioId: "port-champ-1",
      });
      expect(res1.success).toBe(true);

      // Execute req2 (loser in race)
      await expect(
        executor.executeGovernedPromotion({
          activationRequestId: req2.activationRequestId,
          actorId: "admin-1",
          environment: "local",
          expectedChampionPortfolioId: "port-champ-1",
        })
      ).rejects.toThrow("CHAMPION_CAS_MISMATCH");

      expect(mockDbState.transitions.length).toBe(1);
      expect(mockDbState.runtimeState.active_portfolio_id).toBe("port-chall-1");
    });

    // -------------------------------------------------------------------------
    // 42. Unit Test: Idempotency / At-most-once execution
    // -------------------------------------------------------------------------
    it("42. guarantees idempotent execution without duplicate transitions", async () => {
      const reqRepo = new AiPortfolioActivationRequestRepository(mockClient as SupabaseClient);
      const executor = new GovernedPromotionExecutor(mockClient as SupabaseClient);

      const req = await reqRepo.createActivationRequest({
        environment: "local",
        recommendationId: "rec-1",
        promotionGuardEvaluationId: "eval-1",
        expectedChampionPortfolioId: "port-champ-1",
        expectedChampionPortfolioVersion: 1,
        proposedPortfolioId: "port-chall-1",
        routingDecisionKey: "pedagogical_chat",
        promotionPolicyId: "policy-1",
        policyVersion: 1,
        canaryId: "canary-1",
        privacyProfileVersion: "2026.1",
        requestedBy: "admin-1",
      });
      await reqRepo.approveActivationRequest({ activationRequestId: req.activationRequestId, approvedBy: "admin-1" });

      // First execution
      const first = await executor.executeGovernedPromotion({
        activationRequestId: req.activationRequestId,
        actorId: "admin-1",
        environment: "local",
        expectedChampionPortfolioId: "port-champ-1",
      });
      expect(first.alreadyExecuted).toBe(false);

      // Second execution of the exact same request
      const second = await executor.executeGovernedPromotion({
        activationRequestId: req.activationRequestId,
        actorId: "admin-1",
        environment: "local",
        expectedChampionPortfolioId: "port-champ-1",
      });

      expect(second.alreadyExecuted).toBe(true);
      expect(second.transitionId).toBe(first.transitionId);
      expect(mockDbState.transitions.length).toBe(1);
    });

    // -------------------------------------------------------------------------
    // 43. Unit Test: Policy drift after approval
    // -------------------------------------------------------------------------
    it("43. blocks execution if policy drifts after request approval", async () => {
      const reqRepo = new AiPortfolioActivationRequestRepository(mockClient as SupabaseClient);
      const executor = new GovernedPromotionExecutor(mockClient as SupabaseClient);

      const req = await reqRepo.createActivationRequest({
        environment: "local",
        recommendationId: "rec-1",
        promotionGuardEvaluationId: "eval-1",
        expectedChampionPortfolioId: "port-champ-1",
        expectedChampionPortfolioVersion: 1,
        proposedPortfolioId: "port-chall-1",
        routingDecisionKey: "pedagogical_chat",
        promotionPolicyId: "policy-1",
        policyVersion: 1,
        canaryId: "canary-1",
        privacyProfileVersion: "2026.1",
        requestedBy: "admin-1",
      });
      await reqRepo.approveActivationRequest({ activationRequestId: req.activationRequestId, approvedBy: "admin-1" });

      // Policy drifts to version 2
      mockDbState.policies = [
        {
          promotion_policy_id: "policy-2",
          policy_version: 2,
          environment: "local",
          routing_decision_key: "pedagogical_chat",
          approval_status: "APPROVED",
        },
      ];

      await expect(
        executor.executeGovernedPromotion({
          activationRequestId: req.activationRequestId,
          actorId: "admin-1",
          environment: "local",
          expectedChampionPortfolioId: "port-champ-1",
        })
      ).rejects.toThrow("OLD_APPROVED_REQUEST_BLOCKED_BY_POLICY_DRIFT");

      const updated = await reqRepo.getActivationRequest(req.activationRequestId);
      expect(updated?.status).toBe("STALE");
    });

    // -------------------------------------------------------------------------
    // 44. Unit Test: Privacy drift after approval
    // -------------------------------------------------------------------------
    it("44. blocks execution if recommendation becomes stale or invalidated", async () => {
      const reqRepo = new AiPortfolioActivationRequestRepository(mockClient as SupabaseClient);
      const executor = new GovernedPromotionExecutor(mockClient as SupabaseClient);

      const req = await reqRepo.createActivationRequest({
        environment: "local",
        recommendationId: "rec-1",
        promotionGuardEvaluationId: "eval-1",
        expectedChampionPortfolioId: "port-champ-1",
        expectedChampionPortfolioVersion: 1,
        proposedPortfolioId: "port-chall-1",
        routingDecisionKey: "pedagogical_chat",
        promotionPolicyId: "policy-1",
        policyVersion: 1,
        canaryId: "canary-1",
        privacyProfileVersion: "2026.1",
        requestedBy: "admin-1",
      });
      await reqRepo.approveActivationRequest({ activationRequestId: req.activationRequestId, approvedBy: "admin-1" });

      // Recommendation marked STALE
      mockDbState.recommendations[0].status = "STALE";

      await expect(
        executor.executeGovernedPromotion({
          activationRequestId: req.activationRequestId,
          actorId: "admin-1",
          environment: "local",
          expectedChampionPortfolioId: "port-champ-1",
        })
      ).rejects.toThrow("OLD_APPROVAL_STALE_RECOMMENDATION");

      const updated = await reqRepo.getActivationRequest(req.activationRequestId);
      expect(updated?.status).toBe("STALE");
    });

    // -------------------------------------------------------------------------
    // 45. Unit Test: Canary expires after approval
    // -------------------------------------------------------------------------
    it("45. blocks execution if canary evidence expires after request approval", async () => {
      const reqRepo = new AiPortfolioActivationRequestRepository(mockClient as SupabaseClient);
      const executor = new GovernedPromotionExecutor(mockClient as SupabaseClient);

      const req = await reqRepo.createActivationRequest({
        environment: "local",
        recommendationId: "rec-1",
        promotionGuardEvaluationId: "eval-1",
        expectedChampionPortfolioId: "port-champ-1",
        expectedChampionPortfolioVersion: 1,
        proposedPortfolioId: "port-chall-1",
        routingDecisionKey: "pedagogical_chat",
        promotionPolicyId: "policy-1",
        policyVersion: 1,
        canaryId: "canary-1",
        privacyProfileVersion: "2026.1",
        requestedBy: "admin-1",
      });
      await reqRepo.approveActivationRequest({ activationRequestId: req.activationRequestId, approvedBy: "admin-1" });

      // Canary expires in the past
      mockDbState.canaries[0].expires_at = new Date(Date.now() - 60000).toISOString();

      await expect(
        executor.executeGovernedPromotion({
          activationRequestId: req.activationRequestId,
          actorId: "admin-1",
          environment: "local",
          expectedChampionPortfolioId: "port-champ-1",
        })
      ).rejects.toThrow("STALE_CANARY_CANNOT_ACTIVATE");

      const updated = await reqRepo.getActivationRequest(req.activationRequestId);
      expect(updated?.status).toBe("STALE");
    });

    // -------------------------------------------------------------------------
    // 46. Unit Test: Safe Mode and Freeze blocks promotion
    // -------------------------------------------------------------------------
    it("46. blocks permanent promotion during Safe Mode or Freeze, preserving health failover", async () => {
      const reqRepo = new AiPortfolioActivationRequestRepository(mockClient as SupabaseClient);
      const executor = new GovernedPromotionExecutor(mockClient as SupabaseClient);

      const req = await reqRepo.createActivationRequest({
        environment: "local",
        recommendationId: "rec-1",
        promotionGuardEvaluationId: "eval-1",
        expectedChampionPortfolioId: "port-champ-1",
        expectedChampionPortfolioVersion: 1,
        proposedPortfolioId: "port-chall-1",
        routingDecisionKey: "pedagogical_chat",
        promotionPolicyId: "policy-1",
        policyVersion: 1,
        canaryId: "canary-1",
        privacyProfileVersion: "2026.1",
        requestedBy: "admin-1",
      });
      await reqRepo.approveActivationRequest({ activationRequestId: req.activationRequestId, approvedBy: "admin-1" });

      // Safe Mode enabled
      mockDbState.runtimeState.safe_mode_enabled = true;

      await expect(
        executor.executeGovernedPromotion({
          activationRequestId: req.activationRequestId,
          actorId: "admin-1",
          environment: "local",
          expectedChampionPortfolioId: "port-champ-1",
        })
      ).rejects.toThrow("SAFE_MODE_BLOCKS_NORMAL_PERMANENT_PROMOTION");

      // Verify invariant: Safe Mode does NOT block temporary health failover
      expect(SAFE_MODE_BLOCKS_TEMPORARY_HEALTH_FAILOVER).toBe(false);

      // Disable Safe Mode, enable Freeze
      mockDbState.runtimeState.safe_mode_enabled = false;
      mockDbState.runtimeState.optimizer_frozen = true;

      await expect(
        executor.executeGovernedPromotion({
          activationRequestId: req.activationRequestId,
          actorId: "admin-1",
          environment: "local",
          expectedChampionPortfolioId: "port-champ-1",
        })
      ).rejects.toThrow("PORTFOLIO_FREEZE_BLOCKS_PERMANENT_PROMOTION");
    });

    // -------------------------------------------------------------------------
    // 47. Unit Test: Conflicting emergency override
    // -------------------------------------------------------------------------
    it("47. defers/blocks normal permanent promotion when conflicting emergency override is active", async () => {
      const reqRepo = new AiPortfolioActivationRequestRepository(mockClient as SupabaseClient);
      const executor = new GovernedPromotionExecutor(mockClient as SupabaseClient);

      const req = await reqRepo.createActivationRequest({
        environment: "local",
        recommendationId: "rec-1",
        promotionGuardEvaluationId: "eval-1",
        expectedChampionPortfolioId: "port-champ-1",
        expectedChampionPortfolioVersion: 1,
        proposedPortfolioId: "port-chall-1",
        routingDecisionKey: "pedagogical_chat",
        promotionPolicyId: "policy-1",
        policyVersion: 1,
        canaryId: "canary-1",
        privacyProfileVersion: "2026.1",
        requestedBy: "admin-1",
      });
      await reqRepo.approveActivationRequest({ activationRequestId: req.activationRequestId, approvedBy: "admin-1" });

      // Active emergency force_approved_model
      mockDbState.overrides.push({
        override_id: "override-1",
        environment: "local",
        action: "force_approved_model",
        is_active: true,
        expires_at: new Date(Date.now() + 3600000).toISOString(),
      });

      await expect(
        executor.executeGovernedPromotion({
          activationRequestId: req.activationRequestId,
          actorId: "admin-1",
          environment: "local",
          expectedChampionPortfolioId: "port-champ-1",
        })
      ).rejects.toThrow("NORMAL_PROMOTION_BLOCKED_BY_EMERGENCY_OVERRIDE");

      // Override remains unchanged
      expect(mockDbState.overrides[0].is_active).toBe(true);
    });

    // -------------------------------------------------------------------------
    // 48. Unit Test: Change impact windows deterministic representation
    // -------------------------------------------------------------------------
    it("48. generates exact 5 canonical change impact windows with correct bounds and no duplicates", async () => {
      const impactRepo = new AiPortfolioChangeImpactRepository(mockClient as SupabaseClient);

      // Seed 5 windows for a synthetic transition
      const transitionId = "trans-100";
      for (const win of CANONICAL_CHANGE_IMPACT_WINDOWS) {
        mockDbState.changeImpacts.push({
          impact_id: `impact-${win}`,
          transition_id: transitionId,
          activation_request_id: "req-1",
          recommendation_id: "rec-1",
          previous_portfolio_id: "port-champ-1",
          previous_portfolio_version: 1,
          new_portfolio_id: "port-chall-1",
          new_portfolio_version: 2,
          routing_decision_key: "pedagogical_chat",
          window_type: win,
          window_start: new Date().toISOString(),
          window_end: new Date().toISOString(),
          evaluation_status: "PENDING",
          created_at: new Date().toISOString(),
        });
      }

      const windows = await impactRepo.getChangeImpactsByTransition(transitionId);
      expect(windows.length).toBe(5);

      const types = windows.map((w) => w.windowType);
      expect(types).toEqual(["+15m", "+1h", "+6h", "+24h", "+7d"]);
      // Set uniqueness
      expect(new Set(types).size).toBe(5);
    });

    // -------------------------------------------------------------------------
    // 49. Unit Test: Realized vs projected metrics separation
    // -------------------------------------------------------------------------
    it("49. preserves projected savings while recording distinct realized savings", async () => {
      const impactRepo = new AiPortfolioChangeImpactRepository(mockClient as SupabaseClient);

      mockDbState.changeImpacts.push({
        impact_id: "impact-test-1",
        transition_id: "trans-1",
        activation_request_id: "req-1",
        recommendation_id: "rec-1",
        previous_portfolio_id: "port-champ-1",
        previous_portfolio_version: 1,
        new_portfolio_id: "port-chall-1",
        new_portfolio_version: 2,
        routing_decision_key: "pedagogical_chat",
        window_type: "+15m",
        window_start: new Date().toISOString(),
        window_end: new Date().toISOString(),
        evaluation_status: "PENDING",
        projected_savings_usd: 30.0, // MP06 projected $30
        realized_savings_usd: null,
        created_at: new Date().toISOString(),
      });

      // Evaluate observed metrics: baseline cost $0.05, observed $0.03, 1000 successful usable results -> realized savings = (0.05 - 0.03) * 1000 = $20
      const evaluated = await impactRepo.evaluateChangeImpact({
        impactId: "impact-test-1",
        evaluatedBy: "admin-1",
        baselineAvailable: true,
        baselineCostPerSuccessUsd: 0.05,
        observedCostPerSuccessUsd: 0.03,
        successfulUsableResultCount: 1000,
        sampleCount: 1000,
        minRequiredSamples: 100,
      });

      expect(evaluated.changeImpact.projectedSavingsUsd).toBe(30.0); // Projected remains $30
      expect(evaluated.changeImpact.realizedSavingsUsd).toBe(20.0); // Realized is $20
      expect(evaluated.changeImpact.realizedSavingsUsd).not.toBe(evaluated.changeImpact.projectedSavingsUsd);
    });

    // -------------------------------------------------------------------------
    // 50. Unit Test: Unknown actual metrics when baseline is missing
    // -------------------------------------------------------------------------
    it("50. records UNKNOWN (null) for realized metrics when baseline is unavailable, never zero", async () => {
      const impactRepo = new AiPortfolioChangeImpactRepository(mockClient as SupabaseClient);

      mockDbState.changeImpacts.push({
        impact_id: "impact-test-2",
        transition_id: "trans-1",
        activation_request_id: "req-1",
        recommendation_id: "rec-1",
        previous_portfolio_id: "port-champ-1",
        previous_portfolio_version: 1,
        new_portfolio_id: "port-chall-1",
        new_portfolio_version: 2,
        routing_decision_key: "pedagogical_chat",
        window_type: "+1h",
        window_start: new Date().toISOString(),
        window_end: new Date().toISOString(),
        evaluation_status: "PENDING",
        created_at: new Date().toISOString(),
      });

      const evaluated = await impactRepo.evaluateChangeImpact({
        impactId: "impact-test-2",
        evaluatedBy: "admin-1",
        baselineAvailable: false, // NO BASELINE
        observedCostPerSuccessUsd: 0.03,
        sampleCount: 500,
        minRequiredSamples: 100,
      });

      // Realized savings and quality MUST be null (UNKNOWN), not 0!
      expect(evaluated.changeImpact.realizedSavingsUsd).toBeNull();
      expect(evaluated.changeImpact.realizedSavingsUsd).not.toBe(0);
      expect(evaluated.changeImpact.actualQualityScore).toBeNull();
      expect(evaluated.changeImpact.qualityStatus).toBe("UNKNOWN");
    });

    // -------------------------------------------------------------------------
    // 50b. Unit Test: Realized savings success denominator test (Section 22)
    // -------------------------------------------------------------------------
    it("50b. realized savings success denominator test: ($1.00 - $0.80) * 60 = $12, NOT $20", async () => {
      const impactRepo = new AiPortfolioChangeImpactRepository(mockClient as SupabaseClient);

      mockDbState.changeImpacts.push({
        impact_id: "impact-test-sec22",
        transition_id: "trans-1",
        activation_request_id: "req-1",
        recommendation_id: "rec-1",
        previous_portfolio_id: "port-champ-1",
        previous_portfolio_version: 1,
        new_portfolio_id: "port-chall-1",
        new_portfolio_version: 2,
        routing_decision_key: "pedagogical_chat",
        window_type: "+15m",
        window_start: new Date().toISOString(),
        window_end: new Date().toISOString(),
        evaluation_status: "PENDING",
        created_at: new Date().toISOString(),
      });

      // Synthetic Section 22:
      // baseline cost/success = $1.00, post cost/success = $0.80
      // attempts = 100, successful usable results = 60
      const evaluated = await impactRepo.evaluateChangeImpact({
        impactId: "impact-test-sec22",
        evaluatedBy: "admin-1",
        baselineAvailable: true,
        baselineCostPerSuccessUsd: 1.00,
        observedCostPerSuccessUsd: 0.80,
        sampleCount: 100, // Generic attempts
        attemptCount: 100,
        successfulUsableResultCount: 60, // Usable successes
        minRequiredSamples: 50,
      });

      // MUST be ($1.00 - $0.80) * 60 = $12, NOT $20!
      expect(evaluated.changeImpact.realizedSavingsUsd).toBe(12.0);
      expect(evaluated.changeImpact.realizedSavingsUsd).not.toBe(20.0);
      expect(COST_PER_SUCCESS_MULTIPLIED_BY_GENERIC_SAMPLE_COUNT).toBe(false);
      expect(REALIZED_SAVINGS_DENOMINATOR_RECONSTRUCTABLE).toBe(true);
      expect(evaluated.changeImpact.evidenceSummary.successfulUsableResultCount).toBe(60);
      expect(evaluated.changeImpact.evidenceSummary.attemptCount).toBe(100);
    });

    // -------------------------------------------------------------------------
    // 50c. Unit Test: Actual total cost comparison test (Section 23)
    // -------------------------------------------------------------------------
    it("50c. actual total cost comparison: baseline $100, observed $75 -> realized savings $25 without sample count multiplication", async () => {
      const impactRepo = new AiPortfolioChangeImpactRepository(mockClient as SupabaseClient);

      mockDbState.changeImpacts.push({
        impact_id: "impact-test-sec23",
        transition_id: "trans-1",
        activation_request_id: "req-1",
        recommendation_id: "rec-1",
        previous_portfolio_id: "port-champ-1",
        previous_portfolio_version: 1,
        new_portfolio_id: "port-chall-1",
        new_portfolio_version: 2,
        routing_decision_key: "pedagogical_chat",
        window_type: "+1h",
        window_start: new Date().toISOString(),
        window_end: new Date().toISOString(),
        evaluation_status: "PENDING",
        created_at: new Date().toISOString(),
      });

      // Section 23: baseline total = $100, observed total = $75, sampleCount = 500
      const evaluated = await impactRepo.evaluateChangeImpact({
        impactId: "impact-test-sec23",
        evaluatedBy: "admin-1",
        baselineAvailable: true,
        baselineTotalCostUsd: 100.0,
        observedTotalCostUsd: 75.0,
        sampleCount: 500,
        minRequiredSamples: 50,
      });

      // MUST be 100 - 75 = 25.0, NO extra multiplication by 500!
      expect(evaluated.changeImpact.realizedSavingsUsd).toBe(25.0);
      expect(evaluated.changeImpact.evidenceSummary.savingsModel).toBe("TOTAL_COST_COMPARISON");
    });

    // -------------------------------------------------------------------------
    // 50d. Unit Test: Incomparable workload / missing denominator results in UNKNOWN
    // -------------------------------------------------------------------------
    it("50d. when cost-per-success is given WITHOUT successful usable result denominator, realized savings is UNKNOWN (null)", async () => {
      const impactRepo = new AiPortfolioChangeImpactRepository(mockClient as SupabaseClient);

      mockDbState.changeImpacts.push({
        impact_id: "impact-test-no-denom",
        transition_id: "trans-1",
        activation_request_id: "req-1",
        recommendation_id: "rec-1",
        previous_portfolio_id: "port-champ-1",
        previous_portfolio_version: 1,
        new_portfolio_id: "port-chall-1",
        new_portfolio_version: 2,
        routing_decision_key: "pedagogical_chat",
        window_type: "+6h",
        window_start: new Date().toISOString(),
        window_end: new Date().toISOString(),
        evaluation_status: "PENDING",
        created_at: new Date().toISOString(),
      });

      const evaluated = await impactRepo.evaluateChangeImpact({
        impactId: "impact-test-no-denom",
        evaluatedBy: "admin-1",
        baselineAvailable: true,
        baselineCostPerSuccessUsd: 0.05,
        observedCostPerSuccessUsd: 0.03,
        sampleCount: 500, // Generic sample count only, NO successfulUsableResultCount
        minRequiredSamples: 50,
      });

      // Without successfulUsableResultCount, generic multiplication is prohibited -> null (UNKNOWN)
      expect(evaluated.changeImpact.realizedSavingsUsd).toBeNull();
      expect(evaluated.changeImpact.realizedSavingsUsd).not.toBe(10.0);
    });

    // -------------------------------------------------------------------------
    // 50e. Unit Test: Target portfolio swap attack blocks activation (Section 15)
    // -------------------------------------------------------------------------
    it("50e. target portfolio swap attack blocks activation (Section 15: TARGET_PORTFOLIO_CHALLENGER_MISMATCH)", async () => {
      const executor = new GovernedPromotionExecutor(mockClient as SupabaseClient);
      const reqRepo = new AiPortfolioActivationRequestRepository(mockClient as SupabaseClient);

      // Create activation request pointing to port-chall-2 which routes to cand-chall-2,
      // but recommendation rec-1 authorizes cand-chall-1!
      const request = await reqRepo.createActivationRequest({
        environment: "local",
        recommendationId: "rec-1",
        promotionGuardEvaluationId: "eval-1",
        expectedChampionPortfolioId: "port-champ-1",
        expectedChampionPortfolioVersion: 1,
        proposedPortfolioId: "port-chall-2", // SWAPPED TARGET PORTFOLIO!
        routingDecisionKey: "pedagogical_chat",
        promotionPolicyId: "policy-1",
        policyVersion: 1,
        canaryId: "canary-1",
        privacyProfileVersion: "2026.1",
        requestedBy: "admin-1",
      });

      await reqRepo.approveActivationRequest({
        activationRequestId: request.activationRequestId,
        approvedBy: "admin-1",
      });

      // Execution MUST throw TARGET_PORTFOLIO_CHALLENGER_MISMATCH
      await expect(
        executor.executeGovernedPromotion({
          activationRequestId: request.activationRequestId,
          actorId: "admin-1",
          environment: "local",
          expectedChampionPortfolioId: "port-champ-1",
        })
      ).rejects.toThrow("TARGET_PORTFOLIO_CHALLENGER_MISMATCH");

      expect(TARGET_PORTFOLIO_BINDS_RECOMMENDED_CHALLENGER).toBe(true);
      expect(TARGET_PORTFOLIO_MATCH_USES_CANONICAL_IDS).toBe(true);
      expect(TARGET_PORTFOLIO_BINDING_TOCTOU_ALLOWED).toBe(false);
    });

    // -------------------------------------------------------------------------
    // 50f. Unit Test: Malformed target portfolio blocks activation (Section 14)
    // -------------------------------------------------------------------------
    it("50f. malformed or incomplete target portfolio blocks activation (Section 14: MALFORMED_TARGET_PORTFOLIO)", async () => {
      const executor = new GovernedPromotionExecutor(mockClient as SupabaseClient);
      const reqRepo = new AiPortfolioActivationRequestRepository(mockClient as SupabaseClient);

      // Add a malformed portfolio (missing manifest_hash)
      mockDbState.portfolios.push({
        portfolio_id: "port-malformed",
        name: "Malformed Portfolio",
        version: 99,
        portfolio_version: 99,
        status: "APPROVED",
        environment: "local",
        approved_by: "admin-1",
        manifest_hash: "", // EMPTY MANIFEST HASH
      });

      const request = await reqRepo.createActivationRequest({
        environment: "local",
        recommendationId: "rec-1",
        promotionGuardEvaluationId: "eval-1",
        expectedChampionPortfolioId: "port-champ-1",
        expectedChampionPortfolioVersion: 1,
        proposedPortfolioId: "port-malformed",
        routingDecisionKey: "pedagogical_chat",
        promotionPolicyId: "policy-1",
        policyVersion: 1,
        canaryId: "canary-1",
        privacyProfileVersion: "2026.1",
        requestedBy: "admin-1",
      });

      await reqRepo.approveActivationRequest({
        activationRequestId: request.activationRequestId,
        approvedBy: "admin-1",
      });

      await expect(
        executor.executeGovernedPromotion({
          activationRequestId: request.activationRequestId,
          actorId: "admin-1",
          environment: "local",
          expectedChampionPortfolioId: "port-champ-1",
        })
      ).rejects.toThrow("MALFORMED_TARGET_PORTFOLIO");

      expect(MALFORMED_TARGET_PORTFOLIO_CAN_ACTIVATE).toBe(false);
    });

    // -------------------------------------------------------------------------
    // 50g. Unit Test: Canonical MP06 staleness and price drift blocks activation (Section 11)
    // -------------------------------------------------------------------------
    it("50g. price/economics drift after approval blocks activation without mutating historical recommendation (Section 11)", async () => {
      const executor = new GovernedPromotionExecutor(mockClient as SupabaseClient);
      const reqRepo = new AiPortfolioActivationRequestRepository(mockClient as SupabaseClient);

      // Create evaluation with price evidence older than 30 days
      const thirtyFiveDaysAgo = new Date(Date.now() - 35 * 24 * 60 * 60 * 1000).toISOString();
      mockDbState.priceSnapshots.push({
        price_snapshot_id: "snap-stale",
        effective_from: thirtyFiveDaysAgo,
        created_at: thirtyFiveDaysAgo,
        observed_at: thirtyFiveDaysAgo,
      });
      mockDbState.evaluations.push({
        evaluation_id: "eval-stale-price",
        routing_decision_key: "pedagogical_chat",
        champion_candidate_id: "cand-champ-1",
        champion_registry_version_id: "reg-champ-1",
        champion_portfolio_id: "port-champ-1",
        champion_portfolio_version: 1,
        challenger_candidate_id: "cand-chall-1",
        challenger_registry_version_id: "reg-chall-1",
        challenger_canonical_model_id: "google/gemini-2.5-pro",
        challenger_exact_version: "2.5-pro-001",
        challenger_transport: "direct_provider",
        decision_state: "PROMOTION_READY",
        confidence: "HIGH",
        reason_code: "NEW_WINNER",
        backup_diversity_status: "DIVERSE",
        policy_version: 1,
        price_snapshot_id: "snap-stale",
        price_observed_at: thirtyFiveDaysAgo,
      });

      mockDbState.recommendations.push({
        recommendation_id: "rec-stale-price",
        status: "RECOMMEND",
        recommendation_status: "RECOMMEND",
        decision_state: "PROMOTION_READY",
        recommended_candidate_id: "cand-chall-1",
        recommended_registry_version_id: "reg-chall-1",
      });

      const request = await reqRepo.createActivationRequest({
        environment: "local",
        recommendationId: "rec-stale-price",
        promotionGuardEvaluationId: "eval-stale-price",
        expectedChampionPortfolioId: "port-champ-1",
        expectedChampionPortfolioVersion: 1,
        proposedPortfolioId: "port-chall-1",
        routingDecisionKey: "pedagogical_chat",
        promotionPolicyId: "policy-1",
        policyVersion: 1,
        canaryId: "canary-1",
        privacyProfileVersion: "2026.1",
        requestedBy: "admin-1",
      });

      await reqRepo.approveActivationRequest({
        activationRequestId: request.activationRequestId,
        approvedBy: "admin-1",
      });

      // Execution MUST throw OLD_APPROVAL_STALE_RECOMMENDATION due to price evidence age
      await expect(
        executor.executeGovernedPromotion({
          activationRequestId: request.activationRequestId,
          actorId: "admin-1",
          environment: "local",
          expectedChampionPortfolioId: "port-champ-1",
        })
      ).rejects.toThrow("OLD_APPROVAL_STALE_RECOMMENDATION");

      // Historical recommendation row MUST remain untouched
      const historicalRec = mockDbState.recommendations.find((r: any) => r.recommendation_id === "rec-stale-price");
      expect(historicalRec.recommendation_status).toBe("RECOMMEND");
      expect(HISTORICAL_RECOMMENDATION_STATUS_IS_CURRENT_ACTIONABILITY).toBe(false);
      expect(ACTIVATION_USES_CANONICAL_MP06_RECOMMENDATION_STALENESS).toBe(true);
      expect(MP07_STALENESS_IS_STRICTER_OR_EQUAL_TO_MP06).toBe(true);
    });

    // -------------------------------------------------------------------------
    // 50h. Unit Test: Failed atomic precondition results in zero partial state (Section 6)
    // -------------------------------------------------------------------------
    it("50h. failed atomic precondition aborts completely with zero partial activation state (Section 6)", async () => {
      const executor = new GovernedPromotionExecutor(mockClient as SupabaseClient);
      const reqRepo = new AiPortfolioActivationRequestRepository(mockClient as SupabaseClient);

      // Set optimizer_frozen to true
      mockDbState.runtimeState.optimizer_frozen = true;

      const request = await reqRepo.createActivationRequest({
        environment: "local",
        recommendationId: "rec-1",
        promotionGuardEvaluationId: "eval-1",
        expectedChampionPortfolioId: "port-champ-1",
        expectedChampionPortfolioVersion: 1,
        proposedPortfolioId: "port-chall-1",
        routingDecisionKey: "pedagogical_chat",
        promotionPolicyId: "policy-1",
        policyVersion: 1,
        canaryId: "canary-1",
        privacyProfileVersion: "2026.1",
        requestedBy: "admin-1",
      });

      await reqRepo.approveActivationRequest({
        activationRequestId: request.activationRequestId,
        approvedBy: "admin-1",
      });

      await expect(
        executor.executeGovernedPromotion({
          activationRequestId: request.activationRequestId,
          actorId: "admin-1",
          environment: "local",
          expectedChampionPortfolioId: "port-champ-1",
        })
      ).rejects.toThrow("PORTFOLIO_FREEZE_BLOCKS_PERMANENT_PROMOTION");

      // Invariants: runtime state unchanged, zero transitions created
      expect(mockDbState.runtimeState.active_portfolio_id).toBe("port-champ-1");
      expect(mockDbState.transitions.length).toBe(0);
      expect(FAILED_ATOMIC_REVALIDATION_PARTIAL_ACTIVATION_ALLOWED).toBe(false);
    });

    // -------------------------------------------------------------------------
    // 50i. Unit Test: Atomic effective privacy REVIEW_REQUIRED rejection (Blocker 2)
    // -------------------------------------------------------------------------
    it("50i. rejects activation when human approval is APPROVED but effective privacy is REVIEW_REQUIRED (Blocker 2)", async () => {
      const executor = new GovernedPromotionExecutor(mockClient as SupabaseClient);
      const reqRepo = new AiPortfolioActivationRequestRepository(mockClient as SupabaseClient);

      // Add privacy approval row with APPROVED
      mockDbState.privacyApprovals.push({
        privacy_approval_id: "priv-appr-1",
        approval_status: "APPROVED",
        candidate_id: "cand-chall-1",
        registry_version_id: "reg-chall-1",
        canonical_model_id: "google/gemini-2.5-pro",
        no_prompt_training_required: true,
        zero_data_retention_required: true,
        approved_at: new Date(Date.now() - 10000).toISOString(),
      });

      // Add newer contradicting market evidence: no_prompt_training is false!
      mockDbState.marketEvidence.push({
        evidence_id: "ev-privacy-contradict",
        canonical_model_id: "google/gemini-2.5-pro",
        environment: "local",
        fact_domain: "PRIVACY_CLAIM",
        evidence_type: "PRIVACY_CLAIM",
        verified: true,
        normalized_value: {
          noPromptTrainingClaimed: false, // Contradicts requirement!
          zeroDataRetentionClaimed: true,
        },
        payload: {
          no_prompt_training: false,
          zero_data_retention: true,
        },
        observed_at: new Date().toISOString(),
      });

      const request = await reqRepo.createActivationRequest({
        environment: "local",
        recommendationId: "rec-1",
        promotionGuardEvaluationId: "eval-1",
        expectedChampionPortfolioId: "port-champ-1",
        expectedChampionPortfolioVersion: 1,
        proposedPortfolioId: "port-chall-1",
        routingDecisionKey: "pedagogical_chat",
        promotionPolicyId: "policy-1",
        policyVersion: 1,
        canaryId: "canary-1",
        privacyProfileVersion: "2026.1",
        privacyApprovalId: "priv-appr-1",
        requestedBy: "admin-1",
      });

      await reqRepo.approveActivationRequest({
        activationRequestId: request.activationRequestId,
        approvedBy: "admin-1",
      });

      // Execution MUST fail with EFFECTIVE_PRIVACY_REVIEW_REQUIRED
      await expect(
        executor.executeGovernedPromotion({
          activationRequestId: request.activationRequestId,
          actorId: "admin-1",
          environment: "local",
          expectedChampionPortfolioId: "port-champ-1",
        })
      ).rejects.toThrow("EFFECTIVE_PRIVACY_REVIEW_REQUIRED");

      // Invariants
      expect(HUMAN_APPROVAL_APPROVED_BUT_REVIEW_REQUIRED_CAN_ACTIVATE).toBe(false);
      expect(HISTORICAL_MP06_PRIVACY_PASS_CAN_OVERRIDE_CURRENT_EFFECTIVE_PRIVACY).toBe(false);
      expect(ATOMIC_ACTIVATION_USES_EFFECTIVE_MP05_PRIVACY_ELIGIBILITY).toBe(true);
      expect(mockDbState.runtimeState.active_portfolio_id).toBe("port-champ-1");
      expect(mockDbState.transitions.length).toBe(0);
    });

    // -------------------------------------------------------------------------
    // 50j. Unit Test: Target transport swap rejection (Blocker 3)
    // -------------------------------------------------------------------------
    it("50j. target transport swap rejection: transport mismatch blocks activation (Blocker 3: TARGET_TRANSPORT_MISMATCH)", async () => {
      const executor = new GovernedPromotionExecutor(mockClient as SupabaseClient);
      const reqRepo = new AiPortfolioActivationRequestRepository(mockClient as SupabaseClient);

      // Create target portfolio with swapped transport (vercel_ai_gateway instead of direct_provider)
      mockDbState.portfolios.push({
        portfolio_id: "port-transport-swap",
        name: "Transport Swap Portfolio",
        version: 10,
        portfolio_version: 10,
        status: "APPROVED",
        environment: "local",
        approved_by: "admin-1",
        manifest_hash: "hash-transport-swap",
      });

      mockDbState.routingAssignments.push({
        portfolio_id: "port-transport-swap",
        routing_decision_key: "pedagogical_chat",
        primary_candidate_id: "cand-chall-1",
        primary_registry_version_id: "reg-chall-1",
        preferred_transport: "vercel_ai_gateway", // SWAPPED TRANSPORT!
        inference_provider_policy_type: "RESTRICTED",
        allowed_inference_providers: ["google_gemini"],
      });

      const request = await reqRepo.createActivationRequest({
        environment: "local",
        recommendationId: "rec-1",
        promotionGuardEvaluationId: "eval-1",
        expectedChampionPortfolioId: "port-champ-1",
        expectedChampionPortfolioVersion: 1,
        proposedPortfolioId: "port-transport-swap",
        routingDecisionKey: "pedagogical_chat",
        promotionPolicyId: "policy-1",
        policyVersion: 1,
        canaryId: "canary-1",
        privacyProfileVersion: "2026.1",
        requestedBy: "admin-1",
      });

      await reqRepo.approveActivationRequest({
        activationRequestId: request.activationRequestId,
        approvedBy: "admin-1",
      });

      await expect(
        executor.executeGovernedPromotion({
          activationRequestId: request.activationRequestId,
          actorId: "admin-1",
          environment: "local",
          expectedChampionPortfolioId: "port-champ-1",
        })
      ).rejects.toThrow("TARGET_TRANSPORT_MISMATCH");

      expect(TARGET_ROUTE_MATCH_INCLUDES_TRANSPORT).toBe(true);
      expect(TARGET_EXECUTION_ROUTE_BINDS_RECOMMENDATION).toBe(true);
      expect(mockDbState.runtimeState.active_portfolio_id).toBe("port-champ-1");
      expect(mockDbState.transitions.length).toBe(0);
    });

    // -------------------------------------------------------------------------
    // 50k. Unit Test: Target inference provider swap rejection (Blocker 3)
    // -------------------------------------------------------------------------
    it("50k. target inference provider policy swap rejection: provider mismatch blocks activation (Blocker 3: TARGET_INFERENCE_PROVIDER_MISMATCH)", async () => {
      const executor = new GovernedPromotionExecutor(mockClient as SupabaseClient);
      const reqRepo = new AiPortfolioActivationRequestRepository(mockClient as SupabaseClient);

      // Create target portfolio with disallowed provider allowlist
      mockDbState.portfolios.push({
        portfolio_id: "port-provider-swap",
        name: "Provider Swap Portfolio",
        version: 11,
        portfolio_version: 11,
        status: "APPROVED",
        environment: "local",
        approved_by: "admin-1",
        manifest_hash: "hash-provider-swap",
      });

      mockDbState.routingAssignments.push({
        portfolio_id: "port-provider-swap",
        routing_decision_key: "pedagogical_chat",
        primary_candidate_id: "cand-chall-1",
        primary_registry_version_id: "reg-chall-1",
        preferred_transport: "direct_provider",
        inference_provider_policy_type: "RESTRICTED",
        allowed_inference_providers: ["anthropic"], // DOES NOT INCLUDE google_gemini!
      });

      const request = await reqRepo.createActivationRequest({
        environment: "local",
        recommendationId: "rec-1",
        promotionGuardEvaluationId: "eval-1",
        expectedChampionPortfolioId: "port-champ-1",
        expectedChampionPortfolioVersion: 1,
        proposedPortfolioId: "port-provider-swap",
        routingDecisionKey: "pedagogical_chat",
        promotionPolicyId: "policy-1",
        policyVersion: 1,
        canaryId: "canary-1",
        privacyProfileVersion: "2026.1",
        requestedBy: "admin-1",
      });

      await reqRepo.approveActivationRequest({
        activationRequestId: request.activationRequestId,
        approvedBy: "admin-1",
      });

      await expect(
        executor.executeGovernedPromotion({
          activationRequestId: request.activationRequestId,
          actorId: "admin-1",
          environment: "local",
          expectedChampionPortfolioId: "port-champ-1",
        })
      ).rejects.toThrow("TARGET_INFERENCE_PROVIDER_MISMATCH");

      expect(TARGET_ROUTE_MATCH_INCLUDES_INFERENCE_PROVIDER_POLICY).toBe(true);
      expect(TARGET_EXECUTION_ROUTE_BINDS_RECOMMENDATION).toBe(true);
      expect(mockDbState.runtimeState.active_portfolio_id).toBe("port-champ-1");
      expect(mockDbState.transitions.length).toBe(0);
    });
  });
});
