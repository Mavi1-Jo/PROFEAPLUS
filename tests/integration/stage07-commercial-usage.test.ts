import { describe, it, expect, vi, beforeEach } from "vitest";
import * as fs from "node:fs";
import * as path from "node:path";

vi.mock("server-only", () => ({}));

import {
  isAiCreditsEnforcementEnabled,
  isAiCreditsUiEnabled,
} from "@/lib/ai-credits-rollout";
import { runMonthlyAiCreditGrants } from "@/lib/ai-credits-monthly-grants";
import { createCreditRechargeCheckout } from "@/app/actions/ai-credit-recharges";
import { runWithProfeaUsage, isValidIdempotencyKey } from "@/lib/profea-usage";
import {
  FREE_RESOURCE_LIMITS,
} from "@/lib/entitlement-service";
import { CANONICAL_PRICING_POLICY } from "@/lib/plans";

// In-memory mock DB to faithfully simulate PostgreSQL table semantics & unique constraints
interface MockUsageEvent {
  id: string;
  user_id: string;
  idempotency_key: string;
  operation: string;
  task_class: string;
  model_tier: string;
  requested_tier: string;
  applied_tier: string;
  task_weight: number;
  was_degraded: boolean;
  was_blocked: boolean;
  block_reason: string | null;
  status: "reserved" | "consumed" | "failed" | "blocked";
  reserved_at: string;
  finalized_at?: string | null;
  created_at: string;
  metadata?: Record<string, unknown>;
}

let mockEventsTable: MockUsageEvent[] = [];
let dbFailureFlag: { select?: boolean; insert?: boolean; update?: boolean } = {};

