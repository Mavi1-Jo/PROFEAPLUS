import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { runMonthlyAiCreditGrants } from "@/lib/ai-credits-monthly-grants";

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

  if (!token) {
    return NextResponse.json(
      { ok: false, error: "unauthorized" },
      { status: 401 }
    );
  }

  const tokenBuf = Buffer.from(token);
  const secretBuf = Buffer.from(cronSecret);

  if (tokenBuf.length !== secretBuf.length || !crypto.timingSafeEqual(tokenBuf, secretBuf)) {
    return NextResponse.json(
      { ok: false, error: "unauthorized" },
      { status: 401 }
    );
  }

  return null; // auth passed
}

function parseParams(req: NextRequest): { dryRun: boolean; limit: number } {
  const url = new URL(req.url);
  const dryRun = url.searchParams.get("dryRun") === "true";
  const rawLimit = url.searchParams.get("limit");
  const limit = rawLimit ? Math.max(1, parseInt(rawLimit, 10)) : 100;
  return { dryRun, limit };
}

export async function GET(req: NextRequest) {
  const authError = authenticate(req);
  if (authError) return authError;

  const { dryRun, limit } = parseParams(req);

  const result = await runMonthlyAiCreditGrants({ limit, dryRun });

  return NextResponse.json({
    ok: result.ok,
    enforcementEnabled: result.enforcementEnabled,
    dryRun,
    scanned: result.scanned,
    granted: result.granted,
    skipped: result.skipped,
    failed: result.failed,
    errorCount: result.errors.length,
  });
}

export async function POST(req: NextRequest) {
  const authError = authenticate(req);
  if (authError) return authError;

  const { dryRun, limit } = parseParams(req);

  const result = await runMonthlyAiCreditGrants({ limit, dryRun });

  return NextResponse.json({
    ok: result.ok,
    enforcementEnabled: result.enforcementEnabled,
    dryRun,
    scanned: result.scanned,
    granted: result.granted,
    skipped: result.skipped,
    failed: result.failed,
    errorCount: result.errors.length,
  });
}
