import { NextRequest, NextResponse } from "next/server";
import { runMonthlyAiCreditGrants } from "@/lib/ai-credits-monthly-grants";
import { timingSafeStringEqual } from "@/lib/timing-safe-equal";

// Vercel Cron: runs on GET. Manual invocation uses POST.
// Both methods share the same auth logic.

function authenticate(req: NextRequest): NextResponse | null {
  const cronSecret = process.env.CRON_SECRET;

  if (!cronSecret) {
    return NextResponse.json(
      { ok: false, error: "cron_not_configured" },
      { status: 500 }
    );
  }

  const authHeader = req.headers.get("authorization");
  const token = authHeader?.startsWith("Bearer ")
    ? authHeader.slice(7)
    : null;

  if (!token || !timingSafeStringEqual(token, cronSecret)) {
    return NextResponse.json(
      { ok: false, error: "unauthorized" },
      { status: 401 }
    );
  }

  return null; // auth passed
}

export function parseLimit(rawLimit: string | null): number {
  if (!rawLimit) return 100;
  const trimmed = rawLimit.trim();
  if (!/^\d+$/.test(trimmed)) return 100;
  const num = Number(trimmed);
  if (!Number.isSafeInteger(num) || num <= 0) return 100;
  return num;
}

function parseParams(req: NextRequest): { dryRun: boolean; limit: number } {
  const url = new URL(req.url);
  const dryRun = url.searchParams.get("dryRun") === "true";
  const rawLimit = url.searchParams.get("limit");
  const limit = parseLimit(rawLimit);
  return { dryRun, limit };
}

export async function GET(req: NextRequest) {
  const authError = authenticate(req);
  if (authError) return authError;

  const { dryRun, limit } = parseParams(req);

  const result = await runMonthlyAiCreditGrants({ limit, dryRun });

  return NextResponse.json(
    {
      ok: result.ok,
      enforcementEnabled: result.enforcementEnabled,
      dryRun,
      scanned: result.scanned,
      granted: result.granted,
      skipped: result.skipped,
      failed: result.failed,
      errorCount: result.errors.length,
    },
    { status: result.ok ? 200 : 500 }
  );
}

export async function POST(req: NextRequest) {
  const authError = authenticate(req);
  if (authError) return authError;

  const { dryRun, limit } = parseParams(req);

  const result = await runMonthlyAiCreditGrants({ limit, dryRun });

  return NextResponse.json(
    {
      ok: result.ok,
      enforcementEnabled: result.enforcementEnabled,
      dryRun,
      scanned: result.scanned,
      granted: result.granted,
      skipped: result.skipped,
      failed: result.failed,
      errorCount: result.errors.length,
    },
    { status: result.ok ? 200 : 500 }
  );
}
