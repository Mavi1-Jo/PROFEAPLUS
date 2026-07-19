"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { runGuardedAiGateway as runAiGateway } from "@/lib/ai-orchestration/aulaguard";
import { assertWithinPlanLimit, recordUsageEvent } from "@/lib/usage";
import { DATA_LIMITS } from "@/lib/data-limits";
import { buildMemoryAiSafeContext } from "@/lib/ai-safety/memory-safe-context";
import { requireCurrentLegalAcceptance } from "@/lib/legal/server-legal-guard";

const _memoryDeps = {
  requireCurrentLegalAcceptance,
  createClient,
  assertWithinPlanLimit,
  runAiGateway,
  buildMemoryAiSafeContext,
  recordUsageEvent
};

export async function __setMemoryDeps(mocks: Partial<typeof _memoryDeps>) {
  Object.assign(_memoryDeps, mocks);
}

// 1. generateStudentMemoryDraft
export async function generateStudentMemoryDraft(studentId: string, courseId: string, history: Record<string, unknown>) {
  await _memoryDeps.requireCurrentLegalAcceptance();

  const supabase = await _memoryDeps.createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    throw new Error("Unauthorized");
  }

  if (!studentId || !courseId || !history) {
    throw new Error("Faltan parámetros requeridos (studentId, courseId, history).");
  }

  const canGenerate = await _memoryDeps.assertWithinPlanLimit(user.id, "generate_memory", 1);
  if (!canGenerate) {
    throw new Error("Has alcanzado el límite de tu plan este mes.");
  }

  const { data: course } = await supabase
    .from("courses")
    .select("name, level")
    .eq("id", courseId)
    .single();

  const { data: student } = await supabase
    .from("students")
    .select("first_name, last_name, notes")
    .eq("id", studentId)
    .single();

  const { data: styleProfile } = await supabase
    .from("style_profiles")
    .select("style_summary")
    .eq("user_id", user.id)
    .eq("status", "active")
    .single();

  const styleTone = (styleProfile?.style_summary as { tone?: string } | null)?.tone ?? "profesional y empático";

  const { safePromptContext } = _memoryDeps.buildMemoryAiSafeContext({
    studentFirstName: student?.first_name || "",
    studentLastName: student?.last_name || "",
    studentId,
    courseName: course?.name || "No especificado",
    studentNotes: student?.notes || "Ninguna.",
    history,
    styleTone
  });

  const response = await _memoryDeps.runAiGateway({
    userId: user.id,
    persistMetrics: true,
    operation: "memory_generate",
    prompt: safePromptContext,
    temperature: 0.7,
    responseSchema: {
      type: "OBJECT",
      properties: {
        strengths: { type: "ARRAY", items: { type: "STRING" } },
        improvements: { type: "ARRAY", items: { type: "STRING" } },
        evolution: { type: "STRING" },
        action_plan: { type: "STRING" }
      },
      required: ["strengths", "improvements", "evolution", "action_plan"]
    },
    safetyMetadata: {
      safeContextApplied: true,
      dataSafetyCheckApplied: true,
      teacherReviewRequired: true
    }
  });

  const memoryText = response.text;
  if (!memoryText) {
    throw new Error("Respuesta vacía de la IA");
  }

  const parsedMemory = JSON.parse(memoryText);

  await _memoryDeps.recordUsageEvent(user.id, "generate_memory", 1, { model: "gemini-2.5-flash", student_id: studentId });

  return parsedMemory;
}

// Alias compatible para consumidores antiguos (façade)
export const generateStudentMemory = generateStudentMemoryDraft;

// 2. getStudentHistory (Unificado)
export async function getStudentHistory(studentId: string) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Unauthorized");

  // Fetch messages
  const msgsReq = await supabase
    .from("messages")
    .select("*")
    .eq("student_id", studentId)
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(10);

  // Fetch pedagogical reports
  const reportsReq = await supabase
    .from("pedagogical_reports")
    .select("id, title, created_at, status, report_type")
    .eq("student_id", studentId)
    .eq("user_id", user.id)
    .eq("status", "approved")
    .order("created_at", { ascending: false })
    .limit(10);

  // Fetch gradebook entries (approved assessments)
  const gradesReq = await supabase
    .from("gradebook_entries")
    .select("id, grade_numeric, published_at, evaluations(title)")
    .eq("student_id", studentId)
    .eq("user_id", user.id)
    .order("published_at", { ascending: false })
    .limit(10);

  return {
    documents: (reportsReq.data || []).map((r: any) => ({
      id: r.id,
      title: r.title,
      doc_type: r.report_type,
      created_at: r.created_at,
      status: r.status
    })),
    assessments: (gradesReq.data || []).map((g: any) => ({
      id: g.id,
      title: g.evaluations?.title || (Array.isArray(g.evaluations) && g.evaluations[0]?.title) || "Evaluación",
      final_grade: g.grade_numeric ? g.grade_numeric.toFixed(1) : "-",
      created_at: g.published_at || new Date().toISOString()
    })),
    messages: msgsReq.data || [],
  };
}

