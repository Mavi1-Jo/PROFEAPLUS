import { safeErrorInfo } from "@/lib/ai/user-facing-error";
import { NextRequest, NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/service";
import { timingSafeStringEqual } from "@/lib/timing-safe-equal";
import { runAutomationCycle } from "@/lib/automation/engine/automation-cycle";

// Tarea programada de Vercel (GET). Corre un ciclo del motor de automatizaciones: emite los eventos que
// corresponden y procesa la cola. Misma autenticación que /api/cron/ai-credits/monthly-grants (CRON_SECRET).
// Solo guarda borradores y pendientes del docente: no envía mensajes ni usa IA.

export const maxDuration = 60;

function authenticate(req: NextRequest): NextResponse | null {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) {
    return NextResponse.json({ ok: false, error: "cron_not_configured" }, { status: 500 });
  }
  const authHeader = req.headers.get("authorization");
  const token = authHeader?.startsWith("Bearer ") ? authHeader.slice(7) : null;
  if (!token || !timingSafeStringEqual(token, cronSecret)) {
    return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }
  return null;
}

export async function GET(req: NextRequest) {
  const authError = authenticate(req);
  if (authError) return authError;

  try {
    const result = await runAutomationCycle(createServiceClient());
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    console.error("[CRON_AUTOMATIONS_FAILED]", safeErrorInfo(err));
    return NextResponse.json({ ok: false, error: "cycle_failed" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  return GET(req);
}
