"use server";

import { createClient } from "@/lib/supabase/server";
import { requireCurrentLegalAcceptance, isLegalAcceptanceRequiredError } from "@/lib/legal/server-legal-guard";
import { revalidatePath } from "next/cache";
import { EvaluationRosterStudent } from "@/lib/csv/grade-csv-parser";

export interface GradeImportRowPayload {
  student_id: string;
  grade_numeric?: number | null;
  grade_text?: string | null;
  is_absent?: boolean;
}

export interface BulkGradeImportResult {
  success: boolean;
  importedCount: number;
  error?: string;
}

export interface EvaluationRosterResponse {
  success: boolean;
  evaluation?: {
    id: string;
    title: string;
    courseId: string;
    courseName?: string;
  };
  roster?: EvaluationRosterStudent[];
  error?: string;
}

const ALLOWED_CONCEPTS = new Set(["MB", "B", "S", "I", "Aprobado", "Reprobado"]);
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Retrieves the evaluation details and student roster (including existing grades) for bulk import preflight.
 */
export async function getEvaluationRosterForGradeImport(
  evaluationId: string
): Promise<EvaluationRosterResponse> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { success: false, error: "No autenticado." };
    }

    if (!evaluationId || !UUID_REGEX.test(evaluationId)) {
      return { success: false, error: "ID de evaluación inválido." };
    }

    // 1. Fetch evaluation and verify ownership
    const { data: evaluation, error: evalError } = await supabase
      .from("evaluations")
      .select("id, title, course_id, courses:course_id(id, name)")
      .eq("id", evaluationId)
      .eq("user_id", user.id)
      .single();

    if (evalError || !evaluation) {
      return { success: false, error: "Evaluación no encontrada o no autorizada." };
    }

    // 2. Fetch evaluation students roster
    const { data: evalStudents, error: esError } = await supabase
      .from("evaluation_students")
      .select("id, student_id, attendance_status, submission_status, grading_status, students:student_id(id, first_name, last_name)")
      .eq("evaluation_id", evaluationId)
      .eq("user_id", user.id)
      .order("student_id");

    if (esError) {
      return { success: false, error: "Error al cargar la nómina de la evaluación." };
    }

    // 3. Fetch existing gradebook entries
    const { data: entries, error: gbError } = await supabase
      .from("gradebook_entries")
      .select("student_id, grade_numeric, grade_text, status")
      .eq("evaluation_id", evaluationId)
      .eq("user_id", user.id);

    if (gbError) {
      return { success: false, error: "Error al consultar el libro de notas." };
    }

    const entryMap = new Map(
      (entries || []).map((e: { student_id: string; grade_numeric: number | null; grade_text: string | null; status: string }) => [
        e.student_id,
        e,
      ])
    );

    const roster: EvaluationRosterStudent[] = (evalStudents || []).map((es) => {
      const studentData = es.students as unknown as { id: string; first_name: string; last_name: string | null } | null;
      const existing = entryMap.get(es.student_id);

      return {
        id: es.id,
        studentId: es.student_id,
        firstName: studentData?.first_name || "Alumno",
        lastName: studentData?.last_name || null,
        attendanceStatus: es.attendance_status,
        submissionStatus: es.submission_status,
        gradingStatus: es.grading_status,
        existingGradeNumeric: existing?.grade_numeric != null ? Number(existing.grade_numeric) : null,
        existingGradeText: existing?.grade_text || null,
        existingStatus: existing?.status || null,
      };
    });

    const courseObj = evaluation.courses as unknown as { id: string; name: string } | null;

    return {
      success: true,
      evaluation: {
        id: evaluation.id,
        title: evaluation.title,
        courseId: evaluation.course_id,
        courseName: courseObj?.name,
      },
      roster,
    };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Error inesperado al cargar la nómina.",
    };
  }
}

/**
 * Commits a validated batch of student grades atomically via PostgreSQL transactional RPC.
 */
