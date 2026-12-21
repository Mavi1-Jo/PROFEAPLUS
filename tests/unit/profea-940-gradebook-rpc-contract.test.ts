import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// PROFEA-940 / EVAL-01: the application call must match the installed SQL signature of
// profea_save_gradebook_entry (PostgREST resolves RPCs by named arguments; an unknown name
// makes the whole call fail with "function not found").
const root = process.cwd();
const sql = readFileSync(join(root, "supabase/migrations/20260926060000_gradebook_atomic_consistency_rpc.sql"), "utf8");
const action = readFileSync(join(root, "src/app/actions/gradebook.ts"), "utf8");

function sqlParams(): string[] {
  const m = sql.match(/FUNCTION\s+public\.profea_save_gradebook_entry\s*\(([\s\S]*?)\)\s*RETURNS/i);
  if (!m) throw new Error("signature not found");
  return m[1]
    .split("\n")
    .map((l) => l.trim().match(/^(p_\w+)\s/))
    .filter((x): x is RegExpMatchArray => Boolean(x))
    .map((x) => x[1]);
}

function sentParams(): string[] {
  const start = action.indexOf('"profea_save_gradebook_entry"');
  expect(start).toBeGreaterThan(0);
  const block = action.slice(start, action.indexOf("}", start));
  return [...block.matchAll(/^\s*(p_\w+)\s*:/gm)].map((x) => x[1]);
}

describe("PROFEA-940 EVAL-01 gradebook RPC contract", () => {
  it("every argument sent by the action exists in the installed SQL signature", () => {
    const declared = new Set(sqlParams());
    expect(declared.size).toBeGreaterThan(8);
    const unknown = sentParams().filter((p) => !declared.has(p));
    expect(unknown).toEqual([]);
  });

  it("the submission link uses the SQL name p_assessment_submission_id (not p_submission_id)", () => {
    expect(sentParams()).toContain("p_assessment_submission_id");
    expect(sentParams()).not.toContain("p_submission_id");
  });

  it("all non-defaulted SQL parameters are provided by the action", () => {
    const sent = new Set(sentParams());
    for (const required of ["p_course_id", "p_student_id", "p_evaluation_id", "p_evaluation_student_id"]) {
      expect(sent.has(required), required).toBe(true);
    }
  });
});
