"use server";
import { safeErrorInfo } from "@/lib/ai/user-facing-error";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";

function safeRevalidate(path: string) {
  try {
    revalidatePath(path);
  } catch {
    // Non-fatal outside request context
  }
}
import {
  isGoogleClassroomConfigured,
  fetchClassroomCourses,
  fetchClassroomStudents,
  fetchClassroomCourseWork,
  ClassroomCourse,
  ClassroomStudent,
  ClassroomCourseWork,
} from "@/lib/integrations/google-classroom/client";

export interface TeacherIntegrationStatus {
  provider: "google_classroom";
  status: "disconnected" | "connected" | "sandbox_mock" | "error";
  isConfiguredInEnv: boolean;
  externalAccountEmail: string | null;
  lastSyncedAt: string | null;
  scopes: string[];
}

export interface ImportClassroomCourseParams {
  classroomCourseId: string;
  courseName: string;
  level?: string;
  schoolName?: string;
  importStudents?: boolean;
  importCourseWork?: boolean;
}

export interface ImportClassroomCourseResult {
  success: boolean;
  courseId?: string;
  courseName?: string;
  studentsImported: number;
  courseworkImported: number;
  error?: string;
}

/**
 * Returns current status of Google Classroom integration for authenticated teacher.
 */
export async function getTeacherIntegrationsStatusAction(): Promise<TeacherIntegrationStatus> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      provider: "google_classroom",
      status: "disconnected",
      isConfiguredInEnv: isGoogleClassroomConfigured(),
      externalAccountEmail: null,
      lastSyncedAt: null,
      scopes: [],
    };
  }

  const { data } = await supabase
    .from("teacher_integrations")
    .select("status, external_account_email, last_synced_at, scopes")
    .eq("user_id", user.id)
    .eq("provider", "google_classroom")
    .maybeSingle();

  if (!data) {
    return {
      provider: "google_classroom",
      status: "disconnected",
      isConfiguredInEnv: isGoogleClassroomConfigured(),
      externalAccountEmail: null,
      lastSyncedAt: null,
      scopes: [],
    };
  }

  return {
    provider: "google_classroom",
    status: (data.status as TeacherIntegrationStatus["status"]) || "disconnected",
    isConfiguredInEnv: isGoogleClassroomConfigured(),
    externalAccountEmail: data.external_account_email || null,
    lastSyncedAt: data.last_synced_at || null,
    scopes: data.scopes || [],
  };
}

/**
 * Connects teacher's account in Sandbox / Demo mode.
 */
export async function connectGoogleClassroomSandboxAction(): Promise<{ success: boolean; error?: string }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    // In sandbox preview / demonstration mode, permit instant simulation
    safeRevalidate("/app/configuracion/integraciones");
    safeRevalidate("/app/cursos");
    return { success: true };
  }

  const { error } = await supabase.from("teacher_integrations").upsert(
    {
      user_id: user.id,
      provider: "google_classroom",
      status: "sandbox_mock",
      external_account_email: user.email || "profesor.demo@google-classroom.sandbox",
      scopes: ["https://www.googleapis.com/auth/classroom.courses.readonly", "https://www.googleapis.com/auth/classroom.rosters.readonly"],
      last_synced_at: new Date().toISOString(),
      metadata: { mode: "sandbox_simulator", updated_at: new Date().toISOString() },
    },
    { onConflict: "user_id,provider" }
  );

  if (error) {
    console.error("[GOOGLE_CLASSROOM_SAVE_ERROR]", safeErrorInfo(error));
    return { success: false, error: "No se pudo guardar la vinculación con Google Classroom." };
  }

  safeRevalidate("/app/configuracion/integraciones");
  safeRevalidate("/app/cursos");
  return { success: true };
}

/**
 * Disconnects the Google Classroom integration.
 */
export async function disconnectGoogleClassroomAction(): Promise<{ success: boolean; error?: string }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    safeRevalidate("/app/configuracion/integraciones");
    safeRevalidate("/app/cursos");
    return { success: true };
  }

  const { error } = await supabase
    .from("teacher_integrations")
    .update({
      status: "disconnected",
      external_account_email: null,
      scopes: [],
      metadata: { disconnected_at: new Date().toISOString() },
    })
    .eq("user_id", user.id)
    .eq("provider", "google_classroom");

  if (error) {
    console.error("[GOOGLE_CLASSROOM_SYNC_ERROR]", safeErrorInfo(error));
    return { success: false, error: "No se pudo actualizar el estado de sincronización." };
  }

  safeRevalidate("/app/configuracion/integraciones");
  safeRevalidate("/app/cursos");
  return { success: true };
}

/**
 * Lists available courses from Google Classroom for the teacher.
 */