export async function importGradesBulk(
  evaluationId: string,
  rows: GradeImportRowPayload[]
): Promise<BulkGradeImportResult> {
  // 1. Legal Acceptance Guard
  try {
    await requireCurrentLegalAcceptance();
  } catch (error) {
    if (isLegalAcceptanceRequiredError(error)) {
      return { success: false, importedCount: 0, error: (error as Error).message };
    }
    throw error;
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, importedCount: 0, error: "No autenticado." };
  }

  // 2. Input validation & limits
  if (!evaluationId || !UUID_REGEX.test(evaluationId)) {
    return { success: false, importedCount: 0, error: "ID de evaluación inválido." };
  }

  if (!rows || rows.length === 0) {
    return { success: true, importedCount: 0 };
  }

  if (rows.length > 300) {
    return {
      success: false,
      importedCount: 0,
      error: "No se pueden importar más de 300 calificaciones en un solo lote.",
    };
  }

  // 3. Duplicate student check in payload
  const seenStudentIds = new Set<string>();
  const sanitizedRows: GradeImportRowPayload[] = [];

  for (let idx = 0; idx < rows.length; idx++) {
    const row = rows[idx];
    const sId = (row.student_id || "").trim();

    if (!sId || !UUID_REGEX.test(sId)) {
      return {
        success: false,
        importedCount: 0,
        error: `Fila ${idx + 1}: ID de estudiante inválido.`,
      };
    }

    if (seenStudentIds.has(sId)) {
      return {
        success: false,
        importedCount: 0,
        error: `Estudiante duplicado en el lote de importación (ID: ${sId}).`,
      };
    }
    seenStudentIds.add(sId);

    const isAbsent = Boolean(row.is_absent);
    const gradeNum = row.grade_numeric != null ? Number(row.grade_numeric) : null;
    const gradeTxt = row.grade_text != null ? String(row.grade_text).trim() : null;

    if (isAbsent) {
      sanitizedRows.push({
        student_id: sId,
        is_absent: true,
        grade_numeric: null,
        grade_text: null,
      });
    } else {
      if (gradeNum != null) {
        if (isNaN(gradeNum) || gradeNum < 1.0 || gradeNum > 7.0) {
          return {
            success: false,
            importedCount: 0,
            error: `Fila ${idx + 1}: Calificación numérica ${gradeNum} fuera de rango [1.0, 7.0].`,
          };
        }
      }

      if (gradeTxt != null) {
        if (!ALLOWED_CONCEPTS.has(gradeTxt)) {
          return {
            success: false,
            importedCount: 0,
            error: `Fila ${idx + 1}: Concepto de calificación '${gradeTxt}' no permitido.`,
          };
        }
      }

      if (gradeNum == null && gradeTxt == null) {
        return {
          success: false,
          importedCount: 0,
          error: `Fila ${idx + 1}: Se requiere una calificación válida o marcar como Ausente.`,
        };
      }

      sanitizedRows.push({
        student_id: sId,
        is_absent: false,
        grade_numeric: gradeNum,
        grade_text: gradeTxt,
      });
    }
  }

  // 4. Execute atomic RPC in PostgreSQL
  try {
    const { data, error } = await supabase.rpc("import_evaluation_grades_bulk", {
      p_evaluation_id: evaluationId,
      p_grades: sanitizedRows,
    });

    if (error) {
      // PROFEA-100: el mensaje de la base está en inglés y es técnico; el docente ve un texto claro.
      console.error("[bulk-grades] RPC import_evaluation_grades_bulk falló:", error.code ?? "sin-codigo");
      return {
        success: false,
        importedCount: 0,
        error:
          "No pudimos registrar las calificaciones. No se guardó ninguna: revisa que las notas estén entre 1,0 y 7,0 y que los estudiantes pertenezcan al curso, e inténtalo de nuevo.",
      };
    }

    const count = (data as { count?: number })?.count ?? sanitizedRows.length;

    // 5. Revalidate paths
    revalidatePath(`/app/evaluaciones/${evaluationId}`);
    revalidatePath("/app/calificaciones");

    return {
      success: true,
      importedCount: count,
    };
  } catch (err) {
    return {
      success: false,
      importedCount: 0,
      error: err instanceof Error ? err.message : "Error inesperado durante la transacción.",
    };
  }
}
