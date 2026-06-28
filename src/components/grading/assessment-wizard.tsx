"use client";

import { useState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Loader2, Sparkles, Save, ThumbsUp, AlertTriangle, MessageCircle, CheckCircle, Bot, UserCheck, Send, BookOpen } from "lucide-react";
import { saveAssessment } from "@/app/actions/assessments";
import { runGradingAgent, approveAiGradingToGradebook } from "@/app/actions/grading";
import { useAuth } from "@/hooks/use-auth";
import { AuthRequiredDialog } from "@/components/auth/auth-required-dialog";
import { isAuthError } from "@/lib/auth-errors";
import { AI_TRUNCATION_MARKER, DATA_LIMITS } from "@/lib/data-limits";
import { ContentLimitNotice } from "@/components/shared/content-limit-notice";
import { SafeModeNotice } from "@/components/ai-safety/safe-mode-notice";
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

export function AssessmentWizard({ courses, rubrics, evaluations }: AssessmentWizardProps) {
  // Steps: 1=Config, 2=Student input, 3=HITL Review, 4=Final Result
  const [step, setStep] = useState(1);
  const [courseId, setCourseId] = useState("");
  const [studentId, setStudentId] = useState("");
  const [rubricId, setRubricId] = useState("");
  const [title, setTitle] = useState("");
  const [inputText, setInputText] = useState("");
  const [selectedFiles, setSelectedFiles] = useState<{ name: string; type: string; base64: string }[]>([]);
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
    if (!courseId) { setStudents([]); setStudentId(""); return; }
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

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    
    files.forEach(file => {
      if (!file.type.startsWith("image/") && file.type !== "application/pdf") {
        toast.error(`El archivo ${file.name} no es válido. Sube imágenes o PDFs.`);
        return;
      }
      
      const reader = new FileReader();
      reader.onload = (event) => {
        const result = event.target?.result as string;
        if (result) {
          const base64Data = result.split(',')[1];
          setSelectedFiles(prev => [...prev, { name: file.name, type: file.type, base64: base64Data }]);
        }
      };
      reader.readAsDataURL(file);
    });
    
    e.target.value = '';
  };

  const removeFile = (index: number) => {
    setSelectedFiles(prev => prev.filter((_, i) => i !== index));
  };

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
    return (
      <>
        {authDialog}
        <Card className="shadow-sm">
        <CardHeader>
          <CardTitle>Paso 1: Configurar Evaluación</CardTitle>
          <CardDescription>Selecciona curso, alumno (opcional) y rúbrica (opcional).</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label>Título de la Evaluación</Label>
            <Input placeholder="Ej: Ensayo sobre la Independencia" value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Curso</Label>
            <select className="w-full border border-border rounded-md px-3 py-2 text-sm bg-card" value={courseId} onChange={(e) => setCourseId(e.target.value)}>
              <option value="">-- Selecciona --</option>
              {courses.map(c => <option key={c.id} value={c.id}>{c.name} {c.level ? `(${c.level})` : ""}</option>)}
            </select>
          </div>
          <div className="space-y-2">
            <Label>Alumno (Opcional)</Label>
            <select className="w-full border border-border rounded-md px-3 py-2 text-sm bg-card" value={studentId} onChange={(e) => setStudentId(e.target.value)} disabled={!courseId || loadingStudents}>
              <option value="">-- General --</option>
              {students.map(s => <option key={s.id} value={s.id}>{s.last_name}, {s.first_name}</option>)}
            </select>
          </div>
          <div className="space-y-2">
            <Label>Rúbrica (Opcional)</Label>
            <select className="w-full border border-border rounded-md px-3 py-2 text-sm bg-card" value={rubricId} onChange={(e) => setRubricId(e.target.value)}>
              <option value="">-- Sin rúbrica (evaluación general) --</option>
              {rubrics.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
            </select>
          </div>
        </CardContent>
        <CardFooter className="flex justify-end">
          <Button type="button" onClick={() => setStep(2)} disabled={!courseId}>Siguiente</Button>
        </CardFooter>
      </Card>
      </>
    );
  }

  // --- STEP 2: Student Input ---
  if (step === 2) {
    return (
      <>
        {authDialog}
      <Card className="shadow-sm">
        <CardHeader>
          <CardTitle>Paso 2: Respuesta del Alumno</CardTitle>
          <CardDescription>Pega el texto, o sube imágenes/PDF del trabajo del alumno.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Textarea
            placeholder="Pega aquí el texto de la respuesta del alumno (opcional si subes archivos)..."
            className="min-h-[160px] text-base resize-none"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
          />
          
          <div className="flex flex-col gap-3">
            <Label className="text-muted-foreground">Archivos Adjuntos</Label>
            
            {selectedFiles.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {selectedFiles.map((file, i) => (
                  <div key={i} className="flex items-center gap-2 bg-indigo-50 dark:bg-indigo-950/30 border border-indigo-100 dark:border-indigo-900 px-3 py-1.5 rounded-full text-sm text-indigo-700 dark:text-indigo-300">
                    <span className="truncate max-w-[200px]">{file.name}</span>
                    <button onClick={() => removeFile(i)} className="text-indigo-400 hover:text-indigo-700 transition-colors">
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
                accept="image/jpeg,image/png,image/webp,application/pdf"
                onChange={handleFileChange}
              />
              <Label 
                htmlFor="file-upload" 
                className="inline-flex items-center justify-center rounded-md text-sm font-medium border border-border bg-card hover:bg-accent hover:text-accent-foreground h-9 px-4 py-2 cursor-pointer transition-colors"
              >
                + Adjuntar Imagen/PDF
              </Label>
            </div>
          </div>
          
          <SafeModeNotice variant="yellow" compact={true} className="mt-4" />

        </CardContent>
        <CardFooter className="flex justify-between">
          <Button type="button" variant="outline" onClick={() => setStep(1)}>Atrás</Button>
          <Button type="button" onClick={handleEvaluate} disabled={loading} className="gap-2">
            {loading ? <><Loader2 className="w-4 h-4 animate-spin" /> Evaluando...</> : <><Sparkles className="w-4 h-4" /> Evaluar con IA</>}
          </Button>
        </CardFooter>
      </Card>
      </>
    );
  }

  // --- STEP 3: HITL Review (Human-in-the-Loop) ---
  if (step === 3) {
    return (
      <>
        {authDialog}
      <div className="space-y-4">
        {/* Agent Progress Card */}
        <Card className="shadow-sm border-indigo-200 dark:border-indigo-800">
          <CardHeader className="bg-indigo-50/50 dark:bg-indigo-950/30 rounded-t-xl border-b border-indigo-100 dark:border-indigo-900">
            <CardTitle className="text-indigo-700 dark:text-indigo-400 flex items-center gap-2 text-base">
              <Bot className="w-5 h-5" />
              Sistema Multiagente
            </CardTitle>
            <CardDescription>
              {loading || isResuming
                ? <span className="flex items-center gap-2"><Loader2 className="w-3 h-3 animate-spin" /> {agentStep}</span>
                : "Evaluación lista para tu revisión."
              }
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

        {/* Draft Preview + Human Review */}
        {draftSuggestion && !loading && (
          <Card className="shadow-sm border-amber-200 dark:border-amber-800">
            <CardHeader className="bg-amber-50/50 dark:bg-amber-950/30 rounded-t-xl border-b border-amber-100 dark:border-amber-900">
              <CardTitle className="text-amber-700 dark:text-amber-400 flex items-center gap-2">
                <UserCheck className="w-5 h-5" />
                Revisión del Profesor
              </CardTitle>
              <CardDescription>
                Este es el borrador generado por la IA. Puedes aprobarlo directamente o agregar comentarios para que los agentes lo mejoren.
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-6 space-y-5">
              {/* Draft Grade */}
              <div className="flex items-center gap-4 p-4 bg-muted rounded-lg border border-border">
                <div>
                  <Label className="text-sm text-muted-foreground uppercase tracking-wider">Nota Sugerida (Borrador)</Label>
                  <p className="text-3xl font-bold text-amber-600 dark:text-amber-400 mt-1">{draftSuggestion.suggested_grade}</p>
                </div>
              </div>

              {/* Draft Justification */}
              <div>
                <h4 className="font-semibold text-sm text-muted-foreground uppercase tracking-wider mb-2">Justificación</h4>
                <p className="text-sm text-foreground bg-muted p-3 rounded-md border border-border">{draftSuggestion.justification}</p>
              </div>

              <div className="grid md:grid-cols-2 gap-4">
                <div className="p-3 rounded-lg border bg-green-50/50 dark:bg-green-950/20">
                  <h4 className="font-semibold text-sm text-green-600 uppercase tracking-wider mb-2 flex items-center gap-1">
                    <ThumbsUp className="w-3.5 h-3.5" /> Fortalezas
                  </h4>
                  <ul className="list-disc list-inside text-sm text-foreground space-y-1">
                    {draftSuggestion.strengths.map((s, i) => <li key={i}>{s}</li>)}
                  </ul>
                </div>
                <div className="p-3 rounded-lg border bg-amber-50/50 dark:bg-amber-950/20">
                  <h4 className="font-semibold text-sm text-amber-600 uppercase tracking-wider mb-2 flex items-center gap-1">
                    <AlertTriangle className="w-3.5 h-3.5" /> Áreas de Mejora
                  </h4>
                  <ul className="list-disc list-inside text-sm text-foreground space-y-1">
                    {draftSuggestion.improvements.map((s, i) => <li key={i}>{s}</li>)}
                  </ul>
                </div>
              </div>

              {/* Feedback for student */}
              <div>
                <h4 className="font-semibold text-sm text-purple-600 uppercase tracking-wider mb-2 flex items-center gap-1">
                  <MessageCircle className="w-3.5 h-3.5" /> Retroalimentación para el Alumno
                </h4>
                {(draftSuggestion.feedback_for_student.length > DATA_LIMITS.gradebookTeacherFeedback ||
                  draftSuggestion.feedback_for_student.includes(AI_TRUNCATION_MARKER)) && (
                  <ContentLimitNotice className="mb-2" />
                )}
                <p className="text-sm bg-purple-50/50 dark:bg-purple-950/20 p-3 rounded-md border border-purple-100 dark:border-purple-900 leading-relaxed">
                  {draftSuggestion.feedback_for_student}
                </p>
              </div>

              {/* Human Feedback Input */}
              <div className="border-t border-border pt-4 space-y-3">
                <Label className="text-sm font-medium">¿Algún ajuste? (Opcional)</Label>
                <Textarea
                  placeholder='Ej: "Sube la nota a 6.0, el alumno fue creativo" o "El feedback debería ser más motivador"'
                  className="min-h-[80px] resize-none text-sm"
                  value={humanComment}
                  onChange={(e) => setHumanComment(e.target.value)}
                  disabled={isResuming}
                />
              </div>
            </CardContent>
            <CardFooter className="flex justify-between border-t border-border bg-muted/50 pt-6">
              <Button variant="outline" onClick={() => { setStep(1); setDraftSuggestion(null); setAgentLogs([]); }}>
                Cancelar
              </Button>
              <div className="flex gap-2">
                {humanComment.trim() && (
                  <Button
                    variant="outline"
                    onClick={() => handleResumeWithFeedback(humanComment)}
                    disabled={isResuming}
                    className="gap-2"
                  >
                    {isResuming ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                    Enviar Corrección
                  </Button>
                )}
                <Button
                  onClick={() => handleResumeWithFeedback("")}
                  disabled={isResuming}
                  className="gap-2"
                >
                  {isResuming ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle className="w-4 h-4" />}
                  {humanComment.trim() ? "Aprobar Sin Cambios" : "Aprobar y Finalizar"}
                </Button>
              </div>
            </CardFooter>
          </Card>
        )}
      </div>
      </>
    );
  }

  // --- STEP 4: Final Results ---
  if (!suggestion) return null;

  return (
    <>
      {authDialog}
    <Card className="shadow-sm border-blue-200 dark:border-blue-800">
      <CardHeader className="bg-blue-50/50 dark:bg-blue-950/30 rounded-t-xl border-b border-blue-100 dark:border-blue-900">
        <CardTitle className="text-blue-700 dark:text-blue-400 flex items-center gap-2">
          <Sparkles className="w-5 h-5" /> Resultado Final de la Evaluación
        </CardTitle>
        <CardDescription className="text-blue-600/80">
          Evaluación finalizada por el sistema multiagente y aprobada por ti. ¡Tú decides la nota final!
        </CardDescription>
      </CardHeader>
      <CardContent className="pt-6 space-y-6">
        {/* Grade */}
        <div className="flex items-center gap-4 p-4 bg-muted rounded-lg border border-border">
          <div className="flex-1">
            <Label className="text-sm text-muted-foreground uppercase tracking-wider">Nota Sugerida por IA</Label>
            <p className="text-3xl font-bold text-blue-600 mt-1">{suggestion.suggested_grade}</p>
          </div>
          <div className="flex-1">
            <Label className="text-sm text-muted-foreground uppercase tracking-wider">Tu Nota Final</Label>
            <Input
              className="text-2xl font-bold text-center mt-1 border-2 border-blue-300 focus:border-blue-500"
              value={finalGrade}
              onChange={(e) => setFinalGrade(e.target.value)}
            />
          </div>
        </div>

        {/* Justification */}
        <div>
          <h4 className="font-semibold text-sm text-muted-foreground uppercase tracking-wider mb-2 flex items-center gap-1">
            <CheckCircle className="w-4 h-4" /> Justificación
          </h4>
          <p className="text-sm text-foreground bg-muted p-3 rounded-md border border-border">{suggestion.justification}</p>
        </div>

        <div className="grid md:grid-cols-2 gap-4">
          {/* Strengths */}
          <div className="p-4 rounded-lg border bg-green-50/50 dark:bg-green-950/20">
            <h4 className="font-semibold text-sm text-green-600 uppercase tracking-wider mb-2 flex items-center gap-1">
              <ThumbsUp className="w-4 h-4" /> Fortalezas
            </h4>
            <ul className="list-disc list-inside text-sm text-foreground space-y-1">
              {suggestion.strengths.map((s, i) => <li key={i}>{s}</li>)}
            </ul>
          </div>

          {/* Improvements */}
          <div className="p-4 rounded-lg border bg-amber-50/50 dark:bg-amber-950/20">
            <h4 className="font-semibold text-sm text-amber-600 uppercase tracking-wider mb-2 flex items-center gap-1">
              <AlertTriangle className="w-4 h-4" /> Áreas de Mejora
            </h4>
            <ul className="list-disc list-inside text-sm text-foreground space-y-1">
              {suggestion.improvements.map((s, i) => <li key={i}>{s}</li>)}
            </ul>
          </div>
        </div>

        {/* Feedback */}
        <div>
          <h4 className="font-semibold text-sm text-purple-600 uppercase tracking-wider mb-2 flex items-center gap-1">
            <MessageCircle className="w-4 h-4" /> Retroalimentación para el Alumno
          </h4>
          {(suggestion.feedback_for_student.length > DATA_LIMITS.gradebookTeacherFeedback ||
            suggestion.feedback_for_student.includes(AI_TRUNCATION_MARKER)) && (
            <ContentLimitNotice className="mb-2" />
          )}
          <p className="text-sm text-foreground bg-purple-50/50 dark:bg-purple-950/20 p-4 rounded-md border border-purple-100 dark:border-purple-900 leading-relaxed">{suggestion.feedback_for_student}</p>
        </div>

        {/* Register in Gradebook */}
        {studentId && (
          <div className="border-t border-border pt-5 space-y-3">
            <h4 className="font-semibold text-sm text-muted-foreground uppercase tracking-wider flex items-center gap-2">
              <BookOpen className="w-4 h-4" /> Registrar en libro de notas
            </h4>
            {evaluations.filter(ev => ev.courses?.id === courseId).length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No tienes evaluaciones para este curso.{" "}
                <Link href="/app/evaluaciones" className="underline hover:text-foreground">Crea una evaluación</Link>{" "}
                para poder registrar la nota aquí.
              </p>
            ) : (
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <Label className="text-xs">Evaluación</Label>
                  <select
                    className="w-full border border-border rounded-md px-3 py-2 text-sm bg-card"
                    value={targetEvaluationId}
                    onChange={(e) => { setTargetEvaluationId(e.target.value); setRegistered(false); }}
                    disabled={registering || registered}
                  >
                    <option value="">-- Selecciona la evaluación del alumno --</option>
                    {evaluations
                      .filter(ev => ev.courses?.id === courseId)
                      .map(ev => (
                        <option key={ev.id} value={ev.id}>{ev.title}</option>
                      ))
                    }
                  </select>
                </div>
                {registered ? (
                  <div className="flex items-center gap-2 text-sm text-green-700 bg-green-50 border border-green-200 rounded px-3 py-2">
                    <CheckCircle className="w-4 h-4" />
                    Nota registrada en el libro de notas.
                  </div>
                ) : (
                  <Button
                    type="button"
                    onClick={handleRegisterInGradebook}
                    disabled={!targetEvaluationId || registering}
                    className="gap-2 bg-green-600 hover:bg-green-700 text-white"
                  >
                    {registering ? <Loader2 className="w-4 h-4 animate-spin" /> : <BookOpen className="w-4 h-4" />}
                    Aprobar y registrar nota
                  </Button>
                )}
                {!targetEvaluationId && !registered && (
                  <p className="text-xs text-muted-foreground">
                    Selecciona la evaluación en la que está inscrito el alumno para registrar la nota.
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </CardContent>
      <CardFooter className="flex justify-between border-t border-border bg-muted/50 pt-6">
        <Button variant="outline" onClick={() => { setStep(1); setSuggestion(null); setDraftSuggestion(null); setAgentLogs([]); setTargetEvaluationId(""); setRegistered(false); }}>
          Nueva Evaluación
        </Button>
        <Button type="button" onClick={handleSave} disabled={saving} className="gap-2">
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          Guardar Evaluación
        </Button>
      </CardFooter>
    </Card>
    </>
  );
}
