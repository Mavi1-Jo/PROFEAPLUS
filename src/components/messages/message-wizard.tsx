"use client";

import { useState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Loader2, Sparkles, Save, Copy, MessageCircle } from "lucide-react";
import { saveMessage, generateMessage, updateMessageDraftStatus } from "@/app/actions/messages";
import { useAuth } from "@/hooks/use-auth";
import { AuthRequiredDialog } from "@/components/auth/auth-required-dialog";
import { isAuthError } from "@/lib/auth-errors";
import { mapUserFacingError } from "@/lib/ai/user-facing-error";
import { SafeModeNotice } from "@/components/ai-safety/safe-mode-notice";
import { WhatsAppDeepLinkButton } from "@/components/messages/whatsapp-deeplink-button";

interface Course {
  id: string;
  name: string;
  level: string | null;
}

interface Student {
  id: string;
  first_name: string;
  last_name: string;
  guardian_name?: string | null;
  guardian_phone?: string | null;
  guardian_relationship?: string | null;
  guardian_consent_status?: string | null;
}

interface MessageWizardProps {
  courses: Course[];
  initialCourseId?: string;
  initialStudentId?: string;
  initialMotive?: string;
}

const MESSAGE_TYPES = [
  { value: "felicitacion", label: "🎉 Felicitación", description: "Logros, buen rendimiento o conducta" },
  { value: "aviso", label: "📢 Aviso General", description: "Pruebas, tareas, actividades, materiales" },
  { value: "atraso", label: "⏰ Inasistencia / Atraso", description: "Comunicar inasistencias o atrasos" },
  { value: "refuerzo", label: "📚 Refuerzo Pedagógico", description: "Sugerencia de apoyo al estudiante" },
  { value: "reunion", label: "🤝 Reunión", description: "Citación o invitación a reunión" },
  { value: "conducta", label: "🔔 Observación de Conducta", description: "Conducta que requiere atención" },
];

const TONES = [
  { value: "formal", label: "Formal", description: "Profesional e institucional" },
  { value: "neutral", label: "Neutro", description: "Profesional pero cercano" },
  { value: "cercano", label: "Cercano", description: "Cálido y empático" },
];

