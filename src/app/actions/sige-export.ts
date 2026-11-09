"use server";

import { createClient } from "@/lib/supabase/server";
import {
  generateSigeCalificacionesCsv,
  generateSigeAsistenciaCsv,
  type SigeEvaluationExportInput,
  type SigeAttendanceExportInput,
  type SigeExportResult,
  type SigeStudentEntry,
} from "@/lib/export/sige-exporter";
import { safeErrorInfo } from "@/lib/ai/user-facing-error";

export async function exportEvaluationToSigeAction(
  evaluationId: string
): Promise<SigeExportResult> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return {
        success: false,
        filename: "",
        mimeType: "",
        content: "",
        rowCount: 0,
        validRutsCount: 0,
        invalidRutsCount: 0,
        issues: [
          {
            studentId: "",
            studentName: "",
            field: "grade",
            severity: "error",
            message: "No autenticado",
          },
        ],
      };
    }

    // Load evaluation and course
    const { data: evaluation, error: evalError } = await supabase
      .from("evaluations")
      .select("id, title, course_id, subject, courses:course_id(id, name, level, school_name)")
      .eq("id", evaluationId)
      .eq("user_id", user.id)
      .single();

    if (evalError || !evaluation) {
      return {
        success: false,
        filename: "",
        mimeType: "",
        content: "",
        rowCount: 0,
        validRutsCount: 0,
        invalidRutsCount: 0,
        issues: [
          {
            studentId: "",
            studentName: "",
            field: "grade",
            severity: "error",
            message: "Evaluación no encontrada",
          },
        ],
      };
    }

    // Load students enrolled in evaluation
    const { data: evalStudents, error: esError } = await supabase
      .from("evaluation_students")
      .select("id, student_id, students:student_id(id, first_name, last_name, notes)")
      .eq("evaluation_id", evaluationId)
      .eq("user_id", user.id);

    if (esError) {
      throw new Error(esError.message);
    }

    // Load gradebook entries
    const { data: grades } = await supabase
      .from("gradebook_entries")
      .select("evaluation_student_id, grade_numeric, grade_text, status")
      .eq("evaluation_id", evaluationId)
      .eq("user_id", user.id);

    const gradeMap = new Map<string, { numeric?: number | null; text?: string | null; status?: string | null }>();
    (grades || []).forEach((g: { evaluation_student_id: string; grade_numeric?: number | null; grade_text?: string | null; status?: string | null }) => {
      gradeMap.set(g.evaluation_student_id, {
        numeric: g.grade_numeric,
        text: g.grade_text,
        status: g.status,
      });
    });

    const students: SigeStudentEntry[] = (evalStudents || []).map((es: {
      id: string;
      student_id: string;
      students: unknown;
    }) => {
      const s = es.students as { first_name?: string; last_name?: string; notes?: string } | null;
      const g = gradeMap.get(es.id);

      // Extract potential RUT from notes or fallback
      let rut = "";
      if (s?.notes) {
        const match = s.notes.match(/(\d{1,2}\.?\d{3}\.?\d{3}-[\dkK])/);
        if (match) rut = match[1];
      }

      return {
        studentId: es.student_id,
        rut,
        firstName: s?.first_name || "Estudiante",
        lastName: s?.last_name || "Sin Apellido",
        gradeNumeric: g?.numeric,
        gradeText: g?.text,
        status: g?.status,
      };
    });

    const courseData = evaluation.courses as unknown as {
      name?: string;
      level?: string;
      school_name?: string;
    } | null;

    const input: SigeEvaluationExportInput = {
      courseName: courseData?.name || "Curso General",
      courseLevel: courseData?.level,
      schoolName: courseData?.school_name,
      evaluationTitle: evaluation.title,
      subjectName: (evaluation as { subject?: string }).subject || evaluation.title,
      academicYear: new Date().getFullYear(),
      students,
      decimalSeparator: ",",
    };

    return generateSigeCalificacionesCsv(input);
  } catch (err: unknown) {
    console.error("[SigeExport] Error generating SIGE CSV:", safeErrorInfo(err));
    return {
      success: false,
      filename: "",
      mimeType: "",
      content: "",
      rowCount: 0,
      validRutsCount: 0,
      invalidRutsCount: 0,
      issues: [
        {
          studentId: "",
          studentName: "",
          field: "grade",
          severity: "error",
          message: err instanceof Error ? err.message : "Error al exportar",
        },
      ],
    };
  }
}

export async function exportCourseAttendanceToSigeAction(
  courseId: string,
  month: number,
  academicYear = new Date().getFullYear()
): Promise<SigeExportResult> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return {
        success: false,
        filename: "",
        mimeType: "",
        content: "",
        rowCount: 0,
        validRutsCount: 0,
        invalidRutsCount: 0,
        issues: [{ studentId: "", studentName: "", field: "attendance", severity: "error", message: "No autenticado" }],
      };
    }

    const { data: course, error: courseError } = await supabase
      .from("courses")
      .select("id, name, school_name")
      .eq("id", courseId)
      .eq("user_id", user.id)
      .single();

    if (courseError || !course) {
      return {
        success: false,
        filename: "",
        mimeType: "",
        content: "",
        rowCount: 0,
        validRutsCount: 0,
        invalidRutsCount: 0,
        issues: [{ studentId: "", studentName: "", field: "attendance", severity: "error", message: "Curso no encontrado" }],
      };
    }

    const { data: studentsData, error: stError } = await supabase
      .from("students")
      .select("id, first_name, last_name, notes")
      .eq("course_id", courseId)
      .eq("user_id", user.id);

    if (stError) throw new Error(stError.message);

    const students: SigeStudentEntry[] = (studentsData || []).map((s: {
      id: string;
      first_name?: string;
      last_name?: string;
      notes?: string;
    }) => {
      let rut = "";
      if (s.notes) {
        const match = s.notes.match(/(\d{1,2}\.?\d{3}\.?\d{3}-[\dkK])/);
        if (match) rut = match[1];
      }

      return {
        studentId: s.id,
        rut,
        firstName: s.first_name || "Estudiante",
        lastName: s.last_name || "Sin Apellido",
        attendanceDays: 20,
        totalDays: 20,
      };
    });

    const input: SigeAttendanceExportInput = {
      courseName: course.name,
      schoolName: course.school_name,
      academicYear,
      month,
      totalSchoolDays: 20,
      students,
    };

    return generateSigeAsistenciaCsv(input);
  } catch (err: unknown) {
    console.error("[SigeExport] Error generating attendance SIGE CSV:", safeErrorInfo(err));
    return {
      success: false,
      filename: "",
      mimeType: "",
      content: "",
      rowCount: 0,
      validRutsCount: 0,
      invalidRutsCount: 0,
      issues: [{ studentId: "", studentName: "", field: "attendance", severity: "error", message: "Error interno" }],
    };
  }
}