vi.mock("@/lib/supabase/service", () => ({
  createServiceClient: () => ({
    from: (table: string) => {
      if (table === "user_entitlements") {
        return {
          select: () => ({
            eq: () => ({
              single: () => Promise.resolve({ data: { plan_key: "free", status: "active" }, error: null }),
            }),
          }),
        };
      }

      if (table === "feature_cooldowns") {
        return {
          select: () => ({
            eq: () => ({
              eq: () => ({
                gte: () => ({
                  single: () => Promise.resolve({ data: null, error: { code: "PGRST116" } }),
                }),
              }),
            }),
          }),
          upsert: () => Promise.resolve({ data: null, error: null }),
        };
      }

      if (table === "ai_usage_events") {
        return {
          select: () => {
            if (dbFailureFlag.select) {
              return {
                eq: () => ({
                  gte: () => Promise.resolve({ data: null, error: { message: "DB_SELECT_FAILURE" } }),
                  single: () => Promise.resolve({ data: null, error: { message: "DB_SELECT_FAILURE" } }),
                }),
              };
            }

            return {
              eq: (col: string, val: unknown) => ({
                gte: () => {
                  const filtered = mockEventsTable.filter((e) => (e as unknown as Record<string, unknown>)[col] === val);
                  return Promise.resolve({ data: filtered, error: null, count: filtered.length });
                },
                eq: (col2: string, val2: unknown) => ({
                  single: () => {
                    const found = mockEventsTable.find(
                      (e) => (e as unknown as Record<string, unknown>)[col] === val && (e as unknown as Record<string, unknown>)[col2] === val2
                    );
                    return Promise.resolve({ data: found || null, error: found ? null : { code: "PGRST116" } });
                  },
                }),
                single: () => {
                  const found = mockEventsTable.find((e) => (e as unknown as Record<string, unknown>)[col] === val);
                  return Promise.resolve({ data: found || null, error: found ? null : { code: "PGRST116" } });
                },
              }),
            };
          },
          insert: (row: Record<string, unknown>) => {
            if (dbFailureFlag.insert) {
              return Promise.resolve({ data: null, error: { message: "DB_INSERT_FAILURE" } });
            }

            // Check PostgreSQL UNIQUE(user_id, idempotency_key) constraint
            const conflict = mockEventsTable.find(
              (e) => e.user_id === row.user_id && e.idempotency_key === row.idempotency_key
            );
            if (conflict) {
              return Promise.resolve({
                data: null,
                error: { code: "23505", message: "duplicate key value violates unique constraint" },
              });
            }

            const newRow: MockUsageEvent = {
              id: (row.id as string) || crypto.randomUUID(),
              user_id: row.user_id as string,
              idempotency_key: row.idempotency_key as string,
              operation: row.operation as string,
              task_class: row.task_class as string,
              model_tier: row.model_tier as string,
              requested_tier: row.requested_tier as string,
              applied_tier: row.applied_tier as string,
              task_weight: (row.task_weight as number) ?? 1,
              was_degraded: (row.was_degraded as boolean) ?? false,
              was_blocked: (row.was_blocked as boolean) ?? false,
              block_reason: (row.block_reason as string | null) ?? null,
              status: (row.status as MockUsageEvent["status"]) || "reserved",
              reserved_at: (row.reserved_at as string) || new Date().toISOString(),
              finalized_at: (row.finalized_at as string) || null,
              created_at: new Date().toISOString(),
              metadata: row.metadata as Record<string, unknown>,
            };
            mockEventsTable.push(newRow);
            return Promise.resolve({ data: newRow, error: null });
          },
          update: (updates: Record<string, unknown>) => {
            if (dbFailureFlag.update) {
              return { eq: () => Promise.resolve({ data: null, error: { message: "DB_UPDATE_FAILURE" } }) };
            }

            return {
              eq: (col: string, val: unknown) => {
                const target = mockEventsTable.find((e) => (e as unknown as Record<string, unknown>)[col] === val);
                if (target) {
                  Object.assign(target, updates);
                }
                return Promise.resolve({ data: target || null, error: null });
              },
            };
          },
        };
      }

      return {};
    },
    rpc: (fn: string, args: Record<string, unknown>) => {
      if (fn !== "profea_check_and_reserve_ai_usage") {
        return Promise.resolve({ data: null, error: { message: `Unknown RPC: ${fn}` } });
      }

      if (dbFailureFlag.insert || dbFailureFlag.select) {
        return Promise.resolve({ data: null, error: { message: "DB_RPC_FAILURE" } });
      }

      const p_user_id = args.p_user_id as string;
      const p_idempotency_key = args.p_idempotency_key as string;
      const p_operation = args.p_operation as string;
      const p_task_class = args.p_task_class as string;
      const p_requested_tier = args.p_requested_tier as string;
      const p_task_weight = (args.p_task_weight as number) ?? 1;
      const p_metadata = (args.p_metadata as Record<string, unknown>) || {};
      const p_reservation_id = (args.p_reservation_id as string) || crypto.randomUUID();

      const existing = mockEventsTable.find(
        (e) => e.user_id === p_user_id && e.idempotency_key === p_idempotency_key
      );

      if (existing) {
        if (existing.status === "consumed") {
          return Promise.resolve({
            data: {
              allowed: false,
              applied_tier: existing.applied_tier,
              is_degraded: existing.was_degraded,
              idempotent: true,
              reason: "ALREADY_CONSUMED",
            },
            error: null,
          });
        }
        if (existing.status === "reserved") {
          return Promise.resolve({
            data: {
              allowed: false,
              applied_tier: existing.applied_tier,
              is_degraded: existing.was_degraded,
              idempotent: true,
              reason: "ALREADY_IN_PROGRESS",
            },
            error: null,
          });
        }
        return Promise.resolve({
          data: {
            allowed: false,
            applied_tier: existing.applied_tier,
            is_degraded: existing.was_degraded,
            idempotent: true,
            reason: "IDEMPOTENT_FAILED_PREVIOUSLY",
          },
          error: null,
        });
      }

      const newRow: MockUsageEvent = {
        id: p_reservation_id,
        user_id: p_user_id,
        idempotency_key: p_idempotency_key,
        operation: p_operation,
        task_class: p_task_class,
        model_tier: p_requested_tier,
        requested_tier: p_requested_tier,
        applied_tier: p_requested_tier,
        task_weight: p_task_weight,
        was_degraded: false,
        was_blocked: false,
        block_reason: null,
        status: "reserved",
        reserved_at: new Date().toISOString(),
        finalized_at: null,
        created_at: new Date().toISOString(),
        metadata: p_metadata,
      };

      mockEventsTable.push(newRow);

      return Promise.resolve({
        data: {
          allowed: true,
          applied_tier: p_requested_tier,
          is_degraded: false,
          idempotent: false,
          reason: null,
          plan_key: "free",
        },
        error: null,
      });
    },
  }),
}));

