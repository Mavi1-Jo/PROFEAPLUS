import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Course, Rubric, Student } from "./types";
import { ReactNode } from "react";

interface Step1ConfigProps {
  authDialog: ReactNode;
  title: string;
  setTitle: (val: string) => void;
  courseId: string;
  setCourseId: (val: string) => void;
  courses: Course[];
  studentId: string;
  setStudentId: (val: string) => void;
  students: Student[];
  loadingStudents: boolean;
  rubricId: string;
  setRubricId: (val: string) => void;
  rubrics: Rubric[];
  onNext: () => void;
}

export function Step1Config({
  authDialog,
  title, setTitle,
  courseId, setCourseId, courses,
  studentId, setStudentId, students, loadingStudents,
  rubricId, setRubricId, rubrics,
  onNext
}: Step1ConfigProps) {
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
          <Button type="button" onClick={onNext} disabled={!courseId}>Siguiente</Button>
        </CardFooter>
      </Card>
    </>
  );
}
