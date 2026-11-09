import { describe, it, expect, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createTeacherAlert } from "@/lib/domains/alerts/alerts-service";

describe("Alert Domain: createTeacherAlert Duplicate Race Tests (M04)", () => {
  it("A. returns actual winning alertId instead of 'created' placeholder when insert loses duplicate key race", async () => {
    const winningAlertId = "alert-winning-uuid-12345";
    const dedupeKey = "teacher_alert:user1:duplicate-test";

    let lookupCount = 0;
    const mockClient = {
      from: vi.fn(() => ({
        select: vi.fn(() => ({
          eq: vi.fn(() => ({
            eq: vi.fn(() => ({
              single: vi.fn(async () => {
                lookupCount++;
                if (lookupCount === 1) {
                  // Initial check: not found
                  return { data: null, error: { message: "Row not found", code: "PGRST116" } };
                }
                // Re-query after duplicate race
                return { data: { id: winningAlertId, status: "open" }, error: null };
              }),
            })),
          })),
        })),
        insert: vi.fn(() => ({
          select: vi.fn(() => ({
            single: vi.fn(async () => {
              return {
                data: null,
                error: { message: "duplicate key value violates unique constraint", code: "23505" },
              };
            }),
          })),
        })),
      })),
    } as unknown as SupabaseClient;

    const result = await createTeacherAlert(mockClient, {
      userId: "user-123",
      title: "Test Alert",
      message: "Test Message",
      dedupeKey,
    });

    expect(result.alertId).toBe(winningAlertId);
    expect(result.alertId).not.toBe("created");
  });
});
