import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Course, Student, DOC_TYPES } from "./types";

interface WizardStep1Props {
  courses: Course[];
  students: Student[];
  courseId: string;
  setCourseId: (id: string) => void;
  studentId: string;
  setStudentId: (id: string) => void;
  docType: string;
  setDocType: (type: string) => void;
  loadingStudents: boolean;
  onNext: () => void;
  authDialog?: React.ReactNode;
}

export function WizardStep1({
  courses,
  students,
  courseId,
  setCourseId,
  studentId,
  setStudentId,
  docType,
  setDocType,
  loadingStudents,
  onNext,
  authDialog,
}: WizardStep1Props) {
  return (
    <>
      {authDialog}
      <Card className="shadow-sm">
        <CardHeader>
          <CardTitle>Paso 1: Selecciona el Contexto</CardTitle>
          <CardDescription>Elige el curso, alumno (opcional) y tipo de informe para generar.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="space-y-2">
            <Label htmlFor="course">Curso</Label>
            <select
              id="course"
              className="w-full border border-border rounded-md px-3 py-2 text-sm bg-card focus:ring-2 focus:ring-primary outline-none"
              value={courseId}
              onChange={(e) => setCourseId(e.target.value)}
            >
              <option value="">-- Selecciona un curso --</option>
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
              className="w-full border border-border rounded-md px-3 py-2 text-sm bg-card focus:ring-2 focus:ring-primary outline-none"
              value={studentId}
              onChange={(e) => setStudentId(e.target.value)}
              disabled={!courseId || loadingStudents}
            >
              <option value="">-- Informe General de Curso --</option>
              {students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.last_name}, {s.first_name}
                </option>
              ))}
            </select>
            {loadingStudents && <p className="text-xs text-muted-foreground">Cargando alumnos...</p>}
          </div>

          <div className="space-y-2">
            <Label htmlFor="docType">Tipo de Informe</Label>
            <select
              id="docType"
              className="w-full border border-border rounded-md px-3 py-2 text-sm bg-card focus:ring-2 focus:ring-primary outline-none"
              value={docType}
              onChange={(e) => setDocType(e.target.value)}
            >
              {DOC_TYPES.map((d) => (
                <option key={d.value} value={d.value}>{d.label}</option>
              ))}
            </select>
          </div>
        </CardContent>
        <CardFooter className="flex justify-end">
          <Button type="button" onClick={onNext} disabled={!courseId}>
            Siguiente
          </Button>
        </CardFooter>
      </Card>
    </>
  );
}