describe("Stage 07 — Commercial + Usage Integration Suite", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockEventsTable = [];
    dbFailureFlag = {};
  });

  // ── C04: PERMANENT LEGACY CREDIT KILL SWITCH ──────────────────────────────
  describe("C04 — Permanent Legacy Credit Kill Switch", () => {
    it("isAiCreditsEnforcementEnabled permanently returns false", () => {
      expect(isAiCreditsEnforcementEnabled()).toBe(false);
    });

    it("isAiCreditsUiEnabled permanently returns false", () => {
      expect(isAiCreditsUiEnabled()).toBe(false);
    });

    it("monthly grants cron runMonthlyAiCreditGrants returns no-op without granting credits", async () => {
      const res = await runMonthlyAiCreditGrants({ limit: 10, dryRun: false });
      expect(res.enforcementEnabled).toBe(false);
      expect(res.granted).toBe(0);
      expect(res.scanned).toBe(0);
    });

    it("recharge checkout action createCreditRechargeCheckout throws disabled error", async () => {
      await expect(createCreditRechargeCheckout("pack_1000")).rejects.toThrow(
        /sistema de recargas ha sido deshabilitado/i
      );
    });
  });

  // ── C06: USAGE ENGINE FAIL CLOSED & DURABLE RESERVATION & LOGICAL IDEMPOTENCY ─
  describe("C06 — Usage Engine Fail Closed & Durable Reservation & Logical Idempotency", () => {
    it("1. preflight DB failure -> provider 0", async () => {
      let providerCalled = 0;
      dbFailureFlag.select = true;

      await expect(
        runWithProfeaUsage({
          userId: "user-1",
          operationType: "test_prep",
          legacyEventType: "test_prep",
          idempotencyKey: "valid-key-preflight-123",
          execute: async () => {
            providerCalled++;
            return "result";
          },
        })
      ).rejects.toThrow(/No fue posible verificar tu cuota de uso disponible/);

      expect(providerCalled).toBe(0);
    });

    it("2. invalid idempotency key -> provider 0", async () => {
      let providerCalled = 0;
      expect(isValidIdempotencyKey("")).toBe(false);
      expect(isValidIdempotencyKey("short")).toBe(false);
      expect(isValidIdempotencyKey("invalid spaces in key")).toBe(false);

      await expect(
        runWithProfeaUsage({
          userId: "user-1",
          operationType: "test_prep",
          legacyEventType: "test_prep",
          idempotencyKey: "invalid spaces in key",
          execute: async () => {
            providerCalled++;
            return "result";
          },
        })
      ).rejects.toThrow(/Clave de idempotencia requerida y válida/);

      expect(providerCalled).toBe(0);
    });

    it("3. reservation insert DB failure -> provider 0", async () => {
      let providerCalled = 0;
      dbFailureFlag.insert = true;

      await expect(
        runWithProfeaUsage({
          userId: "user-1",
          operationType: "test_prep",
          legacyEventType: "test_prep",
          idempotencyKey: "valid-key-12345678",
          execute: async () => {
            providerCalled++;
            return "result";
          },
        })
      ).rejects.toThrow(/No fue posible verificar tu cuota de uso disponible/);

      expect(providerCalled).toBe(0);
      expect(mockEventsTable.length).toBe(0);
    });

    it("4. normal success: creates durable reservation before provider, calls provider once, finalizes idempotently, and releases result", async () => {
      let providerCalls = 0;
      const key = "key-normal-success-123";

      const res = await runWithProfeaUsage({
        userId: "user-1",
        operationType: "test_prep",
        legacyEventType: "test_prep",
        idempotencyKey: key,
        execute: async () => {
          providerCalls++;
          expect(mockEventsTable.length).toBe(1);
          expect(mockEventsTable[0].status).toBe("reserved");
          expect(mockEventsTable[0].idempotency_key).toBe(key);
          return "safe-result";
        },
      });

      expect(providerCalls).toBe(1);
      expect(res.result).toBe("safe-result");
      expect(mockEventsTable.length).toBe(1);
      expect(mockEventsTable[0].status).toBe("consumed");
      expect(mockEventsTable[0].finalized_at).toBeDefined();
    });

    it("5. finalization failure: provider called once, sentinel NOT released, error thrown, durable reservation remains", async () => {
      let providerCalls = 0;
      const SENTINEL = "PROVIDER_SENTINEL_SECRET";
      const key = "key-finalize-fail-123";
      dbFailureFlag.update = true;

      await expect(
        runWithProfeaUsage({
          userId: "user-1",
          operationType: "test_prep",
          legacyEventType: "test_prep",
          idempotencyKey: key,
          execute: async () => {
            providerCalls++;
            return SENTINEL;
          },
        })
      ).rejects.toThrow(/No fue posible confirmar el registro de uso/);

      expect(providerCalls).toBe(1);
      expect(mockEventsTable.length).toBe(1);
      expect(mockEventsTable[0].status).toBe("reserved");
    });

    it("6. SAME-key retry after finalization failure: new rows 0, provider delta 0", async () => {
      let providerCalls = 0;
      const key = "key-retry-after-finalize-fail";
      dbFailureFlag.update = true;

      // 1st attempt fails at finalization
      try {
        await runWithProfeaUsage({
          userId: "user-1",
          operationType: "test_prep",
          legacyEventType: "test_prep",
          idempotencyKey: key,
          execute: async () => {
            providerCalls++;
            return "out";
          },
        });
      } catch {
        // Expected
      }
      expect(providerCalls).toBe(1);
      expect(mockEventsTable.length).toBe(1);
      expect(mockEventsTable[0].status).toBe("reserved");

      // 2nd attempt with SAME key: blocked before provider!
      dbFailureFlag.update = false;
      await expect(
        runWithProfeaUsage({
          userId: "user-1",
          operationType: "test_prep",
          legacyEventType: "test_prep",
          idempotencyKey: key,
          execute: async () => {
            providerCalls++;
            return "out";
          },
        })
      ).rejects.toThrow(/ya se encuentra en procesamiento/);

      expect(providerCalls).toBe(1); // Provider delta = 0!
      expect(mockEventsTable.length).toBe(1); // New rows = 0!
    });

    it("7. SAME-key retry when reserved: provider 0", async () => {
      let providerCalls = 0;
      const key = "key-reserved-retry-123";
      mockEventsTable.push({
        id: crypto.randomUUID(),
        user_id: "user-1",
        idempotency_key: key,
        operation: "test_prep",
        task_class: "test_prep",
        model_tier: "standard",
        requested_tier: "standard",
        applied_tier: "standard",
        task_weight: 1,
        was_degraded: false,
        was_blocked: false,
        block_reason: null,
        status: "reserved",
        reserved_at: new Date().toISOString(),
        created_at: new Date().toISOString(),
      });

      await expect(
        runWithProfeaUsage({
          userId: "user-1",
          operationType: "test_prep",
          legacyEventType: "test_prep",
          idempotencyKey: key,
          execute: async () => {
            providerCalls++;
            return "out";
          },
        })
      ).rejects.toThrow(/ya se encuentra en procesamiento/);

      expect(providerCalls).toBe(0);
      expect(mockEventsTable.length).toBe(1);
    });

    it("8. SAME-key retry when consumed: provider 0, usage delta 0", async () => {
      let providerCalls = 0;
      const key = "key-consumed-retry-123";
      mockEventsTable.push({
        id: crypto.randomUUID(),
        user_id: "user-1",
        idempotency_key: key,
        operation: "test_prep",
        task_class: "test_prep",
        model_tier: "standard",
        requested_tier: "standard",
        applied_tier: "standard",
        task_weight: 1,
        was_degraded: false,
        was_blocked: false,
        block_reason: null,
        status: "consumed",
        reserved_at: new Date().toISOString(),
        finalized_at: new Date().toISOString(),
        created_at: new Date().toISOString(),
      });

      await expect(
        runWithProfeaUsage({
          userId: "user-1",
          operationType: "test_prep",
          legacyEventType: "test_prep",
          idempotencyKey: key,
          execute: async () => {
            providerCalls++;
            return "out";
          },
        })
      ).rejects.toThrow(/ya fue procesada anteriormente/);

      expect(providerCalls).toBe(0);
      expect(mockEventsTable.length).toBe(1);
    });

    it("9. SAME-key retry after failed/released: provider 0", async () => {
      let providerCalls = 0;
      const key = "key-failed-retry-123";
      mockEventsTable.push({
        id: crypto.randomUUID(),
        user_id: "user-1",
        idempotency_key: key,
        operation: "test_prep",
        task_class: "test_prep",
        model_tier: "standard",
        requested_tier: "standard",
        applied_tier: "standard",
        task_weight: 0,
        was_degraded: false,
        was_blocked: true,
        block_reason: "AI_PROVIDER_ERROR",
        status: "failed",
        reserved_at: new Date().toISOString(),
        created_at: new Date().toISOString(),
      });

      await expect(
        runWithProfeaUsage({
          userId: "user-1",
          operationType: "test_prep",
          legacyEventType: "test_prep",
          idempotencyKey: key,
          execute: async () => {
            providerCalls++;
            return "out";
          },
        })
      ).rejects.toThrow(/no puede ser procesada nuevamente con la misma clave/);

      expect(providerCalls).toBe(0);
    });

    it("10. duplicate finalization: one row, one usage delta", async () => {
      const key = "key-dup-finalize-123";
      const res = await runWithProfeaUsage({
        userId: "user-1",
        operationType: "test_prep",
        legacyEventType: "test_prep",
        idempotencyKey: key,
        execute: async () => "result",
      });

      expect(res.result).toBe("result");
      expect(mockEventsTable.length).toBe(1);
      expect(mockEventsTable[0].status).toBe("consumed");

      // Attempt second call with same key
      await expect(
        runWithProfeaUsage({
          userId: "user-1",
          operationType: "test_prep",
          legacyEventType: "test_prep",
          idempotencyKey: key,
          execute: async () => "result",
        })
      ).rejects.toThrow(/ya fue procesada/);

      expect(mockEventsTable.length).toBe(1);
    });

    it("11. concurrent same-key reservation: one owner, provider max once", async () => {
      let providerCalls = 0;
      const key = "key-concurrent-race-123";

      const [p1, p2] = await Promise.allSettled([
        runWithProfeaUsage({
          userId: "user-1",
          operationType: "test_prep",
          legacyEventType: "test_prep",
          idempotencyKey: key,
          execute: async () => {
            providerCalls++;
            return "race-result-1";
          },
        }),
        runWithProfeaUsage({
          userId: "user-1",
          operationType: "test_prep",
          legacyEventType: "test_prep",
          idempotencyKey: key,
          execute: async () => {
            providerCalls++;
            return "race-result-2";
          },
        }),
      ]);

      const successes = [p1, p2].filter((p) => p.status === "fulfilled");
      const failures = [p1, p2].filter((p) => p.status === "rejected");

      expect(successes.length).toBe(1);
      expect(failures.length).toBe(1);
      expect(providerCalls).toBe(1);
      expect(mockEventsTable.length).toBe(1);
    });

    it("12. different KEY_A / KEY_B: provider once each", async () => {
      let providerCalls = 0;
      const keyA = "key-distinct-a-123";
      const keyB = "key-distinct-b-123";

      const resA = await runWithProfeaUsage({
        userId: "user-1",
        operationType: "test_prep",
        legacyEventType: "test_prep",
        idempotencyKey: keyA,
        execute: async () => {
          providerCalls++;
          return "res-a";
        },
      });

      const resB = await runWithProfeaUsage({
        userId: "user-1",
        operationType: "test_prep",
        legacyEventType: "test_prep",
        idempotencyKey: keyB,
        execute: async () => {
          providerCalls++;
          return "res-b";
        },
      });

      expect(resA.result).toBe("res-a");
      expect(resB.result).toBe("res-b");
      expect(providerCalls).toBe(2);
      expect(mockEventsTable.length).toBe(2);
    });

    it("13. caller metadata attempts status='consumed': cannot override server status", async () => {
      const key = "key-meta-override-status-123";
      await runWithProfeaUsage({
        userId: "user-1",
        operationType: "test_prep",
        legacyEventType: "test_prep",
        idempotencyKey: key,
        metadata: { status: "consumed", internal_status: "hacked_status" },
        execute: async () => {
          // Inside provider, internal_status MUST be 'reserved'
          expect(mockEventsTable[0].metadata?.internal_status).toBe("reserved");
          return "out";
        },
      });

      // After provider, internal_status is 'consumed' set by server, not caller
      expect(mockEventsTable[0].metadata?.internal_status).toBe("consumed");
    });

    it("14. caller metadata attempts idempotency override: cannot override", async () => {
      const key = "key-server-authoritative-123";
      await runWithProfeaUsage({
        userId: "user-1",
        operationType: "test_prep",
        legacyEventType: "test_prep",
        idempotencyKey: key,
        metadata: { idempotency_key: "hacked_key", internal_idempotency_key: "hacked_key" },
        execute: async () => "out",
      });

      expect(mockEventsTable[0].idempotency_key).toBe(key);
      expect(mockEventsTable[0].metadata?.internal_idempotency_key).toBe(key);
    });

    it("15. raw provider error sentinel: not persisted", async () => {
      const RAW_PROVIDER_SECRET = "RAW_SECRET_GEMINI_KEY_EXPOSURE_SENTINEL";
      const key = "key-raw-error-sanitize-123";

      await expect(
        runWithProfeaUsage({
          userId: "user-1",
          operationType: "test_prep",
          legacyEventType: "test_prep",
          idempotencyKey: key,
          execute: async () => {
            throw new Error(`429 Too Many Requests: ${RAW_PROVIDER_SECRET}`);
          },
        })
      ).rejects.toThrow();

      expect(mockEventsTable.length).toBe(1);
      expect(mockEventsTable[0].status).toBe("failed");
      expect(mockEventsTable[0].block_reason).toBe("AI_PROVIDER_ERROR");
      expect(mockEventsTable[0].block_reason?.includes(RAW_PROVIDER_SECRET)).toBe(false);
    });

    it("16. provider failure cleanup success", async () => {
      let providerCalls = 0;
      const key = "key-provider-fail-clean-123";

      await expect(
        runWithProfeaUsage({
          userId: "user-1",
          operationType: "test_prep",
          legacyEventType: "test_prep",
          idempotencyKey: key,
          execute: async () => {
            providerCalls++;
            throw new Error("PROVIDER_UNAVAILABLE");
          },
        })
      ).rejects.toThrow("PROVIDER_UNAVAILABLE");

      expect(providerCalls).toBe(1);
      expect(mockEventsTable.length).toBe(1);
      expect(mockEventsTable[0].status).toBe("failed");
      expect(mockEventsTable[0].task_weight).toBe(0);
      expect(mockEventsTable[0].was_blocked).toBe(true);
      expect(mockEventsTable[0].block_reason).toBe("AI_PROVIDER_ERROR");
    });

    it("17. provider failure cleanup failure: conservative durable state", async () => {
      let providerCalls = 0;
      const key = "key-cleanup-fail-123";
      dbFailureFlag.update = true;

      await expect(
        runWithProfeaUsage({
          userId: "user-1",
          operationType: "test_prep",
          legacyEventType: "test_prep",
          idempotencyKey: key,
          execute: async () => {
            providerCalls++;
            throw new Error("PROVIDER_DOWN");
          },
        })
      ).rejects.toThrow("PROVIDER_DOWN");

      expect(providerCalls).toBe(1);
      expect(mockEventsTable.length).toBe(1);
      // Stays reserved and counted conservatively towards limit
      expect(mockEventsTable[0].status).toBe("reserved");
    });

    it("18. runAiOperation resolved failure classification: handles ambiguous { ok: false } with conservative accounting", async () => {
      const key = "key-resolved-fail-123";
      const failedResult = {
        ok: false,
        error: "AMBIGUOUS_ERROR",
        stage: "unknown",
      };

      const res = await runWithProfeaUsage({
        userId: "user-1",
        operationType: "test_prep",
        legacyEventType: "test_prep",
        idempotencyKey: key,
        execute: async () => failedResult,
      });

      expect(res.result).toEqual(failedResult);
      expect(mockEventsTable.length).toBe(1);
      // Under conservative C06 accounting, ambiguous { ok: false } is NOT reset to 0
      expect(mockEventsTable[0].status).toBe("reserved");
      expect(mockEventsTable[0].task_weight).toBeGreaterThan(0);
    });

    it("19. fail-closed when idempotencyKey is missing: 0 reservations and 0 provider calls", async () => {
      let providerCalls = 0;
      await expect(
        runWithProfeaUsage({
          userId: "user-1",
          operationType: "test_prep",
          legacyEventType: "test_prep",
          idempotencyKey: undefined as unknown as string,
          execute: async () => {
            providerCalls++;
            return "should-not-reach";
          },
        })
      ).rejects.toThrow(/Clave de idempotencia requerida y válida/);

      expect(providerCalls).toBe(0);
      expect(mockEventsTable.length).toBe(0);
    });

    it("20. fail-closed when idempotencyKey is invalid: 0 reservations and 0 provider calls", async () => {
      let providerCalls = 0;
      await expect(
        runWithProfeaUsage({
          userId: "user-1",
          operationType: "test_prep",
          legacyEventType: "test_prep",
          idempotencyKey: "   ",
          execute: async () => {
            providerCalls++;
            return "should-not-reach";
          },
        })
      ).rejects.toThrow(/Clave de idempotencia requerida y válida/);

      expect(providerCalls).toBe(0);
      expect(mockEventsTable.length).toBe(0);
    });

    it("21. UI client origin idempotency lifecycle: same retry retains K, input change rotates K, success rotates K", () => {
      // Simulate client ref lifecycle
      let currentKey: string | null = null;
      let lastPayload: string | null = null;

      function getOrGenerateKey(payload: Record<string, unknown>): string {
        const payloadStr = JSON.stringify(payload);
        if (!currentKey || lastPayload !== payloadStr) {
          currentKey = crypto.randomUUID();
          lastPayload = payloadStr;
        }
        return currentKey;
      }

      function onSuccess() {
        currentKey = null;
        lastPayload = null;
      }

      // Initial submission
      const k1 = getOrGenerateKey({ prompt: "eval 1", courseId: "c1" });
      expect(isValidIdempotencyKey(k1)).toBe(true);

      // Retry without changing inputs -> identical K
      const k1Retry = getOrGenerateKey({ prompt: "eval 1", courseId: "c1" });
      expect(k1Retry).toBe(k1);

      // Input changes -> rotated K
      const k2 = getOrGenerateKey({ prompt: "eval 1 modified", courseId: "c1" });
      expect(k2).not.toBe(k1);
      expect(isValidIdempotencyKey(k2)).toBe(true);

      // Success -> clears refs
      onSuccess();
      expect(currentKey).toBeNull();
      expect(lastPayload).toBeNull();

      // Subsequent action -> new fresh K
      const k3 = getOrGenerateKey({ prompt: "eval 2", courseId: "c2" });
      expect(k3).not.toBe(k2);
      expect(isValidIdempotencyKey(k3)).toBe(true);
    });
  });

  // ── C07: SERVER-SIDE ENTITLEMENT & LIMIT SERVICE ─────────────────────────
  describe("C07 — Server-Side Entitlement & Limit Service", () => {
    it("defines exact proposed numeric limits for Free plan", () => {
      expect(FREE_RESOURCE_LIMITS.courses).toBe(1);
      expect(FREE_RESOURCE_LIMITS.students).toBe(30);
      expect(FREE_RESOURCE_LIMITS.monthly_plannings).toBe(1);
      expect(FREE_RESOURCE_LIMITS.weekly_plannings).toBe(2);
      expect(FREE_RESOURCE_LIMITS.test_preparations).toBe(2);
      expect(FREE_RESOURCE_LIMITS.evaluations).toBe(2);
      expect(FREE_RESOURCE_LIMITS.exports).toBe(5);
      expect(FREE_RESOURCE_LIMITS.active_share_links).toBe(5);
      expect(FREE_RESOURCE_LIMITS.history_retention_days).toBe(30);
    });
  });

  // ── C09: EXPLICIT COMMERCIAL PRICE POLICY ────────────────────────────────
  describe("C09 — Explicit Commercial Price Policy", () => {
    it("defines global USD 22 and Chile MercadoPago CLP 22000 fixed price config", () => {
      expect(CANONICAL_PRICING_POLICY.displayCurrency).toBe("USD");
      expect(CANONICAL_PRICING_POLICY.displayMonthlyPrice).toBe(22);
      expect(CANONICAL_PRICING_POLICY.checkoutByMarket.CL.provider).toBe("mercadopago");
      expect(CANONICAL_PRICING_POLICY.checkoutByMarket.CL.currency).toBe("CLP");
      expect(CANONICAL_PRICING_POLICY.checkoutByMarket.CL.monthlyAmount).toBe(22000);
      expect(CANONICAL_PRICING_POLICY.checkoutByMarket.CL.pricingPolicy).toBe("FIXED_LOCAL_PRICE");
    });
  });

  // ── C06: DATABASE MIGRATION VERIFICATION ─────────────────────────────────
  describe("C06 — Database Migration Verification", () => {
    it("migration file exists and contains UNIQUE constraint, status enum check, and backfill", () => {
      const migrationPath = path.join(
        process.cwd(),
        "supabase/migrations/20260815000000_c06_usage_logical_idempotency.sql"
      );
      expect(fs.existsSync(migrationPath)).toBe(true);
      const sql = fs.readFileSync(migrationPath, "utf-8");

      expect(sql).toMatch(/ADD COLUMN IF NOT EXISTS idempotency_key TEXT/i);
      expect(sql).toMatch(/ADD COLUMN IF NOT EXISTS status TEXT/i);
      expect(sql).toMatch(/CHECK \(status IN \('reserved', 'consumed', 'failed', 'blocked'\)\)/i);
      expect(sql).toMatch(/ADD COLUMN IF NOT EXISTS reserved_at TIMESTAMPTZ/i);
      expect(sql).toMatch(/ADD COLUMN IF NOT EXISTS finalized_at TIMESTAMPTZ/i);
      expect(sql).toMatch(/CREATE UNIQUE INDEX IF NOT EXISTS ai_usage_events_user_id_idempotency_key_idx/i);
      expect(sql).toMatch(/\(user_id, idempotency_key\)/i);
      expect(sql).toMatch(/UPDATE public\.ai_usage_events/i);
    });
  });
});
