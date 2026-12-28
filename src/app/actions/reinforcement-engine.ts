"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";

export interface DeterministicEngineResult {
  created: number;
  updated: number;
  skipped: number;
  suggestions: Array<{ id: string; title: string; type: "individual" | "group" }>;
}

type GradebookEntryRow = {
  id: string;
  evaluation_id: string | null;
  student_id: string | null;
  course_id: string | null;
  grade_numeric: number | null;
  evaluations: { id: string; title: string; subject: string | null; oa_codes: unknown } | null;
  courses: { id: string; name: string; level: string | null } | null;
};

type ExistingSuggestion = {
  id: string;
  evaluation_id: string | null;
  student_id: string | null;
  metadata: Record<string, unknown>;
  status: string;
};

export async function runDeterministicReinforcementEngine(input?: {
  evaluationId?: string;
  studentId?: string;
  courseId?: string;
}): Promise<DeterministicEngineResult> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("No autorizado.");

  // --- Fetch gradebook entries with context ---
  let query = supabase
    .from("gradebook_entries")
    .select(`
      id, evaluation_id, student_id, course_id, grade_numeric,
      evaluations:evaluation_id(id, title, subject, oa_codes),
      courses:course_id(id, name, level)
    `)
    .eq("user_id", user.id)
    .not("grade_numeric", "is", null)
    .order("created_at", { ascending: false })
    .limit(50);

  if (input?.evaluationId) query = query.eq("evaluation_id", input.evaluationId);
  if (input?.studentId) query = query.eq("student_id", input.studentId);
  if (input?.courseId) query = query.eq("course_id", input.courseId);

  const { data: rawEntries } = await query;
  const entries = (rawEntries ?? []) as unknown as GradebookEntryRow[];

  if (entries.length === 0) {
    return { created: 0, updated: 0, skipped: 0, suggestions: [] };
  }

  const evalIds = [...new Set(entries.map((e) => e.evaluation_id).filter(Boolean) as string[])];

  // --- Fetch existing deterministic suggestions for idempotency check ---
  const { data: existingRaw } = await supabase
    .from("reinforcement_suggestions")
    .select("id, evaluation_id, student_id, metadata, status")
    .eq("user_id", user.id)
    .eq("source_type", "deterministic")
    // Las archivadas también cuentan: lo que el docente descartó no se vuelve a crear.
    .in("evaluation_id", evalIds);

  const existing = (existingRaw ?? []) as ExistingSuggestion[];
  const existingByFp = new Map<string, string>(); // fingerprint → id
  for (const s of existing) {
    const fp = (s.metadata as { fingerprint?: string }).fingerprint;
    if (fp) existingByFp.set(fp, s.id);
  }

  const created: DeterministicEngineResult["suggestions"] = [];
  let skipped = 0;
  const now = new Date().toISOString();

  // --- Criterion A: individual grade < 4.0 ---
  const lowGradeEntries = entries.filter((e) => e.grade_numeric !== null && e.grade_numeric < 4.0);

  for (const entry of lowGradeEntries) {
    const evalId = entry.evaluation_id;
    const studentId = entry.student_id;
    const courseId = entry.course_id;
    if (!evalId || !studentId || !courseId) continue;

    const fp = `low_grade_individual:${evalId}:${studentId}`;
    if (existingByFp.has(fp)) { skipped++; continue; }

    const ev = entry.evaluations;
    const co = entry.courses;
    const gradeNum = entry.grade_numeric as number;
    const evalTitle = ev?.title ?? "la evaluación";
    const subject = ev?.subject ?? null;
    const oaCodes = Array.isArray(ev?.oa_codes) ? (ev.oa_codes as string[]).join(", ") : null;

    const { data: inserted, error } = await supabase
      .from("reinforcement_suggestions")
      .insert({
        user_id: user.id,
        course_id: courseId,
        student_id: studentId,
        evaluation_id: evalId,
        title: `Apoyo sugerido — ${evalTitle}`,
        summary: `Se detectó bajo logro en "${evalTitle}" (nota ${gradeNum.toFixed(1)}). Se recomienda revisar el objetivo trabajado y aplicar una actividad breve de práctica guiada antes de avanzar al siguiente contenido.`,
        subject,
        level: co?.level ?? null,
        learning_objective: oaCodes,
        evidence_json: {
          grade_numeric: gradeNum,
          evaluation_title: evalTitle,
          evaluation_id: evalId,
          course_name: co?.name ?? null,
          rule: "grade_below_4",
          detected_at: now,
        },
        suggested_actions: [
          { action: "Revisión del objetivo", description: "Retomar brevemente el contenido de la evaluación con el alumno." },
          { action: "Práctica guiada", description: "Aplicar una actividad breve con retroalimentación inmediata." },
          { action: "Seguimiento", description: "Registrar avance en la próxima clase o instancia de trabajo." },
        ],
        source_type: "deterministic",
        status: "draft",
        metadata: {
          fingerprint: fp,
          rule: "grade_below_4",
          generated_by: "deterministic_reinforcement_engine",
          generated_at: now,
        },
      })
      .select("id, title")
      .single();

    if (!error && inserted) {
      existingByFp.set(fp, inserted.id as string);
      created.push({ id: inserted.id as string, title: inserted.title as string, type: "individual" });
    }
  }

  // --- Criterion B: group low performance (≥3 grades, avg<4.0 OR ≥40% below) ---
  const byEval = new Map<string, GradebookEntryRow[]>();
  for (const entry of entries) {
    if (!entry.evaluation_id) continue;
    const arr = byEval.get(entry.evaluation_id) ?? [];
    arr.push(entry);
    byEval.set(entry.evaluation_id, arr);
  }

  for (const [evalId, evalEntries] of byEval) {
    const grades = evalEntries
      .filter((e) => e.grade_numeric !== null)
      .map((e) => e.grade_numeric as number);

    if (grades.length < 3) continue;

    const avg = grades.reduce((a, b) => a + b, 0) / grades.length;
    const belowCount = grades.filter((g) => g < 4.0).length;
    const belowPct = belowCount / grades.length;

    if (avg >= 4.0 && belowPct < 0.4) continue;

    const fp = `low_grade_group:${evalId}`;
    if (existingByFp.has(fp)) { skipped++; continue; }

    const first = evalEntries[0];
    const ev = first.evaluations;
    const co = first.courses;
    const courseId = first.course_id;
    if (!courseId) continue;

    const evalTitle = ev?.title ?? "la evaluación";
    const subject = ev?.subject ?? null;
    const oaCodes = Array.isArray(ev?.oa_codes) ? (ev.oa_codes as string[]).join(", ") : null;
    const triggerRule = avg < 4.0 ? "group_avg_below_4" : "group_40pct_below_4";
    const reason = avg < 4.0
      ? `promedio del curso ${avg.toFixed(1)} bajo 4.0`
      : `${Math.round(belowPct * 100)}% del curso con nota bajo 4.0`;

    const { data: inserted, error } = await supabase
      .from("reinforcement_suggestions")
      .insert({
        user_id: user.id,
        course_id: courseId,
        student_id: null,
        evaluation_id: evalId,
        title: `Apoyo grupal sugerido — ${evalTitle}`,
        summary: `La evaluación "${evalTitle}" muestra bajo logro grupal (${reason}). Se recomienda una actividad de retroalimentación colectiva y refuerzo antes de avanzar al próximo contenido.`,
        subject,
        level: co?.level ?? null,
        learning_objective: oaCodes,
        evidence_json: {
          average_grade: parseFloat(avg.toFixed(2)),
          below_threshold_count: belowCount,
          below_threshold_pct: parseFloat(belowPct.toFixed(2)),
          total_graded: grades.length,
          evaluation_title: evalTitle,
          evaluation_id: evalId,
          course_name: co?.name ?? null,
          rule: triggerRule,
          detected_at: now,
        },
        suggested_actions: [
          { action: "Retroalimentación grupal", description: "Revisar colectivamente los errores más frecuentes de la evaluación." },
          { action: "Actividad remedial", description: "Planificar una clase de refuerzo sobre el objetivo trabajado." },
          { action: "Seguimiento diferenciado", description: "Identificar alumnos con mayor necesidad de apoyo individualizado." },
        ],
        source_type: "deterministic",
        status: "draft",
        metadata: {
          fingerprint: fp,
          rule: triggerRule,
          generated_by: "deterministic_reinforcement_engine",
          generated_at: now,
        },
      })
      .select("id, title")
      .single();

    if (!error && inserted) {
      existingByFp.set(fp, inserted.id as string);
      created.push({ id: inserted.id as string, title: inserted.title as string, type: "group" });
    }
  }

  revalidatePath("/app/reforzamiento");
  revalidatePath("/app/evaluaciones");
  revalidatePath("/app/evaluaciones/resultados");
  if (input?.evaluationId) {
    revalidatePath(`/app/evaluaciones/${input.evaluationId}`);
  }

  return { created: created.length, updated: 0, skipped, suggestions: created };
}
