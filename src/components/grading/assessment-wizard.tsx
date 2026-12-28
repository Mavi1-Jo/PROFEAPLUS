"use client";

import { useState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Loader2, Sparkles, Save, ThumbsUp, AlertTriangle, MessageCircle, CheckCircle, Bot, UserCheck, Send, BookOpen, ShieldCheck } from "lucide-react";
import { saveAssessment } from "@/app/actions/assessments";
import { runGradingAgent, approveAndSyncGradingAction } from "@/app/actions/grading";
import { createGradingRecord, updateGradingReview } from "@/app/actions/grading-persistence";
import { useAuth } from "@/hooks/use-auth";
import { AuthRequiredDialog } from "@/components/auth/auth-required-dialog";
import { parseGradeInput, prefillGradeInput } from "@/lib/grading/grade-input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { isAuthError } from "@/lib/auth-errors";
import { AI_TRUNCATION_MARKER, DATA_LIMITS } from "@/lib/data-limits";
import { ContentLimitNotice } from "@/components/shared/content-limit-notice";
import { SafeModeNotice } from "@/components/ai-safety/safe-mode-notice";
import { safeErrorInfo } from "@/lib/ai/user-facing-error";
import Link from "next/link";

interface Course {
  id: string;
  name: string;
  level: string | null;
}

interface Rubric {
  id: string;
  name: string;
  criteria_json: { name: string; description: string; maxPoints: number }[];
}

interface Student {
  id: string;
  first_name: string;
  last_name: string;
}

interface AISuggestion {
  suggested_grade: string;
  justification: string;
  strengths: string[];
  improvements: string[];
  feedback_for_student: string;
}

interface Evaluation {
  id: string;
  title: string;
  courses: { id: string; name: string } | null;
  status: string;
}

interface AssessmentWizardProps {
  courses: Course[];
  rubrics: Rubric[];
  evaluations: Evaluation[];
}

interface UploadedAttachment {
  id: string;
  name: string;
  size: number;
  mimeType: string;
  bytes: Uint8Array;
}

