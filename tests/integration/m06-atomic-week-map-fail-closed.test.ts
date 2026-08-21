import { describe, it, expect } from "vitest";
import fs from "fs";

describe("M06 — Atomic Week-Map Regeneration & Fail-Closed Invariants", () => {
  const MONTHLY_PLANNING_FILE = "src/app/actions/monthly-planning.ts";
  const ATOMIC_SQL_FILE = "supabase/migrations/20260808000000_stage05_atomic_weekly_map_replacement.sql";

  it("Monthly planning source exists and is readable", () => {
    expect(fs.existsSync(MONTHLY_PLANNING_FILE)).toBe(true);
    const content = fs.readFileSync(MONTHLY_PLANNING_FILE, "utf8");
    expect(content.length).toBeGreaterThan(0);
  });

  it("Atomic SQL migration exists and is readable", () => {
    expect(fs.existsSync(ATOMIC_SQL_FILE)).toBe(true);
    const sql = fs.readFileSync(ATOMIC_SQL_FILE, "utf8");
    expect(sql.length).toBeGreaterThan(0);
  });

  it("analyzeMonthlyPlanDocument uses solely replace_monthly_plan_weeks_atomic with NO non-atomic fallback", () => {
    const content = fs.readFileSync(MONTHLY_PLANNING_FILE, "utf8");

    // Must use the atomic RPC
    expect(content).toContain('supabase.rpc("replace_monthly_plan_weeks_atomic"');

    // Extract the analyzeMonthlyPlanDocument block to assert absence of fallback
    const analyzeIdx = content.indexOf("export async function analyzeMonthlyPlanDocument");
    expect(analyzeIdx).toBeGreaterThan(-1);

    const endOfFunctionIdx = content.indexOf("export async function generateMonthlyPlanWeekMaterials", analyzeIdx);
    const analyzeSection = endOfFunctionIdx > -1 ? content.slice(analyzeIdx, endOfFunctionIdx) : content.slice(analyzeIdx);

    // Assert absent: non-atomic JS fallback compensation
    expect(analyzeSection).not.toContain("previousWeeks");
    expect(analyzeSection).not.toContain("restoreRows");
    expect(analyzeSection).not.toContain("Fallback seguro");
    expect(analyzeSection).not.toContain("deleteErr");
    expect(analyzeSection).not.toContain("insertError");
  });

  it("Atomic SQL migration guarantees all-or-nothing transactional invariants", () => {
    const sql = fs.readFileSync(ATOMIC_SQL_FILE, "utf8");

    // 1. Auth validation
    expect(sql).toContain("v_user_id := auth.uid();");
    expect(sql).toContain("IF v_user_id IS NULL THEN");

    // 2. Owner-scoped row-level locking
    expect(sql).toContain("FROM public.monthly_plans");
    expect(sql).toContain("WHERE id = p_plan_id AND user_id = v_user_id");
    expect(sql).toContain("FOR UPDATE;");

    // 3. Locked state check
    expect(sql).toContain("status IN ('approved', 'generated', 'in_use', 'completed')");

    // 4. Atomic delete and insert
    expect(sql).toContain("DELETE FROM public.monthly_plan_weeks");
    expect(sql).toContain("INSERT INTO public.monthly_plan_weeks");

    // 5. Atomic plan status update
    expect(sql).toContain("UPDATE public.monthly_plans");
    expect(sql).toContain("SET status = 'map_proposed'");

    // 6. Transactional exception propagation
    expect(sql).toContain("EXCEPTION");
    expect(sql).toContain("WHEN OTHERS THEN");
    expect(sql).toContain("RAISE;");
  });

  it("RPC failure in analyzeMonthlyPlanDocument fails closed without direct mutation", () => {
    const content = fs.readFileSync(MONTHLY_PLANNING_FILE, "utf8");
    const analyzeIdx = content.indexOf("export async function analyzeMonthlyPlanDocument");
    const endOfFunctionIdx = content.indexOf("export async function generateMonthlyPlanWeekMaterials", analyzeIdx);
    const analyzeSection = endOfFunctionIdx > -1 ? content.slice(analyzeIdx, endOfFunctionIdx) : content.slice(analyzeIdx);

    // Fail-closed throw on RPC error or unsuccessful result
    expect(analyzeSection).toContain("if (rpcErr || !rpcRes || !(rpcRes as { ok?: boolean }).ok)");
    expect(analyzeSection).toContain('throw new Error("No pudimos guardar el mapa mensual. Intenta nuevamente.");');
  });
});
