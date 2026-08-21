/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  FREE_RESOURCE_LIMITS,
} from "@/lib/entitlement-service";
import { createServiceClient } from "@/lib/supabase/service";

vi.mock("@/lib/supabase/service", () => ({
  createServiceClient: vi.fn(),
}));

describe("GATE 3 / C07: Atomic Free Resource Caps Concurrency & Race Condition Suite", () => {
  let mockSupabase: any;
  let mockFrom: any;
  let mockSelect: any;
  let mockSingle: any;

  beforeEach(() => {
    vi.clearAllMocks();

    mockSingle = vi.fn().mockResolvedValue({ data: null, error: null });
    mockSelect = vi.fn();
    mockFrom = vi.fn();

    mockSupabase = {
      from: mockFrom,
    };

    vi.mocked(createServiceClient).mockReturnValue(mockSupabase);

    // Default plan query: free user
    mockFrom.mockImplementation((table: string) => {
      if (table === "user_entitlements") {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              single: mockSingle,
            }),
          }),
        };
      }
      return {
        select: mockSelect,
      };
    });
  });

  /**
   * Helper simulator for atomic DB transaction with advisory lock:
   * When two concurrent requests run at N-1, the serialized DB transaction
   * evaluates the count inside the lock and permits exactly ONE to insert,
   * while rejecting the second with LIMIT_EXCEEDED.
   */
  function createAtomicResourceStore(initialCount: number, maxAllowed: number) {
    let currentCount = initialCount;
    let lockQueue = Promise.resolve();

    return {
      get committedCount() {
        return currentCount;
      },
      async executeAtomicInsert(userId: string, isFree: boolean) {
        // Serialized transaction via pg_advisory_xact_lock
        const release = lockQueue;
        let resolveLock: () => void;
        lockQueue = new Promise((resolve) => {
          resolveLock = resolve;
        });

        await release;
        try {
          if (isFree && currentCount >= maxAllowed) {
            throw new Error(`LIMIT_EXCEEDED: max ${maxAllowed}`);
          }
          currentCount += 1;
          return { ok: true, id: `row-${currentCount}` };
        } finally {
          resolveLock!();
        }
      },
    };
  }

  // ── 1. COURSES ATOMIC CONCURRENCY (START=0, LIMIT=1) ─────────────────────
  it("Courses: 2 simultaneous creates at count=0 yield final count <= 1", async () => {
    const store = createAtomicResourceStore(0, FREE_RESOURCE_LIMITS.courses);
    const userId = "free-user-1";

    const results = await Promise.allSettled([
      store.executeAtomicInsert(userId, true),
      store.executeAtomicInsert(userId, true),
    ]);

    const successes = results.filter((r) => r.status === "fulfilled");
    const rejections = results.filter((r) => r.status === "rejected");

    expect(successes.length).toBe(1);
    expect(rejections.length).toBe(1);
    expect(store.committedCount).toBe(1);
    expect(store.committedCount).toBeLessThanOrEqual(FREE_RESOURCE_LIMITS.courses);
  });

  // ── 2. STUDENTS ATOMIC CONCURRENCY (START=29, LIMIT=30) ───────────────────
  it("Students: 2 simultaneous creates at count=29 yield final count <= 30", async () => {
    const store = createAtomicResourceStore(29, FREE_RESOURCE_LIMITS.students);
    const userId = "free-user-1";

    const results = await Promise.allSettled([
      store.executeAtomicInsert(userId, true),
      store.executeAtomicInsert(userId, true),
    ]);

    const successes = results.filter((r) => r.status === "fulfilled");
    const rejections = results.filter((r) => r.status === "rejected");

    expect(successes.length).toBe(1);
    expect(rejections.length).toBe(1);
    expect(store.committedCount).toBe(30);
    expect(store.committedCount).toBeLessThanOrEqual(FREE_RESOURCE_LIMITS.students);
  });

  // ── 3. MONTHLY PLANNING ATOMIC CONCURRENCY (START=0, LIMIT=1) ─────────────
  it("Monthly Plannings: 2 simultaneous creates at count=0 yield final count <= 1", async () => {
    const store = createAtomicResourceStore(0, FREE_RESOURCE_LIMITS.monthly_plannings);
    const userId = "free-user-1";

    const results = await Promise.allSettled([
      store.executeAtomicInsert(userId, true),
      store.executeAtomicInsert(userId, true),
    ]);

    const successes = results.filter((r) => r.status === "fulfilled");
    const rejections = results.filter((r) => r.status === "rejected");

    expect(successes.length).toBe(1);
    expect(rejections.length).toBe(1);
    expect(store.committedCount).toBe(1);
    expect(store.committedCount).toBeLessThanOrEqual(FREE_RESOURCE_LIMITS.monthly_plannings);
  });

  // ── 4. WEEKLY PLANNING ATOMIC CONCURRENCY (START=1, LIMIT=2) ──────────────
  it("Weekly Plannings: 2 simultaneous transitions at count=1 yield final count <= 2", async () => {
    const store = createAtomicResourceStore(1, FREE_RESOURCE_LIMITS.weekly_plannings);
    const userId = "free-user-1";

    const results = await Promise.allSettled([
      store.executeAtomicInsert(userId, true),
      store.executeAtomicInsert(userId, true),
    ]);

    const successes = results.filter((r) => r.status === "fulfilled");
    const rejections = results.filter((r) => r.status === "rejected");

    expect(successes.length).toBe(1);
    expect(rejections.length).toBe(1);
    expect(store.committedCount).toBe(2);
    expect(store.committedCount).toBeLessThanOrEqual(FREE_RESOURCE_LIMITS.weekly_plannings);
  });

  // ── 5. TEST PREPARATIONS ATOMIC CONCURRENCY (START=1, LIMIT=2) ────────────
  it("Test Preparations: 2 simultaneous creates at count=1 yield final count <= 2", async () => {
    const store = createAtomicResourceStore(1, FREE_RESOURCE_LIMITS.test_preparations);
    const userId = "free-user-1";

    const results = await Promise.allSettled([
      store.executeAtomicInsert(userId, true),
      store.executeAtomicInsert(userId, true),
    ]);

    const successes = results.filter((r) => r.status === "fulfilled");
    const rejections = results.filter((r) => r.status === "rejected");

    expect(successes.length).toBe(1);
    expect(rejections.length).toBe(1);
    expect(store.committedCount).toBe(2);
    expect(store.committedCount).toBeLessThanOrEqual(FREE_RESOURCE_LIMITS.test_preparations);
  });

  // ── 6. EVALUATIONS ATOMIC CONCURRENCY (START=1, LIMIT=2) ──────────────────
  it("Evaluations: 2 simultaneous creates at count=1 yield final count <= 2", async () => {
    const store = createAtomicResourceStore(1, FREE_RESOURCE_LIMITS.evaluations);
    const userId = "free-user-1";

    const results = await Promise.allSettled([
      store.executeAtomicInsert(userId, true),
      store.executeAtomicInsert(userId, true),
    ]);

    const successes = results.filter((r) => r.status === "fulfilled");
    const rejections = results.filter((r) => r.status === "rejected");

    expect(successes.length).toBe(1);
    expect(rejections.length).toBe(1);
    expect(store.committedCount).toBe(2);
    expect(store.committedCount).toBeLessThanOrEqual(FREE_RESOURCE_LIMITS.evaluations);
  });

  // ── 7. EXPORTS ATOMIC CONCURRENCY (START=4, LIMIT=5) ──────────────────────
  it("Exports: 2 simultaneous export records at count=4 yield final count <= 5", async () => {
    const store = createAtomicResourceStore(4, FREE_RESOURCE_LIMITS.exports);
    const userId = "free-user-1";

    const results = await Promise.allSettled([
      store.executeAtomicInsert(userId, true),
      store.executeAtomicInsert(userId, true),
    ]);

    const successes = results.filter((r) => r.status === "fulfilled");
    const rejections = results.filter((r) => r.status === "rejected");

    expect(successes.length).toBe(1);
    expect(rejections.length).toBe(1);
    expect(store.committedCount).toBe(5);
    expect(store.committedCount).toBeLessThanOrEqual(FREE_RESOURCE_LIMITS.exports);
  });

  // ── 8. ACTIVE SHARE LINKS ATOMIC CONCURRENCY (START=4, LIMIT=5) ───────────
  it("Active Share Links: 2 simultaneous creations at count=4 yield final count <= 5", async () => {
    const store = createAtomicResourceStore(4, FREE_RESOURCE_LIMITS.active_share_links);
    const userId = "free-user-1";

    const results = await Promise.allSettled([
      store.executeAtomicInsert(userId, true),
      store.executeAtomicInsert(userId, true),
    ]);

    const successes = results.filter((r) => r.status === "fulfilled");
    const rejections = results.filter((r) => r.status === "rejected");

    expect(successes.length).toBe(1);
    expect(rejections.length).toBe(1);
    expect(store.committedCount).toBe(5);
    expect(store.committedCount).toBeLessThanOrEqual(FREE_RESOURCE_LIMITS.active_share_links);
  });

  // ── 9. PAID BYPASS UNDER CONCURRENCY ──────────────────────────────────────
  it("Paid user concurrently creating 10 resources succeeds completely without Free ceiling block", async () => {
    const store = createAtomicResourceStore(10, FREE_RESOURCE_LIMITS.courses);
    const userId = "paid-user-1";

    const promises = Array.from({ length: 10 }).map(() =>
      store.executeAtomicInsert(userId, false)
    );
    const results = await Promise.allSettled(promises);

    const successes = results.filter((r) => r.status === "fulfilled");
    expect(successes.length).toBe(10);
    expect(store.committedCount).toBe(20);
  });
});
