import type { DataAvailabilityStatus } from "@/lib/data-availability";
/**
 * PROFE A+ — Early Warning Physical Evaluator Service
 * Per Prompt Maestro v18 §180, SRC02.MF09, SRC02.MF05, SRC10.SOL.MISUSE
 *
 * Connects physical database tables with computeCompositeRiskScore:
 * - Reads actual grades (gradebook_entries, assessment_submissions)
 * - Reads actual attendance (evaluation_students)
 * - Reads actual task status (evaluation_students.submission_status, teacher_tasks)
 * - Applies INVARIANT §180: multi-factor gating (min 2 flagged sources)
 * - Non-stigmatizing: neutral pedagogical terminology (Acompañamiento, Seguimiento, Atención, Prioritario)
 * - Full explainability: stores structured factors in metadata for teacher transparency
 * - Tenant isolated: all queries scoped strictly to user_id
 */

import { SupabaseClient } from "@supabase/supabase-js";
import { computeCompositeRiskScore } from "./early-warning-service";
import type { RiskSignal, MultiFactorRiskScore } from "./early-warning-types";

export interface EarlyWarningFactorExplanation {
  source: string;
  label: string;
  detail: string;
  score: number;
}

export interface EarlyWarningAlertMetadata {
  isMultiFactor: boolean;
  compositeScore: number;
  riskLevel: string;
  attentionLabel: string;
  flaggedSourcesCount: number;
  factors: EarlyWarningFactorExplanation[];
  computedAt: string;
  dataAvailability?: {
    status: DataAvailabilityStatus;
    unavailableSources: string[];
  };
}

export interface EvaluateEarlyWarningResult {
  studentsEvaluated: number;
  alertsCreated: number;
  alertsExisting: number;
  alertsResolved: number;
  scores: Array<{
    studentId: string;
    studentName: string;
    courseName: string;
    score: MultiFactorRiskScore;
    exceeded: boolean;
    dataAvailability?: DataAvailabilityStatus;
    unavailableSources?: string[];
  }>;
}