export function AssessmentWizard({ courses, rubrics, evaluations }: AssessmentWizardProps) {
  // Steps: 1=Config, 2=Student input, 3=HITL Review, 4=Final Result
  const [step, setStep] = useState(1);
  const [courseId, setCourseId] = useState("");
  const [studentId, setStudentId] = useState("");
  const [rubricId, setRubricId] = useState("");
  const [title, setTitle] = useState("");
  const [inputText, setInputText] = useState("");
  const [uploadedAttachments, setUploadedAttachments] = useState<UploadedAttachment[]>([]);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingStudents, setLoadingStudents] = useState(false);
  const [suggestion, setSuggestion] = useState<AISuggestion | null>(null);
  const [finalGrade, setFinalGrade] = useState("");
  const [saving, setSaving] = useState(false);
  const [authDialogOpen, setAuthDialogOpen] = useState(false);
  const { isAuthenticated, isLoading } = useAuth();
  const idempotencyKeyRef = useRef<string | null>(null);
  const lastPayloadRef = useRef<string | null>(null);
  const resumeIdempotencyKeyRef = useRef<string | null>(null);
  const lastResumePayloadRef = useRef<string | null>(null);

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
  const [currentGradingRecordId, setCurrentGradingRecordId] = useState<string | null>(null);
  const [confirmDialogOpen, setConfirmDialogOpen] = useState(false);

  useEffect(() => {
    // PROFEA-277: al cambiar de curso no se arrastra el alumno ni la lista del anterior.
    setStudents([]);
    setStudentId("");
    if (!courseId) {
      setLoadingStudents(false);
      return;
    }
    let cancelled = false;
    async function fetchStudents() {
      setLoadingStudents(true);
      try {
        const res = await fetch(`/api/students?courseId=${courseId}`);
        const data = await res.json();
        if (cancelled) return;
        setStudents(data || []);
      } catch {
        if (!cancelled) setStudents([]);
      } finally {
        if (!cancelled) setLoadingStudents(false);
      }
    }
    fetchStudents();
    return () => {
      cancelled = true;
    };
  }, [courseId]);

  // Auto-scroll agent logs
  useEffect(() => {
    logsEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [agentLogs]);

  const selectedRubric = rubrics.find((r) => r.id === rubricId);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!requireAuth()) return;
    if (!courseId) {
      toast.error("Selecciona un curso antes de adjuntar archivos.");
      e.target.value = "";
      return;
    }

    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    if (uploadedAttachments.length + files.length > 5) {
      toast.error("Puedes adjuntar un máximo de 5 archivos por evaluación.");
      e.target.value = "";
      return;
    }

    setUploadingFile(true);

    for (const file of files) {
      const mime = file.type.toLowerCase().trim();
      if (!mime.startsWith("image/") && mime !== "application/pdf") {
        toast.error(`El archivo ${file.name} no es válido. Sube imágenes o PDFs.`);
        continue;
      }

      if (file.size > 10 * 1024 * 1024) {
        toast.error(`El archivo ${file.name} supera el límite de 10 MB.`);
        continue;
      }

      try {
        const arrayBuf = await file.arrayBuffer();
        const bytes = new Uint8Array(arrayBuf);
        const fileId = typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `att-${Date.now()}-${Math.random().toString(36).substring(2)}`;

        setUploadedAttachments((prev) => [
          ...prev,
          {
            id: fileId,
            name: file.name,
            size: file.size,
            mimeType: mime,
            bytes,
          },
        ]);

        toast.success(`Archivo ${file.name} preparado de forma privada.`);
      } catch (err) {
        toast.error(`No pudimos leer ${file.name} de forma segura.`);
      }
    }

    setUploadingFile(false);
    e.target.value = "";
  };

  const removeFile = (index: number) => {
    setUploadedAttachments((prev) => prev.filter((_, i) => i !== index));
  };

  // --- MULTIAGENT EVALUATION ---
  async function handleEvaluate() {
    if (!requireAuth()) return;
    if ((!inputText || inputText.length < 10) && uploadedAttachments.length === 0) {
      toast.error("Escribe la respuesta del alumno o adjunta un archivo.");
      return;
    }

    setLoading(true);
    // PROFEA-967: una correccion nueva no reutiliza el registro de la anterior.
    setCurrentGradingRecordId(null);
    setRegistered(false);
    setAgentLogs([]);
    setAgentStep("Iniciando sistema multiagente...");
    setDraftSuggestion(null);

    const newThreadId = `grading-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    setThreadId(newThreadId);
    setStep(3); // Move to the HITL review step immediately to show progress

    const currentPayload = JSON.stringify({
      courseId,
      studentId,
      rubricId,
      title,
      inputText,
      targetEvaluationId,
      attachments: uploadedAttachments.map((a) => `${a.name}-${a.size}`),
    });

    if (!idempotencyKeyRef.current || lastPayloadRef.current !== currentPayload) {
      idempotencyKeyRef.current = crypto.randomUUID();
      lastPayloadRef.current = currentPayload;
    }
    const currentIdempotencyKey = idempotencyKeyRef.current;

    try {
      const stream = await runGradingAgent(
        newThreadId,
        {
          title: title || "Evaluación",
          courseLevel: courses.find((c) => c.id === courseId)?.level || "",
          courseId: courseId || undefined,
          studentId: studentId || undefined,
          evaluationId: targetEvaluationId || undefined,
          rubricCriteria: selectedRubric?.criteria_json || [],
          studentResponse: inputText,
          attachments: uploadedAttachments.map((a) => ({
            bytes: a.bytes,
            mimeType: a.mimeType,
            filename: a.name,
          })),
        },
        undefined,
        { idempotencyKey: currentIdempotencyKey }
      );

      for await (const chunk of stream) {
        if (chunk.error) {
          toast.error(chunk.error);
          setStep(2);
          setLoading(false);
          return;
        }

        const { status, step: stepMsg, draft } = chunk;

        if (stepMsg) {
          setAgentStep(stepMsg);
          setAgentLogs((prev) => [...prev, stepMsg]);
        }

        if (draft) {
          setDraftSuggestion(draft);
        }

        if (status === "requires_human_approval") {
          setIsResuming(false);
          setLoading(false);
          toast.info("Revisión completada. Por favor valida el borrador.");
          return;
        }

        if (status === "completed") {
          setSuggestion(draft ?? null);
          setFinalGrade(prefillGradeInput(draft?.suggested_grade ?? ""));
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
        setLoading(false);
        return;
      }
      console.error("Agent error:", safeErrorInfo(e));
      toast.error("Ocurrió un error al procesar la evaluación.");
      setStep(2);
      setLoading(false);
    }
  }

  async function handleResumeAgent(feedbackText: string) {
    if (!requireAuth()) return;
    if (!threadId) return;
    setIsResuming(true);

    const currentResumePayload = JSON.stringify({ threadId, feedbackText });
    if (!resumeIdempotencyKeyRef.current || lastResumePayloadRef.current !== currentResumePayload) {
      resumeIdempotencyKeyRef.current = crypto.randomUUID();
      lastResumePayloadRef.current = currentResumePayload;
    }
    const currentResumeKey = resumeIdempotencyKeyRef.current;

    try {
      const stream = await runGradingAgent(threadId, null, feedbackText, { idempotencyKey: currentResumeKey });

      for await (const chunk of stream) {
        if (chunk.error) {
          toast.error(chunk.error);
          setIsResuming(false);
          return;
        }

        const { status, step: stepMsg, draft } = chunk;

        if (stepMsg) {
          setAgentStep(stepMsg);
          setAgentLogs((prev) => [...prev, stepMsg]);
        }

        if (draft) {
          setDraftSuggestion(draft);
        }

        if (status === "requires_human_approval") {
          setIsResuming(false);
          toast.info("Borrador actualizado. Revisa nuevamente.");
          return;
        }

        if (status === "completed") {
          setSuggestion(draft ?? null);
          setFinalGrade(prefillGradeInput(draft?.suggested_grade ?? ""));
          setStep(4);
          toast.success("¡Evaluación finalizada!");
          idempotencyKeyRef.current = null;
          lastPayloadRef.current = null;
          resumeIdempotencyKeyRef.current = null;
          lastResumePayloadRef.current = null;
          return;
        }
      }
    } catch (e) {
      if (isAuthError(e)) {
        setAuthDialogOpen(true);
        return;
      }
      console.error("Resume agent error:", safeErrorInfo(e));
      toast.error("Error al procesar tu feedback.");
    } finally {
      setIsResuming(false);
      setHumanComment("");
    }
  }

  async function handleRegisterInGradebook() {
    if (!requireAuth()) return;
    if (!suggestion || !studentId || !targetEvaluationId) return;
    const gradeNum = parseGradeInput(finalGrade);
    if (gradeNum === null) {
      toast.error("Escribe la nota final como número, por ejemplo 5,5.");
      return;
    }
    setRegistering(true);
    try {
      let recId = currentGradingRecordId;
      if (!recId) {
        const created = await createGradingRecord({
          courseId,
          studentId,
          evaluationId: targetEvaluationId,
          rubricId: rubricId || null,
          inputType: "ai",
          aiDraftFeedback: suggestion.feedback_for_student || "",
          suggestedScore: gradeNum,
        });
        if (!created.ok) {
          toast.error("No se pudo iniciar la aprobación.");
          return;
        }
        recId = created.data.id;
        setCurrentGradingRecordId(recId);
      }

      // PROFEA-967: la base exige la retroalimentacion revisada por el docente antes de aprobar.
      const reviewed = await updateGradingReview(recId, {
        teacherEditedFeedback: suggestion.feedback_for_student,
      });
      if (!reviewed.ok) {
        toast.error("No se pudo guardar tu revisión. Inténtalo nuevamente.");
        return;
      }

      const res = await approveAndSyncGradingAction({
        gradingRecordId: recId,
        approvedScore: gradeNum,
      });

      if (res.success) {
        setRegistered(true);
        setConfirmDialogOpen(false);
        toast.success("La corrección fue aprobada y la calificación quedó registrada.");
      } else {
        toast.error(res.error || "No se pudo aprobar y registrar la calificación. Inténtalo nuevamente.");
      }
    } catch (e) {
      if (isAuthError(e)) {
        setAuthDialogOpen(true);
        return;
      }
      toast.error(e instanceof Error ? e.message : "No se pudo aprobar y registrar la calificación. Inténtalo nuevamente.");
    } finally {
      setRegistering(false);
    }
  }

  async function handleSave() {
    if (!requireAuth()) return;
    if (!suggestion) return;
    if (!studentId) {
      toast.error("Selecciona un alumno antes de guardar.");
      return;
    }
    if (!targetEvaluationId) {
      toast.error("Selecciona una evaluación antes de guardar.");
      return;
    }
    if (finalGrade.trim() !== "" && parseGradeInput(finalGrade) === null) {
      toast.error("Escribe la nota final como número, por ejemplo 5,5.");
      return;
    }
    setSaving(true);
    try {
      await saveAssessment({
        courseId,
        studentId: studentId || null,
        evaluationId: targetEvaluationId,
        rubricId: rubricId || null,
        title: title || "Evaluación",
        inputText: uploadedAttachments.length > 0 ? `${inputText}\n[+ ${uploadedAttachments.length} archivos procesados en privado]` : inputText,
        aiSuggestionJson: suggestion as unknown as Record<string, unknown>,
        finalGrade,
      });
      toast.success("Evaluación guardada.");
      // Reset
      setStep(1);
      setSuggestion(null);
      setDraftSuggestion(null);
      setInputText("");
      setSelectedFilesCount(0);
      setUploadedAttachments([]);
      setTitle("");
    } catch (e) {
      if (isAuthError(e)) {
        setAuthDialogOpen(true);
        return;
      }
      toast.error("No se pudo guardar la evaluación.");
    } finally {
      setSaving(false);
    }
  }

  const [selectedFilesCount, setSelectedFilesCount] = useState(0);

  const authDialog = (
    <AuthRequiredDialog
      open={authDialogOpen}
      onOpenChange={setAuthDialogOpen}
      title="Inicia sesión para evaluar"
      description="Para usar el asistente de evaluación con IA y guardar los resultados en tu cuenta de Profe A+, por favor inicia sesión."
    />
  );

  // --- STEP 1: CONFIGURATION ---
  if (step === 1) {
    return (
      <>
        {authDialog}
        <Card className="max-w-2xl mx-auto shadow-sm">
          <CardHeader>
            <CardTitle className="text-xl font-bold flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-indigo-600" />
              Nueva Evaluación con IA
            </CardTitle>
            <CardDescription>Configura los parámetros para evaluar una respuesta.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="title">Título de la Evaluación</Label>
              <Input
                id="title"
                placeholder="Ej: Prueba 1 - Comprensión Lectora"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="course">Curso *</Label>
                <select
                  id="course"
                  className="w-full h-10 px-3 rounded-md border border-input bg-background text-sm"
                  value={courseId}
                  onChange={(e) => setCourseId(e.target.value)}
                >
                  <option value="">Selecciona un curso</option>
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} {c.level ? `(${c.level})` : ""}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="student">Alumno (Opcional)</Label>
                <select
                  id="student"
                  className="w-full h-10 px-3 rounded-md border border-input bg-background text-sm"
                  value={studentId}
                  onChange={(e) => setStudentId(e.target.value)}
                  disabled={!courseId || loadingStudents}
                >
                  <option value="">{loadingStudents ? "Cargando alumnos..." : "Selecciona un alumno"}</option>
                  {students.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.first_name} {s.last_name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="rubric">Rúbrica (Opcional)</Label>
                <select
                  id="rubric"
                  className="w-full h-10 px-3 rounded-md border border-input bg-background text-sm"
                  value={rubricId}
                  onChange={(e) => setRubricId(e.target.value)}
                >
                  <option value="">Sin rúbrica (Evaluación general)</option>
                  {rubrics.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="eval">Evaluación en el libro de notas (Opcional)</Label>
                <select
                  id="eval"
                  className="w-full h-10 px-3 rounded-md border border-input bg-background text-sm"
                  value={targetEvaluationId}
                  onChange={(e) => setTargetEvaluationId(e.target.value)}
                >
                  <option value="">No registrar en el libro de notas por ahora</option>
                  {evaluations.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      {ev.title} {ev.courses?.name ? `(${ev.courses.name})` : ""}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </CardContent>
          <CardFooter className="flex justify-end">
            <Button
              type="button"
              onClick={() => {
                if (!courseId) {
                  toast.error("Selecciona un curso antes de continuar.");
                  return;
                }
                setStep(2);
              }}
              disabled={!courseId}
            >
              Siguiente →
            </Button>
          </CardFooter>
        </Card>
      </>
    );
  }

  // --- STEP 2: STUDENT INPUT & ATTACHMENT UPLOAD ---
  if (step === 2) {
    return (
      <>
        {authDialog}
        <Card className="max-w-2xl mx-auto shadow-sm">
          <CardHeader>
            <CardTitle className="text-xl font-bold">Respuesta del Estudiante</CardTitle>
            <CardDescription>Ingresa el texto o adjunta la imagen/PDF del desarrollo del alumno.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="input-text">Texto de la Respuesta</Label>
              <Textarea
                id="input-text"
                rows={6}
                placeholder="Escribe o pega aquí la respuesta del alumno..."
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
              />
            </div>

            <div className="flex flex-col gap-3">
              <Label className="text-muted-foreground">Archivos Adjuntos Privados (Máx. 5)</Label>

              {uploadedAttachments.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {uploadedAttachments.map((file, i) => (
                    <div
                      key={file.id}
                      className="flex items-center gap-2 bg-indigo-50 dark:bg-indigo-950/30 border border-indigo-100 dark:border-indigo-900 px-3 py-1.5 rounded-full text-sm text-indigo-700 dark:text-indigo-300"
                    >
                      <ShieldCheck className="w-3.5 h-3.5 text-indigo-600" />
                      <span className="truncate max-w-[200px]">{file.name}</span>
                      <button
                        type="button"
                        onClick={() => removeFile(i)}
                        className="text-indigo-400 hover:text-indigo-700 transition-colors ml-1"
                      >
                        <span className="sr-only">Quitar {file.name}</span>
                        ✕
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div>
                <input
                  type="file"
                  id="file-upload"
                  className="hidden"
                  multiple
                  accept="image/jpeg,image/png,application/pdf"
                  onChange={handleFileChange}
                  disabled={uploadingFile}
                />
                <Label
                  htmlFor="file-upload"
                  className={`inline-flex items-center justify-center rounded-md text-sm font-medium border border-border bg-card hover:bg-accent hover:text-accent-foreground h-9 px-4 py-2 cursor-pointer transition-colors ${
                    uploadingFile ? "opacity-50 cursor-not-allowed" : ""
                  }`}
                >
                  {uploadingFile ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin mr-2" /> Subiendo de forma privada...
                    </>
                  ) : (
                    "+ Adjuntar Imagen/PDF Privado"
                  )}
                </Label>
              </div>

              <p className="text-xs text-muted-foreground flex items-center gap-1 mt-1">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                Los archivos se almacenan en un espacio privado owner-scoped, se procesan localmente y se eliminan tras la extracción.
              </p>
            </div>

            <SafeModeNotice variant="yellow" compact={true} className="mt-4" />
          </CardContent>
          <CardFooter className="flex justify-between">
            <Button type="button" variant="outline" onClick={() => setStep(1)}>
              Atrás
            </Button>
            <Button type="button" onClick={handleEvaluate} disabled={loading || uploadingFile} className="gap-2">
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" /> Evaluando...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" /> Evaluar con IA
                </>
              )}
            </Button>
          </CardFooter>
        </Card>
      </>
    );
  }

  // --- STEP 3: HITL REVIEW ---
  if (step === 3) {
    return (
      <>
        {authDialog}
        <div className="space-y-4 max-w-3xl mx-auto">
          <Card className="shadow-sm border-indigo-200 dark:border-indigo-800">
            <CardHeader className="bg-indigo-50/50 dark:bg-indigo-950/30 rounded-t-xl border-b border-indigo-100 dark:border-indigo-900">
              <CardTitle className="text-indigo-700 dark:text-indigo-400 flex items-center gap-2 text-base">
                <Bot className="w-5 h-5" />
                Sistema Multiagente
              </CardTitle>
              <CardDescription>
                {loading || isResuming ? (
                  <span className="flex items-center gap-2">
                    <Loader2 className="w-3 h-3 animate-spin" /> {agentStep}
                  </span>
                ) : (
                  "Evaluación lista para tu revisión."
                )}
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-4">
              <div className="bg-muted/50 rounded-lg p-3 max-h-[180px] overflow-y-auto font-mono text-xs space-y-1 border border-border">
                {agentLogs.map((log, i) => (
                  <div key={i} className="text-muted-foreground">
                    <span className="text-muted-foreground/50 select-none">[{i + 1}] </span>
                    {log}
                  </div>
                ))}
                <div ref={logsEndRef} />
              </div>
            </CardContent>
          </Card>

          {draftSuggestion && !loading && (
            <Card className="shadow-sm border-amber-200 dark:border-amber-800">
              <CardHeader className="bg-amber-50/50 dark:bg-amber-950/30 rounded-t-xl border-b border-amber-100 dark:border-amber-900">
                <CardTitle className="text-amber-700 dark:text-amber-400 flex items-center gap-2">
                  <UserCheck className="w-5 h-5" />
                  Revisión del Profesor (Borrador)
                </CardTitle>
                <CardDescription>
                  Revisa el borrador generado por la IA. Puedes aprobarlo directamente o agregar correcciones pedagógicas.
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-6 space-y-5">
                <div className="flex items-center gap-4 p-4 bg-muted rounded-lg border border-border">
                  <div>
                    <Label className="text-xs text-muted-foreground uppercase tracking-wider">Calificación Sugerida</Label>
                    <div className="text-2xl font-bold text-indigo-600">{draftSuggestion.suggested_grade}</div>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label className="font-semibold text-sm">Retroalimentación para el Estudiante (Borrador)</Label>
                  <div className="p-3 bg-card rounded-md border border-border text-sm whitespace-pre-wrap">
                    {draftSuggestion.feedback_for_student}
                  </div>
                </div>

                <div className="space-y-2 pt-2 border-t border-border">
                  <Label htmlFor="human-comment" className="font-semibold text-sm">
                    ¿Quieres solicitar ajustes antes de finalizar?
                  </Label>
                  <Textarea
                    id="human-comment"
                    placeholder="Ej: Sé más empático en la retroalimentación, recalca el uso de puntuación..."
                    value={humanComment}
                    onChange={(e) => setHumanComment(e.target.value)}
                    rows={2}
                  />
                </div>
              </CardContent>
              <CardFooter className="flex justify-between bg-muted/30 rounded-b-xl border-t border-border pt-4">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => handleResumeAgent(humanComment)}
                  disabled={isResuming || !humanComment.trim()}
                  className="gap-2"
                >
                  {isResuming ? <Loader2 className="w-4 h-4 animate-spin" /> : <MessageCircle className="w-4 h-4" />}
                  Solicitar Ajustes
                </Button>

                <Button
                  type="button"
                  onClick={() => handleResumeAgent("")}
                  disabled={isResuming}
                  className="gap-2 bg-emerald-600 hover:bg-emerald-700 text-white"
                >
                  {isResuming ? <Loader2 className="w-4 h-4 animate-spin" /> : <ThumbsUp className="w-4 h-4" />}
                  Aprobar Borrador
                </Button>
              </CardFooter>
            </Card>
          )}
        </div>
      </>
    );
  }

  // --- STEP 4: FINAL RESULT ---
  if (step === 4 && suggestion) {
    return (
      <>
        {authDialog}
        <Card className="max-w-3xl mx-auto shadow-sm">
          <CardHeader>
            <CardTitle className="text-xl font-bold flex items-center gap-2">
              <CheckCircle className="w-5 h-5 text-emerald-600" />
              Resultado de la Evaluación
            </CardTitle>
            <CardDescription>Borrador revisado y aprobado por el profesor.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="flex items-center gap-4 p-4 bg-emerald-50 dark:bg-emerald-950/30 rounded-lg border border-emerald-200 dark:border-emerald-900">
              <div>
                <Label htmlFor="final-grade" className="text-xs text-emerald-800 dark:text-emerald-300 uppercase tracking-wider font-semibold">
                  Calificación Final Aprobada
                </Label>
                <Input
                  id="final-grade"
                  className="w-24 mt-1 font-bold text-lg"
                  value={finalGrade}
                  onChange={(e) => setFinalGrade(e.target.value)}
                />
                {parseGradeInput(finalGrade) === null && (
                  <p className="mt-1 text-xs text-amber-700 dark:text-amber-400">
                    {finalGrade.trim() === "" && suggestion.suggested_grade
                      ? `La IA sugirió: «${suggestion.suggested_grade}». Escribe la nota final como número, por ejemplo 5,5.`
                      : "Escribe solo el número, por ejemplo 5,5."}
                  </p>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <Label className="font-semibold">Justificación Pedagógica</Label>
              <div className="p-3 bg-muted rounded-md text-sm whitespace-pre-wrap">{suggestion.justification}</div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="font-semibold text-emerald-600">Fortalezas</Label>
                <ul className="list-disc list-inside space-y-1 text-sm bg-emerald-50/50 dark:bg-emerald-950/20 p-3 rounded-md border border-emerald-100 dark:border-emerald-900">
                  {suggestion.strengths.map((s, i) => (
                    <li key={i}>{s}</li>
                  ))}
                </ul>
              </div>

              <div className="space-y-2">
                <Label className="font-semibold text-amber-600">Aspectos a Mejorar</Label>
                <ul className="list-disc list-inside space-y-1 text-sm bg-amber-50/50 dark:bg-amber-950/20 p-3 rounded-md border border-amber-100 dark:border-amber-900">
                  {suggestion.improvements.map((imp, i) => (
                    <li key={i}>{imp}</li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="space-y-2">
              <Label className="font-semibold">Retroalimentación Final para el Alumno</Label>
              <Textarea
                rows={4}
                value={suggestion.feedback_for_student}
                onChange={(e) => setSuggestion({ ...suggestion, feedback_for_student: e.target.value })}
              />
            </div>
          </CardContent>
          <CardFooter className="flex flex-wrap justify-between gap-2">
            <Button type="button" variant="outline" onClick={() => setStep(2)}>
              Reevaluar
            </Button>
            <div className="flex items-center gap-2">
              {studentId && targetEvaluationId && (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={handleRegisterInGradebook}
                  disabled={registering || registered}
                  className="gap-2"
                >
                  <BookOpen className="w-4 h-4" />
                  {registered ? "Registrado en el libro de notas ✓" : registering ? "Registrando..." : "Aprobar y registrar en el libro de notas"}
                </Button>
              )}
              <Button type="button" onClick={handleSave} disabled={saving} className="gap-2">
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                Guardar
              </Button>
            </div>
          </CardFooter>
        </Card>
      </>
    );
  }

  return null;
}