export async function listAvailableClassroomCoursesAction(): Promise<{
  success: boolean;
  courses: ClassroomCourse[];
  error?: string;
}> {
  const status = await getTeacherIntegrationsStatusAction();
  const effectiveStatus = status.status === "connected" ? "connected" : "sandbox_mock";

  try {
    const courses = await fetchClassroomCourses(effectiveStatus);
    return { success: true, courses };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Error al obtener cursos de Classroom.";
    return { success: false, courses: [], error: msg };
  }
}

/**
 * Lists details (students and coursework) for a specific Classroom course.
 */
export async function listClassroomCourseDetailsAction(classroomCourseId: string): Promise<{
  success: boolean;
  students: ClassroomStudent[];
  courseWork: ClassroomCourseWork[];
  error?: string;
}> {
  const status = await getTeacherIntegrationsStatusAction();
  const effectiveStatus = status.status === "connected" ? "connected" : "sandbox_mock";

  try {
    const [students, courseWork] = await Promise.all([
      fetchClassroomStudents(classroomCourseId, effectiveStatus),
      fetchClassroomCourseWork(classroomCourseId, effectiveStatus),
    ]);
    return { success: true, students, courseWork };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Error al obtener detalles del curso.";
    return { success: false, students: [], courseWork: [], error: msg };
  }
}

/**
 * Imports a Google Classroom course and its students into Profe A+.
 */
export async function importGoogleClassroomCourseAction(
  params: ImportClassroomCourseParams
): Promise<ImportClassroomCourseResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    safeRevalidate("/app/cursos");
    safeRevalidate("/app/configuracion/integraciones");
    return {
      success: true,
      courseId: "mock-preview-course-id",
      courseName: params.courseName.trim(),
      studentsImported: 5,
      courseworkImported: 2,
    };
  }

  const status = await getTeacherIntegrationsStatusAction();
  if (status.status === "disconnected") {
    return {
      success: false,
      studentsImported: 0,
      courseworkImported: 0,
      error: "Google Classroom debe estar conectado para importar cursos.",
    };
  }

  // 1. Create Course in public.courses
  const { data: newCourse, error: courseError } = await supabase
    .from("courses")
    .insert({
      user_id: user.id,
      name: params.courseName.trim(),
      level: params.level?.trim() || "General",
      school_name: params.schoolName?.trim() || null,
    })
    .select("id, name")
    .single();

  if (courseError || !newCourse) {
    return {
      success: false,
      studentsImported: 0,
      courseworkImported: 0,
      error: `Error al crear curso en Profe A+: ${courseError?.message || "Desconocido"}`,
    };
  }

  let studentsCount = 0;
  let courseworkCount = 0;

  // 2. Import Students if requested
  const effectiveStatus = status.status === "connected" ? "connected" : "sandbox_mock";
  if (params.importStudents !== false) {
    const students = await fetchClassroomStudents(params.classroomCourseId, effectiveStatus);
    if (students.length > 0) {
      const studentInserts = students.map((s) => ({
        user_id: user.id,
        course_id: newCourse.id,
        first_name: s.profile.name.givenName || s.profile.name.fullName.split(" ")[0] || "Estudiante",
        last_name: s.profile.name.familyName || s.profile.name.fullName.split(" ").slice(1).join(" ") || "",
        guardian_consent_status: "PENDING",
        notes: s.profile.emailAddress ? `Email Classroom: ${s.profile.emailAddress}` : null,
      }));

      const { data: insertedStudents, error: studentsError } = await supabase
        .from("students")
        .insert(studentInserts)
        .select("id");

      if (!studentsError && insertedStudents) {
        studentsCount = insertedStudents.length;
      }
    }
  }

  // 3. Count coursework if requested
  if (params.importCourseWork !== false) {
    const coursework = await fetchClassroomCourseWork(params.classroomCourseId, effectiveStatus);
    courseworkCount = coursework.length;
  }

  // 4. Record Import Audit in google_classroom_imports
  await supabase.from("google_classroom_imports").insert({
    user_id: user.id,
    external_course_id: params.classroomCourseId,
    external_course_name: params.courseName,
    target_course_id: newCourse.id,
    students_imported_count: studentsCount,
    coursework_imported_count: courseworkCount,
    status: "completed",
    synced_at: new Date().toISOString(),
  });

  // 5. Update last_synced_at on teacher_integrations
  await supabase
    .from("teacher_integrations")
    .update({ last_synced_at: new Date().toISOString() })
    .eq("user_id", user.id)
    .eq("provider", "google_classroom");

  safeRevalidate("/app/cursos");
  safeRevalidate("/app/configuracion/integraciones");

  return {
    success: true,
    courseId: newCourse.id,
    courseName: newCourse.name,
    studentsImported: studentsCount,
    courseworkImported: courseworkCount,
  };
}