export function MessageWizard({ courses, initialCourseId, initialStudentId, initialMotive }: MessageWizardProps) {
  const [step, setStep] = useState(1);
  const [courseId, setCourseId] = useState(initialCourseId ?? "");
  const [studentId, setStudentId] = useState(initialStudentId ?? "");
  const [messageType, setMessageType] = useState(initialMotive ?? "aviso");
  const [tone, setTone] = useState("neutral");
  const [context, setContext] = useState("");
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingStudents, setLoadingStudents] = useState(false);
  const [generatedMessage, setGeneratedMessage] = useState("");
  const [editedMessage, setEditedMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [savedMessageId, setSavedMessageId] = useState<string | null>(null);
  const [authDialogOpen, setAuthDialogOpen] = useState(false);
  const { isAuthenticated, isLoading } = useAuth();
  const idempotencyKeyRef = useRef<string | null>(null);
  const lastPayloadRef = useRef<string | null>(null);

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
        if (initialStudentId && Array.isArray(data) && data.some((s: Student) => s.id === initialStudentId)) {
          setStudentId(initialStudentId);
        }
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
  }, [courseId, initialStudentId]);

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

  async function handleGenerate() {
    if (!requireAuth()) return;
    if (!messageType || !tone) {
      toast.error("Selecciona un motivo y tono para el mensaje.");
      return;
    }
    setLoading(true);

    const currentPayload = JSON.stringify({
      courseId: courseId || null,
      studentId: studentId || null,
      messageType,
      tone,
      context: context || null,
    });

    if (!idempotencyKeyRef.current || lastPayloadRef.current !== currentPayload) {
      idempotencyKeyRef.current = crypto.randomUUID();
      lastPayloadRef.current = currentPayload;
    }
    const currentKey = idempotencyKeyRef.current;

    try {
      const data = await generateMessage({
        courseId: courseId || null,
        studentId: studentId || null,
        messageType,
        tone,
        context: context || null,
        idempotencyKey: currentKey,
      });

      const formattedMessage = `Asunto: ${data.subject}\n\n${data.body}\n\n${data.call_to_action}`;

      setGeneratedMessage(formattedMessage);
      setEditedMessage(formattedMessage);
      setStep(3);
      toast.success("¡Mensaje generado exitosamente!");
      idempotencyKeyRef.current = null;
      lastPayloadRef.current = null;
    } catch (e) {
      if (isAuthError(e)) {
        setAuthDialogOpen(true);
        return;
      }
      // Mensaje amigable: en producción el texto técnico del servidor llega enmascarado o en inglés.
      toast.error(mapUserFacingError(e));
    } finally {
      setLoading(false);
    }
  }

  async function handleSave() {
    if (!requireAuth()) return;
    setSaving(true);
    try {
      if (savedMessageId) {
        // PROFEA-291: volver a guardar corrige el mismo mensaje, no crea otro en el historial.
        await updateMessageDraftStatus(savedMessageId, "draft", editedMessage);
      } else {
        const res = await saveMessage({
          courseId: courseId || null,
          studentId: studentId || null,
          messageType,
          tone,
          inputContext: context || null,
          outputText: editedMessage,
        });
        if (res?.messageId) {
          setSavedMessageId(res.messageId);
        }
      }
      toast.success("Mensaje guardado en tu historial.");
    } catch (e) {
      if (isAuthError(e)) {
        setAuthDialogOpen(true);
        return;
      }
      toast.error("Error al guardar el mensaje.");
    } finally {
      setSaving(false);
    }
  }

  // PROFEA-291: el historial conserva el texto que realmente se abrió en WhatsApp.
  async function handleWhatsAppOpened() {
    if (!savedMessageId) return;
    try {
      await updateMessageDraftStatus(savedMessageId, "approved", editedMessage);
    } catch {
      toast.error("WhatsApp se abrió, pero el historial no quedó con el último texto. Pulsa Guardar.");
    }
  }

  function handleCopy() {
    navigator.clipboard.writeText(editedMessage);
    toast.success("Mensaje copiado al portapapeles. ¡Pégalo en WhatsApp o correo!");
  }

  function handleNewMessage() {
    setStep(1);
    setGeneratedMessage("");
    setEditedMessage("");
    setContext("");
    setSavedMessageId(null);
  }

  // AuthRequiredDialog se renderiza en TODOS los pasos para que siempre esté montado
  const authDialog = (
    <AuthRequiredDialog
      open={authDialogOpen}
      onOpenChange={setAuthDialogOpen}
      featureName="redacción de comunicaciones con IA"
    />
  );

  // Helper to get active student
  const activeStudent = students.find((s) => s.id === studentId);
  const activeStudentDisplayName = activeStudent
    ? `${activeStudent.first_name}${activeStudent.last_name ? ` ${activeStudent.last_name}` : ""}`.trim()
    : null;

  // --- STEP 1: Select type, tone, course, student ---
  if (step === 1) {
    return (
      <>
        {authDialog}
        <Card className="shadow-sm">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <MessageCircle className="w-5 h-5" />
              Paso 1: Configura el Mensaje
            </CardTitle>
            <CardDescription>
              Elige el motivo, el tono y el destinatario del mensaje.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {/* Message Type */}
            <div className="space-y-2">
              <Label>Motivo del Mensaje</Label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {MESSAGE_TYPES.map((t) => (
                  <button
                    key={t.value}
                    type="button"
                    onClick={() => setMessageType(t.value)}
                    className={`text-left p-3 rounded-lg border-2 transition-all ${
                      messageType === t.value
                        ? "border-blue-500 bg-blue-50 dark:bg-blue-950/40"
                        : "border-border hover:border-muted-foreground/30 bg-card"
                    }`}
                  >
                    <p className="font-medium text-sm">{t.label}</p>
                    <p className="text-xs text-muted-foreground">{t.description}</p>
                  </button>
                ))}
              </div>
            </div>

            {/* Tone */}
            <div className="space-y-2">
              <Label>Tono del Mensaje</Label>
              <div className="flex gap-2">
                {TONES.map((t) => (
                  <button
                    key={t.value}
                    type="button"
                    onClick={() => setTone(t.value)}
                    className={`flex-1 p-3 rounded-lg border-2 text-center transition-all ${
                      tone === t.value
                        ? "border-blue-500 bg-blue-50 dark:bg-blue-950/40"
                        : "border-border hover:border-muted-foreground/30 bg-card"
                    }`}
                  >
                    <p className="font-medium text-sm">{t.label}</p>
                    <p className="text-xs text-muted-foreground">{t.description}</p>
                  </button>
                ))}
              </div>
            </div>

            {/* Course (optional) */}
            <div className="space-y-2">
              <Label htmlFor="msg-course">Curso (Opcional)</Label>
              <select
                id="msg-course"
                className="w-full border border-border rounded-md px-3 py-2 text-sm bg-card focus:ring-2 focus:ring-primary outline-none"
                value={courseId}
                onChange={(e) => setCourseId(e.target.value)}
              >
                <option value="">-- Mensaje General --</option>
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} {c.level ? `(${c.level})` : ""}
                  </option>
                ))}
              </select>
            </div>

            {/* Student (optional, only if course selected) */}
            {courseId && (
              <div className="space-y-2">
                <Label htmlFor="msg-student">Alumno (Opcional)</Label>
                <select
                  id="msg-student"
                  className="w-full border border-border rounded-md px-3 py-2 text-sm bg-card focus:ring-2 focus:ring-primary outline-none"
                  value={studentId}
                  onChange={(e) => setStudentId(e.target.value)}
                  disabled={loadingStudents}
                >
                  <option value="">-- Mensaje para el curso completo --</option>
                  {students.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.last_name}, {s.first_name}
                    </option>
                  ))}
                </select>
                {loadingStudents && <p className="text-xs text-muted-foreground">Cargando alumnos...</p>}
              </div>
            )}
          </CardContent>
          <CardFooter className="flex justify-end">
            <Button type="button" onClick={() => setStep(2)}>
              Siguiente
            </Button>
          </CardFooter>
        </Card>
      </>
    );
  }

  // --- STEP 2: Add context and generate ---
  if (step === 2) {
    const selectedType = MESSAGE_TYPES.find(t => t.value === messageType);
    const selectedTone = TONES.find(t => t.value === tone);

    return (
      <>
        {authDialog}
        <Card className="shadow-sm">
          <CardHeader>
            <CardTitle>Paso 2: Detalles del Mensaje</CardTitle>
            <CardDescription>
              Agrega contexto o instrucciones específicas para personalizar el mensaje.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Summary of selections */}
            <div className="bg-muted p-3 rounded-lg text-sm space-y-1">
              <p><strong>Motivo:</strong> {selectedType?.label}</p>
              <p><strong>Tono:</strong> {selectedTone?.label}</p>
              {courseId && (
                <p><strong>Curso:</strong> {courses.find(c => c.id === courseId)?.name}</p>
              )}
              {studentId && (
                <p><strong>Alumno:</strong> {students.find(s => s.id === studentId)?.last_name}, {students.find(s => s.id === studentId)?.first_name}</p>
              )}
            </div>
            
            <SafeModeNotice variant="yellow" compact={true} className="mb-4" />

            <Textarea
              placeholder={
                messageType === "felicitacion"
                  ? "Ej: Excelente participación en la exposición grupal de historia..."
                  : messageType === "atraso"
                  ? "Ej: Ha faltado 3 días seguidos esta semana. Preocupación por continuidad..."
                  : messageType === "conducta"
                  ? "Ej: Ha mostrado dificultades para respetar turnos al hablar en clase..."
                  : messageType === "reunion"
                  ? "Ej: Reunión para coordinar apoyo, martes 20 a las 16:00 hrs..."
                  : "Ej: Informar que la prueba de matemáticas se posterga al viernes..."
              }
              className="min-h-[120px] resize-none text-base"
              value={context}
              onChange={(e) => setContext(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              Cuanto más contexto des, más personalizado será el mensaje. Puedes dejarlo vacío para un mensaje genérico.
            </p>
          </CardContent>
          <CardFooter className="flex justify-between">
            <Button type="button" variant="outline" onClick={() => setStep(1)}>Atrás</Button>
            <Button type="button" onClick={handleGenerate} disabled={loading} className="gap-2">
              {loading ? (
                <><Loader2 className="w-4 h-4 animate-spin" /> Generando...</>
              ) : (
                <><Sparkles className="w-4 h-4" /> Generar Mensaje</>
              )}
            </Button>
          </CardFooter>
        </Card>
      </>
    );
  }

  // --- STEP 3: View, edit, copy, save ---
  return (
    <>
      {authDialog}
      <Card className="shadow-sm border-green-200">
        <CardHeader className="bg-green-50/50 dark:bg-green-950/30 rounded-t-xl border-b border-green-100 dark:border-green-900">
          <CardTitle className="text-green-700 dark:text-green-400 flex items-center gap-2">
            <Sparkles className="w-5 h-5" /> Mensaje Generado
          </CardTitle>
          <CardDescription className="text-green-600/80">
            Revisa y edita el mensaje antes de copiarlo. ¡Siempre tienes la última palabra!
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-6">
          <Textarea
            className="min-h-[200px] text-base leading-relaxed"
            value={editedMessage}
            onChange={(e) => setEditedMessage(e.target.value)}
          />
        </CardContent>
        <CardFooter className="flex flex-wrap gap-3 justify-between border-t border-border bg-muted/50 pt-6">
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={handleNewMessage}>
              Nuevo Mensaje
            </Button>
            <Button type="button" variant="outline" onClick={() => setEditedMessage(generatedMessage)}>
              Restaurar Original
            </Button>
          </div>
          <div className="flex flex-wrap gap-2 items-center">
            <WhatsAppDeepLinkButton
              messageText={editedMessage}
              studentId={studentId || null}
              studentName={activeStudentDisplayName}
              initialPhone={activeStudent?.guardian_phone || null}
              initialGuardianName={activeStudent?.guardian_name || null}
              initialConsentStatus={activeStudent?.guardian_consent_status || "PENDING"}
              messageId={savedMessageId}
              onSuccess={handleWhatsAppOpened}
            />
            <Button type="button" variant="outline" onClick={handleCopy} className="gap-2">
              <Copy className="w-4 h-4" /> Copiar
            </Button>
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