// 3. getCurrentApprovedMemory
export async function getStudentMemory(studentId: string) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const { data, error } = await supabase
    .from("student_memories")
    .select("*")
    .eq("student_id", studentId)
    .eq("user_id", user.id)
    .eq("status", "approved")
    .order("approved_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    console.error("Error fetching memory:", error.message);
  }

  return data;
}

export async function getCurrentApprovedMemory(studentId: string) {
  return getStudentMemory(studentId);
}

// 4. saveStudentMemoryDraft
export async function saveStudentMemoryDraft(studentId: string, contentJson: Record<string, unknown>) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) throw new Error("Unauthorized");

  const serialized = JSON.stringify(contentJson);
  const safeContentJson: Record<string, unknown> =
    serialized.length <= DATA_LIMITS.studentMemoryJson
      ? contentJson
      : {
          _truncated: true,
          _originalSize: serialized.length,
          storageLimits: { applied: true, reason: "student_memory_json_compacted" },
        };

  // We should see if a draft already exists, if so update it, else insert.
  const { data: existingDraft } = await supabase
    .from("student_memories")
    .select("id")
    .eq("student_id", studentId)
    .eq("user_id", user.id)
    .eq("status", "draft")
    .maybeSingle();

  if (existingDraft) {
    const { error } = await supabase
      .from("student_memories")
      .update({
        draft_content_json: safeContentJson,
      })
      .eq("id", existingDraft.id);
    if (error) throw new Error(error.message);
  } else {
    const { error } = await supabase
      .from("student_memories")
      .insert({
        user_id: user.id,
        student_id: studentId,
        draft_content_json: safeContentJson,
        content_json: {}, // required by schema but we use draft_content_json
        status: "draft",
      });
    if (error) throw new Error(error.message);
  }

  revalidatePath("/app/cursos", "layout");
  return { success: true };
}

// 5. approveStudentMemory
export async function approveStudentMemory(studentId: string, contentJson: Record<string, unknown>) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) throw new Error("Unauthorized");

  const serialized = JSON.stringify(contentJson);
  const safeContentJson: Record<string, unknown> =
    serialized.length <= DATA_LIMITS.studentMemoryJson
      ? contentJson
      : {
          _truncated: true,
          _originalSize: serialized.length,
          storageLimits: { applied: true, reason: "student_memory_json_compacted" },
        };

  // 1. Mark existing approved memories as superseded
  await supabase
    .from("student_memories")
    .update({ status: "superseded", superseded_at: new Date().toISOString() })
    .eq("student_id", studentId)
    .eq("user_id", user.id)
    .eq("status", "approved");

  // 2. See if there is a draft to approve
  const { data: draft } = await supabase
    .from("student_memories")
    .select("id")
    .eq("student_id", studentId)
    .eq("user_id", user.id)
    .eq("status", "draft")
    .maybeSingle();

  if (draft) {
    const { error } = await supabase
      .from("student_memories")
      .update({
        status: "approved",
        content_json: safeContentJson,
        draft_content_json: null,
        approved_at: new Date().toISOString()
      })
      .eq("id", draft.id);
    if (error) throw new Error(error.message);
  } else {
    // 3. Otherwise insert a new approved record
    const { error } = await supabase
      .from("student_memories")
      .insert({
        user_id: user.id,
        student_id: studentId,
        content_json: safeContentJson,
        status: "approved",
        approved_at: new Date().toISOString(),
      });
    if (error) throw new Error(error.message);
  }

  revalidatePath("/app/cursos", "layout");
  return { success: true };
}

export async function archiveStudentMemory(id: string) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Unauthorized");

  const { error } = await supabase
    .from("student_memories")
    .update({ status: "archived" })
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) throw new Error(error.message);
  revalidatePath("/app/cursos", "layout");
  return { success: true };
}

export async function listStudentMemories(studentId: string) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Unauthorized");

  const { data } = await supabase
    .from("student_memories")
    .select("*")
    .eq("student_id", studentId)
    .eq("user_id", user.id)
    .neq("status", "archived")
    .order("created_at", { ascending: false });

  return data || [];
}

// Façade para UI actual temporal
export const saveStudentMemory = approveStudentMemory;
