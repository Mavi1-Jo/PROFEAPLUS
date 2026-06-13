"use client";

import { useState, useEffect, useRef } from "react";
import { toast } from "sonner";
import { saveAssessment } from "@/app/actions/assessments";
import { runGradingAgent, approveAiGradingToGradebook } from "@/app/actions/grading";
import { useAuth } from "@/hooks/use-auth";
import { AuthRequiredDialog } from "@/components/auth/auth-required-dialog";
import { isAuthError } from "@/lib/auth-errors";
import {
  Course, Rubric, Student, AISuggestion, Evaluation, SelectedFile,
  Step1Config, Step2Input, Step3Review, Step4Results
} from "./wizard-steps";

interface AssessmentWizardProps {
  courses: Course[];
  rubrics: Rubric[];
  evaluations: Evaluation[];
}

export function AssessmentWizard({ courses, rubrics, evaluations }: AssessmentWizardProps) {
  // Steps: 1=Config, 2=Student input, 3=HITL Review, 4=Final Result
  const [step, setStep] = useState(1);
  const [courseId, setCourseId] = useState("");
  const [studentId, setStudentId] = useState("");
  const [rubricId, setRubricId] = useState("");
  const [title, setTitle] = useState("");
  const [inputText, setInputText] = useState("");
  const [selectedFiles, setSelectedFiles] = useState<SelectedFile[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingStudents, setLoadingStudents] = useState(false);
  const [suggestion, setSuggestion] = useState<AISuggestion | null>(null);
  const [finalGrade, setFinalGrade] = useState("");
  const [saving, setSaving] = useState(false);
  const [authDialogOpen, setAuthDialogOpen] = useState(false);
  const { isAuthenticated, isLoading } = useAuth();

  function requireAuth(): boolean {
    if (isLoading) {
      toast.info("Verificando sesión. Intenta nuevamente en un momento.");
      return false;
    }
    if (!isAuthenticated) {
      setAuthDialogOpen(true);
      return false;
    }
    return true;
  }

  // Multiagent state
  const [agentStep, setAgentStep] = useState("");
  const [agentLogs, setAgentLogs] = useState<string[]>([]);
  const [draftSuggestion, setDraftSuggestion] = useState<AISuggestion | null>(null);
  const [humanComment, setHumanComment] = useState("");
  const [threadId, setThreadId] = useState("");
  const [isResuming, setIsResuming] = useState(false);
  const logsEndRef = useRef<HTMLDivElement>(null);

  // Gradebook registration state
  const [targetEvaluationId, setTargetEvaluationId] = useState("");
  const [registering, setRegistering] = useState(false);
  const [registered, setRegistered] = useState(false);

  useEffect(() => {
    let active = true;
    if (!courseId) {
      setTimeout(() => {
        if (active) { setStudents([]); setStudentId(""); }
      }, 0);
      return () => { active = false; };
    }
    async function fetchStudents() {
      setLoadingStudents(true);
      try {
        const res = await fetch(`/api/students?courseId=${courseId}`);
        const data = await res.json();
        setStudents(data || []);
      } catch { setStudents([]); }
      finally { setLoadingStudents(false); }
    }
    fetchStudents();
  }, [courseId]);

  // Auto-scroll agent logs
  useEffect(() => {
    logsEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [agentLogs]);

  const selectedRubric = rubrics.find(r => r.id === rubricId);


  // --- MULTIAGENT EVALUATION ---
  async function handleEvaluate() {
    if (!requireAuth()) return;
    if ((!inputText || inputText.length < 10) && selectedFiles.length === 0) {
      toast.error("Escribe la respuesta del alumno o adjunta un archivo.");
      return;
    }
    
    setLoading(true);
    setAgentLogs([]);
    setAgentStep("Iniciando sistema multiagente...");
    setDraftSuggestion(null);
    
    const newThreadId = `grading-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    setThreadId(newThreadId);
    setStep(3); // Move to the HITL review step immediately to show progress
    
    try {
      const stream = await runGradingAgent(newThreadId, {
        title: title || "Evaluación",
        rubricCriteria: selectedRubric?.criteria_json || [],
        studentResponse: inputText,
        files: selectedFiles,
      });

      for await (const event of stream) {
        if ("error" in event) {
          toast.error(event.error as string);
          setStep(2);
          break;
        }

        const { status, step: stepMsg, draft } = event as { status?: string; step?: string; draft?: AISuggestion };
        
        if (stepMsg) {
          setAgentStep(stepMsg);
          setAgentLogs(prev => [...prev, stepMsg]);
        }

        if (draft) {
          setDraftSuggestion(draft);
        }

        if (status === "requires_human_approval") {
          // The graph has paused — waiting for the teacher
          setLoading(false);
          toast.info("Borrador listo. Revísalo antes de finalizar.");
          return; // Exit the loop, the teacher will resume manually
        }

        if (status === "completed") {
          // The graph finished (this happens on resume path)
          setSuggestion(draft ?? null);
          setFinalGrade(draft?.suggested_grade || "");
          setStep(4);
          setLoading(false);
          toast.success("¡Evaluación finalizada!");
          return;
        }
      }
    } catch (e) {
      if (isAuthError(e)) {
        setAuthDialogOpen(true);
        setStep(2);
        return;
      }
      console.error("Grading agent error:", e);
      toast.error("Error en el sistema de evaluación.");
      setStep(2);
    } finally {
      setLoading(false);
      setSelectedFiles([]);
    }
  }

  // --- RESUME AFTER HUMAN REVIEW ---
  async function handleResumeWithFeedback(feedback: string) {
    if (!requireAuth()) return;
    setIsResuming(true);
    setAgentStep("Procesando tu feedback...");
    setAgentLogs(prev => [...prev, `👨‍🏫 Profesor: "${feedback || 'Aprobado sin cambios'}"`]);
    
    try {
      const stream = await runGradingAgent(threadId, {}, feedback);

      for await (const event of stream) {
        if ("error" in event) {
          toast.error(event.error as string);
          break;
        }

        const { status, step: stepMsg, draft } = event as { status?: string; step?: string; draft?: AISuggestion };
        
        if (stepMsg) {
          setAgentStep(stepMsg);
          setAgentLogs(prev => [...prev, stepMsg]);
        }

        if (draft) {
          setDraftSuggestion(draft);
        }

        if (status === "requires_human_approval") {
          // Another round of review requested
          setIsResuming(false);
          toast.info("Borrador actualizado. Revisa nuevamente.");
          return;
        }

        if (status === "completed") {
          setSuggestion(draft ?? null);
          setFinalGrade(draft?.suggested_grade || "");
          setStep(4);
          toast.success("¡Evaluación finalizada!");
          return;
        }
      }
    } catch (e) {
      if (isAuthError(e)) {
        setAuthDialogOpen(true);
        return;
      }
      console.error("Resume agent error:", e);
      toast.error("Error al procesar tu feedback.");
    } finally {
      setIsResuming(false);
      setHumanComment("");
    }
  }

  async function handleRegisterInGradebook() {
    if (!requireAuth()) return;
    if (!suggestion || !studentId || !targetEvaluationId) return;
    setRegistering(true);
    try {
      const gradeNum = finalGrade ? parseFloat(finalGrade) : null;
      await approveAiGradingToGradebook({
        evaluationId: targetEvaluationId,
        studentId,
        gradeNumeric: gradeNum && !isNaN(gradeNum) ? gradeNum : null,
        gradeText: finalGrade || null,
        feedback: suggestion.feedback_for_student || null,
        aiSuggestionJson: suggestion,
      });
      setRegistered(true);
      toast.success("Nota registrada en el libro de notas.");
    } catch (e) {
      if (isAuthError(e)) {
        setAuthDialogOpen(true);
        return;
      }
      toast.error(e instanceof Error ? e.message : "Error al registrar la nota.");
    } finally {
      setRegistering(false);
    }
  }

  async function handleSave() {
    if (!requireAuth()) return;
    if (!suggestion) return;
    setSaving(true);
    try {
      await saveAssessment({
        courseId,
        studentId: studentId || null,
        rubricId: rubricId || null,
        title: title || "Evaluación",
        inputText: selectedFiles.length > 0 ? `${inputText}\n[+ ${selectedFiles.length} archivos adjuntos]` : inputText,
        aiSuggestionJson: suggestion as unknown as Record<string, unknown>,
        finalGrade,
      });
      toast.success("Evaluación guardada.");
      // Reset
      setStep(1);
      setSuggestion(null);
      setDraftSuggestion(null);
      setInputText("");
      setTitle("");
      setFinalGrade("");
      setSelectedFiles([]);
      setAgentLogs([]);
      setAgentStep("");
      setHumanComment("");
      setTargetEvaluationId("");
      setRegistered(false);
    } catch (e) {
      if (isAuthError(e)) {
        setAuthDialogOpen(true);
        return;
      }
      toast.error("Error al guardar.");
    } finally {
      setSaving(false);
    }
  }

  const authDialog = (
    <AuthRequiredDialog
      open={authDialogOpen}
      onOpenChange={setAuthDialogOpen}
      featureName="evaluación asistida con IA"
    />
  );

  // --- STEP 1: Configuration ---
  if (step === 1) {
    return <Step1Config
      authDialog={authDialog}
      title={title} setTitle={setTitle}
      courseId={courseId} setCourseId={setCourseId} courses={courses}
      studentId={studentId} setStudentId={setStudentId} students={students} loadingStudents={loadingStudents}
      rubricId={rubricId} setRubricId={setRubricId} rubrics={rubrics}
      onNext={() => setStep(2)}
    />;
  }

  // --- STEP 2: Student Input ---
  if (step === 2) {
    return <Step2Input
      authDialog={authDialog}
      inputText={inputText} setInputText={setInputText}
      selectedFiles={selectedFiles} setSelectedFiles={setSelectedFiles}
      onBack={() => setStep(1)}
      onEvaluate={handleEvaluate}
      loading={loading}
    />;
  }

  // --- STEP 3: HITL Review (Human-in-the-Loop) ---
  if (step === 3) {
    return <Step3Review
      authDialog={authDialog}
      loading={loading} isResuming={isResuming}
      agentStep={agentStep} agentLogs={agentLogs} logsEndRef={logsEndRef}
      draftSuggestion={draftSuggestion}
      humanComment={humanComment} setHumanComment={setHumanComment}
      onCancel={() => { setStep(1); setDraftSuggestion(null); setAgentLogs([]); }}
      onResumeWithFeedback={handleResumeWithFeedback}
    />;
  }

  // --- STEP 4: Final Results ---
  if (!suggestion) return null;

  return <Step4Results
    authDialog={authDialog}
    suggestion={suggestion}
    finalGrade={finalGrade} setFinalGrade={setFinalGrade}
    studentId={studentId} courseId={courseId}
    evaluations={evaluations}
    targetEvaluationId={targetEvaluationId} setTargetEvaluationId={setTargetEvaluationId}
    registering={registering} registered={registered} setRegistered={setRegistered}
    onRegisterInGradebook={handleRegisterInGradebook}
    onNewEvaluation={() => { setStep(1); setSuggestion(null); setDraftSuggestion(null); setAgentLogs([]); setTargetEvaluationId(""); setRegistered(false); }}
    onSave={handleSave}
    saving={saving}
  />;
}
