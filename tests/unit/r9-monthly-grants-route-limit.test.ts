import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { GET, POST } from "@/app/api/cron/ai-credits/monthly-grants/route";
import * as monthlyGrantsLib from "@/lib/ai-credits-monthly-grants";

describe("H-03: Monthly grants route limit safe parsing", () => {
  const CRON_SECRET = "test-cron-secret-12345";
  let capturedLimits: number[] = [];

  beforeEach(() => {
    vi.stubEnv("CRON_SECRET", CRON_SECRET);
    capturedLimits = [];
    vi.spyOn(monthlyGrantsLib, "runMonthlyAiCreditGrants").mockImplementation(
      async (options?: { limit?: number; dryRun?: boolean }) => {
        if (typeof options?.limit === "number") {
          capturedLimits.push(options.limit);
        }
        return {
          ok: true,
          enforcementEnabled: false,
          dryRun: options?.dryRun ?? false,
          scanned: 0,
          granted: 0,
          skipped: 0,
          failed: 0,
          errors: [],
        };
      }
    );
  });

  const testCases: Array<{ param: string | null; expectedLimit: number; description: string }> = [
    { param: null, expectedLimit: 100, description: "missing limit param defaults to 100" },
    { param: "100", expectedLimit: 100, description: "numeric 100 preserved" },
    { param: "25", expectedLimit: 25, description: "numeric 25 preserved" },
    { param: "abc", expectedLimit: 100, description: "non-numeric string 'abc' defaults to 100" },
    { param: "NaN", expectedLimit: 100, description: "literal 'NaN' string defaults to 100" },
    { param: "Infinity", expectedLimit: 100, description: "literal 'Infinity' string defaults to 100" },
    { param: "-Infinity", expectedLimit: 100, description: "literal '-Infinity' string defaults to 100" },
    { param: "-5", expectedLimit: 100, description: "negative integer defaults to 100" },
    { param: "0", expectedLimit: 100, description: "zero integer defaults to 100" },
    { param: "1.5", expectedLimit: 100, description: "fractional float string defaults to 100" },
    { param: "25abc", expectedLimit: 100, description: "partial numeric string defaults to 100" },
  ];

  for (const { param, expectedLimit, description } of testCases) {
    it(`GET: ${description}`, async () => {
      const url = param !== null
        ? `http://localhost/api/cron/ai-credits/monthly-grants?limit=${encodeURIComponent(param)}`
        : `http://localhost/api/cron/ai-credits/monthly-grants`;

      const req = new NextRequest(url, {
        headers: {
          Authorization: `Bearer ${CRON_SECRET}`,
        },
      });

      const response = await GET(req);
      expect(response.status).toBe(200);

      const json = await response.json();
      expect(json.ok).toBe(true);

      expect(capturedLimits).toHaveLength(1);
      const passedLimit = capturedLimits[0];
      expect(Number.isNaN(passedLimit)).toBe(false);
      expect(Number.isFinite(passedLimit)).toBe(true);
      expect(passedLimit).toBe(expectedLimit);
    });

    it(`POST: ${description}`, async () => {
      const url = param !== null
        ? `http://localhost/api/cron/ai-credits/monthly-grants?limit=${encodeURIComponent(param)}`
        : `http://localhost/api/cron/ai-credits/monthly-grants`;

      const req = new NextRequest(url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${CRON_SECRET}`,
        },
      });

      const response = await POST(req);
      expect(response.status).toBe(200);

      const json = await response.json();
      expect(json.ok).toBe(true);

      expect(capturedLimits).toHaveLength(1);
      const passedLimit = capturedLimits[0];
      expect(Number.isNaN(passedLimit)).toBe(false);
      expect(Number.isFinite(passedLimit)).toBe(true);
      expect(passedLimit).toBe(expectedLimit);
    });
  }

  it("preserves P2-11 HTTP 500 when runMonthlyAiCreditGrants returns ok:false", async () => {
    vi.spyOn(monthlyGrantsLib, "runMonthlyAiCreditGrants").mockResolvedValueOnce({
      ok: false,
      enforcementEnabled: false,
            scanned: 0,
      granted: 0,
      skipped: 0,
      failed: 1,
      errors: [{ userId: "u-1", message: "database query failed" }],
    });

    const req = new NextRequest("http://localhost/api/cron/ai-credits/monthly-grants?limit=50", {
      headers: {
        Authorization: `Bearer ${CRON_SECRET}`,
      },
    });

    const response = await GET(req);
    expect(response.status).toBe(500);

    const json = await response.json();
    expect(json.ok).toBe(false);
    expect(json.errorCount).toBe(1);
  });
});
