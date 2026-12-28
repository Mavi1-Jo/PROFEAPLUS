"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { ClipboardList, Loader2 } from "lucide-react";
import { createEvaluationWithRoster } from "@/app/actions/evaluations";
import { useAuth } from "@/hooks/use-auth";
import { AuthRequiredDialog } from "@/components/auth/auth-required-dialog";
import { isAuthError } from "@/lib/auth-errors";
import { CurriculumOaPicker } from "@/components/curriculum/curriculum-oa-picker";
import { extractOaCodes } from "@/lib/curriculum/oa-codes";
import type { LearningObjective } from "@/lib/curriculum/curriculum-engine-types";

interface Course {
  id: string;
  name: string;
  level?: string | null;
}

interface EvaluationFormProps {
  courses: Course[];
  initialContext?: {
    testPrepId?: string;
    objectiveText?: string;
    title: string;
    subject: string;
    courseId: string;
  };
}

const ASSESSMENT_TYPES = [
  { value: "test", label: "Prueba" },
  { value: "work", label: "Trabajo" },
  { value: "oral", label: "Evaluación Oral" },
  { value: "project", label: "Proyecto" },
  { value: "quiz", label: "Quiz" },
  { value: "other", label: "Otro" },
];

export function EvaluationForm({ courses, initialContext }: EvaluationFormProps) {
  const router = useRouter();
  const { isAuthenticated, isLoading } = useAuth();
  const [authDialogOpen, setAuthDialogOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [courseId, setCourseId] = useState(initialContext?.courseId || "");
  // El enlace vale solo para la evaluación que llegó desde la preparación, no para la siguiente.
  const [testPrepId, setTestPrepId] = useState(initialContext?.testPrepId);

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
  const [title, setTitle] = useState(initialContext?.title || "");
  const [subject, setSubject] = useState(initialContext?.subject || "");
  const [assessmentNumber, setAssessmentNumber] = useState("");
  const [assessmentType, setAssessmentType] = useState("test");
  const [scheduledDate, setScheduledDate] = useState("");
  const [oaText, setOaText] = useState(initialContext?.objectiveText || "");
  const [selectedOas, setSelectedOas] = useState<LearningObjective[]>([]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!requireAuth()) return;
    if (!courseId || !title.trim()) {
      toast.error("Curso y título son obligatorios");
      return;
    }
    setLoading(true);
    try {
      const result = await createEvaluationWithRoster({
        courseId,
        title: title.trim(),
        subject: subject || undefined,
        assessmentNumber: assessmentNumber || undefined,
        assessmentType,
        scheduledDate: scheduledDate || undefined,
        oaCodes: extractOaCodes(selectedOas, oaText),
        objectiveText: oaText,
        testPrepId,
      });
      const n = result.studentCount;
      toast.success(
        `Evaluación creada con ${n} estudiante${n !== 1 ? "s" : ""} en la nómina del curso`
      );
      setTitle("");
      setSubject("");
      setAssessmentNumber("");
      setScheduledDate("");
      setOaText("");
      setSelectedOas([]);
      setCourseId("");
      setTestPrepId(undefined);
      router.refresh();
    } catch (err) {
      if (isAuthError(err)) {
        setAuthDialogOpen(true);
        return;
      }
      const msg = err instanceof Error ? err.message : "No se pudo crear la evaluación. Revisa los datos e intenta nuevamente.";
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <AuthRequiredDialog open={authDialogOpen} onOpenChange={setAuthDialogOpen} featureName="crear evaluaciones" />
    <Card className="shadow-sm">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ClipboardList className="w-5 h-5" />
          Nueva Evaluación Grupal
        </CardTitle>
        <CardDescription>
          Al crear la evaluación, se genera automáticamente la nómina con todos
          los estudiantes del curso seleccionado.
        </CardDescription>

        {initialContext && (
          <div className="mt-4 bg-primary/10 border border-primary/20 rounded-md p-2 flex items-center gap-2">
            <div className="w-1.5 h-1.5 rounded-full bg-primary shrink-0" />
            <p className="text-xs text-primary font-medium">
              Evaluación basada en preparación de prueba
            </p>
          </div>
        )}
      </CardHeader>
      <form onSubmit={handleSubmit}>
        <CardContent className="space-y-4">
          <div className="grid md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="ev-course">Curso *</Label>
              <Select value={courseId} onValueChange={(v) => setCourseId(v ?? "")}>
                <SelectTrigger id="ev-course">
                  <SelectValue placeholder="Selecciona un curso">
                    {courses.find((c) => c.id === courseId)?.name}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {courses.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                      {c.level ? ` — ${c.level}` : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="ev-type">Tipo</Label>
              <Select value={assessmentType} onValueChange={(v) => setAssessmentType(v ?? "test")}>
                <SelectTrigger id="ev-type">
                  <SelectValue>
                    {ASSESSMENT_TYPES.find((t) => t.value === assessmentType)?.label || "Prueba"}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {ASSESSMENT_TYPES.map((t) => (
                    <SelectItem key={t.value} value={t.value}>
                      {t.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="ev-title">Título *</Label>
            <Input
              id="ev-title"
              placeholder="Ej: Prueba 2 Matemática"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="ev-subject">Asignatura</Label>
              <Input
                id="ev-subject"
                placeholder="Ej: Matemática"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="ev-number">N° de Evaluación</Label>
              <Input
                id="ev-number"
                placeholder="Ej: 2"
                value={assessmentNumber}
                onChange={(e) => setAssessmentNumber(e.target.value)}
              />
            </div>
          </div>

          <CurriculumOaPicker
            id="ev-oa-picker"
                        subject={subject}
            level={courses.find((c) => c.id === courseId)?.level ?? undefined}
            value={oaText}
            onChange={(text, oas) => {
              setOaText(text);
              setSelectedOas(oas ? [...oas] : []);
            }}
          />

          <div className="space-y-2">
            <Label htmlFor="ev-date">Fecha Programada</Label>
            <Input
              id="ev-date"
              type="date"
              value={scheduledDate}
              onChange={(e) => setScheduledDate(e.target.value)}
            />
          </div>
        </CardContent>
        <CardFooter className="flex justify-end">
          <Button
            type="submit"
            disabled={loading || !courseId || !title.trim()}
            className="gap-2"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Creando...
              </>
            ) : (
              <>
                <ClipboardList className="w-4 h-4" />
                Crear evaluación con la nómina del curso
              </>
            )}
          </Button>
        </CardFooter>
      </form>
    </Card>
    </>
  );
}