export async function evaluateEarlyWarningSignalsForTeacher(
  supabase: SupabaseClient,
  userId: string,
  options?: { courseId?: string; studentId?: string }
): Promise<EvaluateEarlyWarningResult> {
  // 1. Fetch active students with their courses
  let studentQuery = supabase
    .from("students")
    .select("id, course_id, first_name, last_name, courses:course_id(id, name)")
    .eq("user_id", userId);

  if (options?.courseId) {
    studentQuery = studentQuery.eq("course_id", options.courseId);
  }
  if (options?.studentId) {
    studentQuery = studentQuery.eq("id", options.studentId);
  }

  const { data: studentsRaw, error: studentErr } = await studentQuery;
  if (studentErr) throw new Error(`Error fetching students: ${studentErr.message}`);

  type StudentRecord = {
    id: string;
    course_id: string;
    first_name: string;
    last_name: string | null;
    courses: { id: string; name: string } | null;
  };

  const students = (studentsRaw ?? []) as unknown as StudentRecord[];

  let alertsCreated = 0;
  let alertsExisting = 0;
  let alertsResolved = 0;
  const scoreResults: EvaluateEarlyWarningResult["scores"] = [];

  for (const student of students) {
    const studentName = `${student.first_name}${student.last_name ? ` ${student.last_name}` : ""}`;
    const courseName = student.courses?.name ?? "Curso general";

    // 2. Collect signals for this student
    const signals: RiskSignal[] = [];
    const factorExplanations: EarlyWarningFactorExplanation[] = [];
    const nowIso = new Date().toISOString();

    const unavailableSources: string[] = [];

    // ── Signal A: ACADEMIC_PERFORMANCE ───────────────────────────────────────
    const { data: gradesRaw, error: gradesErr } = await supabase
      .from("gradebook_entries")
      .select("grade_numeric, grade_text")
      .eq("user_id", userId)
      .eq("student_id", student.id);

    if (gradesErr) {
      unavailableSources.push("ACADEMIC_PERFORMANCE");
    }

    const validGrades = (gradesRaw ?? [])
      .map((g: { grade_numeric: number | null }) => g.grade_numeric)
      .filter((n: number | null): n is number => n !== null && !isNaN(n));

    if (validGrades.length > 0) {
      const isChileScale = Math.max(...validGrades) <= 7.0;
      const average = validGrades.reduce((a: number, b: number) => a + b, 0) / validGrades.length;
      const roundedAvg = Math.round(average * 10) / 10;

      let lowCount = 0;
      let riskVal = 10;

      if (isChileScale) {
        lowCount = validGrades.filter((g: number) => g < 4.0).length;
        if (roundedAvg < 4.0) {
          // Failing average: high concern (70 - 100)
          riskVal = Math.min(100, 70 + lowCount * 10);
        } else if (roundedAvg < 4.5 && lowCount > 0) {
          // Borderline with low grades: moderate concern (40 - 55)
          riskVal = Math.min(55, 35 + lowCount * 10);
        } else if (lowCount > 0) {
          // Passing average but isolated low grade: low concern (30)
          riskVal = 30;
        } else {
          riskVal = 10;
        }
      } else {
        lowCount = validGrades.filter((g: number) => g < 60).length;
        if (roundedAvg < 60) {
          riskVal = Math.min(100, Math.round(100 - roundedAvg * 0.6));
        } else if (lowCount > 0) {
          riskVal = 35;
        } else {
          riskVal = 10;
        }
      }

      const signal: RiskSignal = {
        signal_id: `sig_acad_${student.id}_${Date.now()}`,
        student_id: student.id,
        course_id: student.course_id,
        source: "ACADEMIC_PERFORMANCE",
        risk_value: riskVal,
        raw_data: {
          scores: validGrades,
          average_score: roundedAvg,
          consecutive_low_count: lowCount,
        },
        observed_at: nowIso,
        window_start: nowIso,
        window_end: nowIso,
      };
      signals.push(signal);

      if (riskVal >= 60) {
        factorExplanations.push({
          source: "ACADEMIC_PERFORMANCE",
          label: "Rendimiento académico",
          detail: `Promedio actual ${roundedAvg}${lowCount > 0 ? ` con ${lowCount} calificación(es) insuficiente(s)` : ""}`,
          score: riskVal,
        });
      }
    }

    // ── Signal B: ATTENDANCE ──────────────────────────────────────────────────
    const { data: attendanceRaw, error: attErr } = await supabase
      .from("evaluation_students")
      .select("attendance_status")
      .eq("user_id", userId)
      .eq("student_id", student.id);

    if (attErr) {
      unavailableSources.push("ATTENDANCE");
    }

    const attendanceRecords = attendanceRaw ?? [];
    if (attendanceRecords.length > 0) {
      const totalSessions = attendanceRecords.length;
      const absences = attendanceRecords.filter(
        (r: { attendance_status: string }) => r.attendance_status === "absent"
      ).length;
      const absenceRate = Math.round((absences / totalSessions) * 100);

      let riskVal = 5;
      if (absences >= 2 || absenceRate >= 30) {
        // High concern (65 - 100)
        riskVal = Math.min(100, 60 + absences * 15);
      } else if (absences === 1) {
        // Single absence: mild concern (35) — NOT triggering threshold alone
        riskVal = 35;
      } else {
        riskVal = 5;
      }

      const signal: RiskSignal = {
        signal_id: `sig_att_${student.id}_${Date.now()}`,
        student_id: student.id,
        course_id: student.course_id,
        source: "ATTENDANCE",
        risk_value: riskVal,
        raw_data: {
          total_absences: absences,
          absence_rate_percent: absenceRate,
        },
        observed_at: nowIso,
        window_start: nowIso,
        window_end: nowIso,
      };
      signals.push(signal);

      if (riskVal >= 50) {
        factorExplanations.push({
          source: "ATTENDANCE",
          label: "Asistencia a evaluaciones",
          detail: `${absences} inasistencia(s) registrada(s) (${absenceRate}% del total evaluado)`,
          score: riskVal,
        });
      }
    }

    // ── Signal C: TASK_COMPLETION ─────────────────────────────────────────────
    const { count: missingSubsCount, data: missingSubs, error: subsErr } = await supabase
      .from("evaluation_students")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("student_id", student.id)
      .eq("submission_status", "missing");

    const { count: openTasksCount, data: openTasks, error: tasksErr } = await supabase
      .from("teacher_tasks")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("student_id", student.id)
      .in("status", ["open", "in_progress"]);

    if (subsErr || tasksErr) {
      unavailableSources.push("TASK_COMPLETION");
    }

    const resolvedSubsCount = typeof missingSubsCount === "number"
      ? missingSubsCount
      : (Array.isArray(missingSubs) ? missingSubs.length : 0);

    const resolvedTasksCount = typeof openTasksCount === "number"
      ? openTasksCount
      : (Array.isArray(openTasks) ? openTasks.length : 0);

    // If either query failed, do NOT collapse error to 0 or emit a false zero-risk signal
    if (!subsErr && !tasksErr) {
      const missingDeliverablesCount = resolvedSubsCount + resolvedTasksCount;
      if (missingDeliverablesCount > 0) {
        const riskVal = Math.min(100, 40 + missingDeliverablesCount * 25);
        const signal: RiskSignal = {
          signal_id: `sig_task_${student.id}_${Date.now()}`,
          student_id: student.id,
          course_id: student.course_id,
          source: "TASK_COMPLETION",
          risk_value: riskVal,
          raw_data: {
            pending_tasks: missingDeliverablesCount,
          },
          observed_at: nowIso,
          window_start: nowIso,
          window_end: nowIso,
        };
        signals.push(signal);

        if (riskVal >= 60) {
          factorExplanations.push({
            source: "TASK_COMPLETION",
            label: "Entregas y tareas",
            detail: `${missingDeliverablesCount} entrega(s) o tarea(s) pendiente(s)`,
            score: riskVal,
          });
        }
      }
    }

    const studentAvailabilityStatus: DataAvailabilityStatus =
      unavailableSources.length === 3
        ? "UNAVAILABLE"
        : unavailableSources.length > 0
          ? "PARTIAL"
          : "COMPLETE";

    if (unavailableSources.length > 0) {
      factorExplanations.push({
        source: "DATA_AVAILABILITY",
        label: "Disponibilidad de fuentes",
        detail: `Fuentes de datos no disponibles temporalmente: ${unavailableSources.join(
          ", "
        )}. No inferir ausencia de riesgo.`,
        score: 0,
      });
    }

    // ── Gating: Need at least one signal to score ───────────────────────────
    if (signals.length === 0) {
      scoreResults.push({
        studentId: student.id,
        studentName,
        courseName,
        score: {
          score_id: `score_${student.id}_${Date.now()}`,
          student_id: student.id,
          course_id: student.course_id,
          tenant_id: userId,
          composite_score: 0,
          risk_level: "LOW",
          signal_scores: [],
          flagged_sources_count: 0,
          min_sources_for_alert: 2,
          exceeds_threshold: false,
          computed_at: nowIso,
          valid_until: nowIso,
        },
        exceeded: false,
        dataAvailability: studentAvailabilityStatus,
        unavailableSources,
      });
      continue;
    }

    // ── 3. Compute Composite Multi-Factor Score ───────────────────────────────
    const multiFactorScore = computeCompositeRiskScore(signals, {
      alert_threshold: 60,
      min_flagged_sources: 2, // INVARIANT §180: Requires min 2 sources exceeding individual thresholds
    });

    const dedupeKey = `multi_factor_risk:${student.id}:${student.course_id}`;

    scoreResults.push({
      studentId: student.id,
      studentName,
      courseName,
      score: multiFactorScore,
      exceeded: multiFactorScore.exceeds_threshold,
      dataAvailability: studentAvailabilityStatus,
      unavailableSources,
    });

    // ── 4. Persist or Resolve in public.alerts ─────────────────────────────────
    if (multiFactorScore.exceeds_threshold) {
      let severity: "critical" | "warning" | "info" = "warning";
      let attentionLabel = "Atención";

      if (multiFactorScore.risk_level === "CRITICAL") {
        severity = "critical";
        attentionLabel = "Prioritario";
      } else if (multiFactorScore.risk_level === "HIGH") {
        severity = "warning";
        attentionLabel = "Atención";
      } else {
        severity = "info";
        attentionLabel = "Seguimiento";
      }

      const factorDescriptions = factorExplanations.map((f) => f.detail).join("; ");
      const description = `Factores detectados: ${factorDescriptions}. Requiere revisión formativa.`;
      const recommendedAction =
        "Revisar situación formativa con el estudiante y evaluar contacto con el apoderado para coordinar apoyo.";

      const metadata: EarlyWarningAlertMetadata = {
        isMultiFactor: true,
        compositeScore: multiFactorScore.composite_score,
        riskLevel: multiFactorScore.risk_level,
        attentionLabel,
        flaggedSourcesCount: multiFactorScore.flagged_sources_count,
        factors: factorExplanations,
        computedAt: nowIso,
        dataAvailability: {
          status: studentAvailabilityStatus,
          unavailableSources,
        },
      };

      // Check if already exists
      const { data: existing } = await supabase
        .from("alerts")
        .select("id, status")
        .eq("user_id", userId)
        .eq("dedupe_key", dedupeKey)
        .single();

      if (existing) {
        const isCurrentOpen = existing.status === "open" || existing.status === "in_progress";
        await supabase
          .from("alerts")
          .update({
            severity,
            title: "Señales de acompañamiento detectadas",
            description,
            recommended_action: recommendedAction,
            metadata,
            updated_at: nowIso,
            ...(isCurrentOpen ? {} : { status: "open", resolved_at: null }),
          })
          .eq("id", existing.id)
          .eq("user_id", userId);

        if (isCurrentOpen) {
          alertsExisting++;
        } else {
          alertsCreated++;
        }
      } else {
        const { error: insertErr } = await supabase.from("alerts").insert({
          user_id: userId,
          course_id: student.course_id,
          student_id: student.id,
          alert_type: "multi_factor_risk",
          severity,
          status: "open",
          title: "Señales de acompañamiento detectadas",
          description,
          recommended_action: recommendedAction,
          dedupe_key: dedupeKey,
          metadata,
          created_at: nowIso,
          updated_at: nowIso,
        });

        if (insertErr && !insertErr.message.includes("duplicate key")) {
          throw new Error(`Failed to insert multi-factor alert: ${insertErr.message}`);
        }
        alertsCreated++;
      }
    } else {
      // Condition does not exceed multi-factor threshold.
      // INVARIANT: Auto-resolve ONLY if data availability was COMPLETE!
      // A query failure or partial data must NEVER falsely clear or resolve active alerts!
      if (studentAvailabilityStatus === "COMPLETE") {
        const { data: existing } = await supabase
          .from("alerts")
          .select("id, status")
          .eq("user_id", userId)
          .eq("dedupe_key", dedupeKey)
          .single();

        if (existing && (existing.status === "open" || existing.status === "in_progress")) {
          await supabase
            .from("alerts")
            .update({
              status: "resolved",
              resolved_at: nowIso,
              updated_at: nowIso,
            })
            .eq("id", existing.id)
            .eq("user_id", userId);

          alertsResolved++;
        }
      }
    }
  }

  return {
    studentsEvaluated: students.length,
    alertsCreated,
    alertsExisting,
    alertsResolved,
    scores: scoreResults,
  };
}
