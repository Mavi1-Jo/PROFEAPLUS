"use server";
import { safeErrorInfo } from "@/lib/ai/user-facing-error";

import { createClient } from "@/lib/supabase/server";
import { requireCurrentLegalAcceptance, isLegalAcceptanceRequiredError } from "@/lib/legal/server-legal-guard";
import { checkResourceLimit } from "@/lib/entitlement-service";
import { revalidatePath } from "next/cache";
import { normalizePhoneNumber } from "@/lib/communications/phone-utils";

export interface ImportStudentPayload {
  first_name: string;
  last_name?: string | null;
  notes?: string | null;
  guardian_name?: string | null;
  guardian_phone?: string | null;
  guardian_relationship?: string | null;
}

export interface BulkImportResult {
  success: boolean;
  importedCount: number;
  skippedCount: number;
  error?: string;
  duplicateCount?: number;
}

export interface ExistingStudentRosterItem {
  id: string;
  first_name: string;
  last_name: string | null;
  guardian_phone?: string | null;
}

export interface CourseRosterResponse {
  success: boolean;
  students?: ExistingStudentRosterItem[];
  quota?: {
    currentStudents: number;
    maxAllowed: number | null;
    isUnlimited: boolean;
  };
  error?: string;
}

/**
 * Retrieves the current roster of a course to support client-side duplicate detection and quota preflight.
 */
export async function getCourseRosterForImport(
  courseId: string
): Promise<CourseRosterResponse> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { success: false, error: "No autenticado." };
    }

    // Verify course exists and belongs to the user
    const { data: course, error: courseError } = await supabase
      .from("courses")
      .select("id")
      .eq("id", courseId)
      .eq("user_id", user.id)
      .single();

    if (courseError || !course) {
      return { success: false, error: "Curso no encontrado o no autorizado." };
    }

    const { data: students, error: studentsError } = await supabase
      .from("students")
      .select("id, first_name, last_name, guardian_phone")
      .eq("course_id", courseId)
      .eq("user_id", user.id);

    if (studentsError) {
      return { success: false, error: studentsError.message };
    }

    const quotaCheck = await checkResourceLimit(user.id, "students");
    const quota = {
      currentStudents: quotaCheck.currentCount,
      maxAllowed: quotaCheck.maxAllowed,
      isUnlimited: quotaCheck.maxAllowed === null,
    };

    return { success: true, students: students || [], quota };
  } catch (err) {
    console.error("[BULK_STUDENTS_LOAD_ERROR]", safeErrorInfo(err));
    return { success: false, error: "Error al cargar la nómina." };
  }
}

/**
 * Executes an atomic bulk insert of students into a course with quota preflight,
 * data validation, and PENDING consent for family contacts.
 */
export async function importStudentsBulk(
  courseId: string,
  students: ImportStudentPayload[]
): Promise<BulkImportResult> {
  // 1. Legal Acceptance Guard
  try {
    await requireCurrentLegalAcceptance();
  } catch (error) {
    if (isLegalAcceptanceRequiredError(error)) {
      return { success: false, importedCount: 0, skippedCount: 0, error: (error as Error).message };
    }
    throw error;
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, importedCount: 0, skippedCount: 0, error: "No autenticado." };
  }

  // 2. Input Size Guards
  if (!students || students.length === 0) {
    return { success: true, importedCount: 0, skippedCount: 0 };
  }

  if (students.length > 500) {
    return {
      success: false,
      importedCount: 0,
      skippedCount: 0,
      error: "No se pueden importar más de 500 alumnos en un solo lote.",
    };
  }

  // 3. Verify Course Ownership
  const { data: course, error: courseError } = await supabase
    .from("courses")
    .select("id, name")
    .eq("id", courseId)
    .eq("user_id", user.id)
    .single();

  if (courseError || !course) {
    return {
      success: false,
      importedCount: 0,
      skippedCount: 0,
      error: "El curso de destino no existe o no pertenece a tu cuenta.",
    };
  }

  // 4. Quota Preflight Check (Server-Side)
  try {
    const quota = await checkResourceLimit(user.id, "students");
    if (!quota.allowed) {
      return {
        success: false,
        importedCount: 0,
        skippedCount: 0,
        error: quota.message || "Límite de alumnos alcanzado en tu plan.",
      };
    }

    if (quota.maxAllowed !== null) {
      const projectedTotal = quota.currentCount + students.length;
      if (projectedTotal > quota.maxAllowed) {
        return {
          success: false,
          importedCount: 0,
          skippedCount: 0,
          error: `Tu plan permite hasta ${quota.maxAllowed} alumnos en total (actuales: ${quota.currentCount}, intentando agregar: ${students.length}). Esta importación dejaría ${projectedTotal} alumnos. Reduce la selección o suscríbete a Profe A+ para capacidad ilimitada.`,
        };
      }
    }
  } catch (quotaErr) {
    return {
      success: false,
      importedCount: 0,
      skippedCount: 0,
      error: quotaErr instanceof Error ? quotaErr.message : "Error al verificar la cuota del plan.",
    };
  }

  // 5. Server-Side Validation & Sanitization
  const insertRows = [];
  for (let i = 0; i < students.length; i++) {
    const s = students[i];
    const rowNumber = i + 1;

    const firstName = s.first_name?.trim();
    if (!firstName) {
      return {
        success: false,
        importedCount: 0,
        skippedCount: 0,
        error: `Fila ${rowNumber}: El nombre del estudiante es obligatorio.`,
      };
    }

    if (firstName.length > 100) {
      return {
        success: false,
        importedCount: 0,
        skippedCount: 0,
        error: `Fila ${rowNumber}: El nombre excede los 100 caracteres.`,
      };
    }

    const lastName = s.last_name?.trim() || null;
    if (lastName && lastName.length > 100) {
      return {
        success: false,
        importedCount: 0,
        skippedCount: 0,
        error: `Fila ${rowNumber}: El apellido excede los 100 caracteres.`,
      };
    }

    const notes = s.notes?.trim() || null;
    if (notes && notes.length > 500) {
      return {
        success: false,
        importedCount: 0,
        skippedCount: 0,
        error: `Fila ${rowNumber}: Las notas exceden los 500 caracteres.`,
      };
    }

    const guardianName = s.guardian_name?.trim() || null;
    if (guardianName && guardianName.length > 100) {
      return {
        success: false,
        importedCount: 0,
        skippedCount: 0,
        error: `Fila ${rowNumber}: El nombre del apoderado excede los 100 caracteres.`,
      };
    }

    // Phone normalization (if provided)
    let guardianPhone: string | null = null;
    if (s.guardian_phone && s.guardian_phone.trim().length > 0) {
      const phoneRes = normalizePhoneNumber(s.guardian_phone, "CL");
      if (phoneRes.valid) {
        guardianPhone = phoneRes.normalized;
      } else {
        // If invalid phone format, strip to raw digits if >= 8, or null
        const rawDigits = s.guardian_phone.replace(/\D/g, "");
        guardianPhone = rawDigits.length >= 8 ? rawDigits : null;
      }
    }

    const guardianRelationship = s.guardian_relationship?.trim() || "apoderado";

    // Strictly 'PENDING' for imported family contacts (never 'GRANTED' automatically)
    const guardianConsentStatus = "PENDING";

    insertRows.push({
      user_id: user.id,
      course_id: courseId,
      first_name: firstName,
      last_name: lastName,
      notes,
      guardian_name: guardianName,
      guardian_phone: guardianPhone,
      guardian_relationship: guardianRelationship,
      guardian_consent_status: guardianConsentStatus,
    });
  }

  // 6. Atomic Database Commit
  const { data, error } = await supabase
    .from("students")
    .insert(insertRows)
    .select("id");

  if (error) {
    if (error.message.includes("LIMIT_EXCEEDED")) {
      return {
        success: false,
        importedCount: 0,
        skippedCount: 0,
        error: "Límite de alumnos excedido en base de datos. Reduce la selección o mejora tu plan.",
      };
    }
    return {
      success: false,
      importedCount: 0,
      skippedCount: 0,
      error: "Error al registrar los alumnos en la base de datos.",
    };
  }

  // 7. Revalidate Next.js Paths
  revalidatePath(`/app/cursos/${courseId}`);
  revalidatePath("/app/estudiantes");
  revalidatePath("/app");

  return {
    success: true,
    importedCount: data?.length ?? insertRows.length,
    skippedCount: 0,
  };
}
