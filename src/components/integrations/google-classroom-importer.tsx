"use client";

import { useState } from "react";
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from "@/components/ui/card";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Download,
  Users,
  FileCheck,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  ArrowRight,
  BookOpen,
} from "lucide-react";
import {
  ClassroomCourse,
  ClassroomStudent,
  ClassroomCourseWork,
} from "@/lib/integrations/google-classroom/client";
import {
  listAvailableClassroomCoursesAction,
  listClassroomCourseDetailsAction,
  importGoogleClassroomCourseAction,
  ImportClassroomCourseResult,
} from "@/app/actions/google-classroom";
import Link from "next/link";
import { useRouter } from "next/navigation";

interface GoogleClassroomImporterProps {
  isConnected: boolean;
}

export function GoogleClassroomImporter({ isConnected }: GoogleClassroomImporterProps) {
  const [courses, setCourses] = useState<ClassroomCourse[]>([]);
  const [loadingCourses, setLoadingCourses] = useState(false);
  const [selectedCourseId, setSelectedCourseId] = useState<string | null>(null);

  const [students, setStudents] = useState<ClassroomStudent[]>([]);
  const [courseWork, setCourseWork] = useState<ClassroomCourseWork[]>([]);
  const [loadingDetails, setLoadingDetails] = useState(false);

  const [courseName, setCourseName] = useState("");
  const [courseLevel, setCourseLevel] = useState("");
  const [schoolName, setSchoolName] = useState("");
  const [importStudents, setImportStudents] = useState(true);
  const [importCourseWork, setImportCourseWork] = useState(true);

  const [importing, setImporting] = useState(false);
  const [result, setResult] = useState<ImportClassroomCourseResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const router = useRouter();

  async function handleLoadCourses() {
    setLoadingCourses(true);
    setError(null);
    setResult(null);
    try {
      const res = await listAvailableClassroomCoursesAction();
      if (res.success) {
        setCourses(res.courses);
        if (res.courses.length > 0) {
          handleSelectCourse(res.courses[0]);
        }
      } else {
        setError(res.error || "No se pudieron obtener los cursos.");
      }
    } catch {
      setError("Error de red al consultar cursos.");
    } finally {
      setLoadingCourses(false);
    }
  }

  async function handleSelectCourse(course: ClassroomCourse) {
    setSelectedCourseId(course.id);
    setCourseName(course.name);
    setCourseLevel(course.section || "General");
    setSchoolName("");
    setLoadingDetails(true);
    setError(null);
    setResult(null);

    try {
      const res = await listClassroomCourseDetailsAction(course.id);
      if (res.success) {
        setStudents(res.students);
        setCourseWork(res.courseWork);
      } else {
        setError(res.error || "Error al cargar nómina.");
      }
    } catch {
      setError("Error de red al consultar detalles del curso.");
    } finally {
      setLoadingDetails(false);
    }
  }

  async function handleImport() {
    if (!selectedCourseId || !courseName.trim()) {
      setError("Debes seleccionar un curso y especificar un nombre.");
      return;
    }

    setImporting(true);
    setError(null);
    setResult(null);

    try {
      const res = await importGoogleClassroomCourseAction({
        classroomCourseId: selectedCourseId,
        courseName: courseName.trim(),
        level: courseLevel.trim() || "General",
        schoolName: schoolName.trim() || undefined,
        importStudents,
        importCourseWork,
      });

      if (res.success) {
        setResult(res);
        router.refresh();
      } else {
        setError(res.error || "Error al importar curso a Profe A+.");
      }
    } catch {
      setError("Error inesperado durante la importación.");
    } finally {
      setImporting(false);
    }
  }

  if (!isConnected) {
    return (
      <Card className="border border-dashed bg-muted/20" data-testid="google-classroom-importer-disabled">
        <CardContent className="p-8 text-center space-y-3">
          <BookOpen className="w-10 h-10 text-muted-foreground/40 mx-auto" />
          <h3 className="font-semibold text-lg text-foreground">Importador de Google Classroom no disponible</h3>
          <p className="text-sm text-muted-foreground max-w-md mx-auto">
            Conecta primero tu cuenta de Google Classroom o activa el Modo Sandbox arriba para importar tus cursos y
            estudiantes directamente.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="border shadow-sm" data-testid="google-classroom-importer">
      <CardHeader>
        <div className="flex items-center justify-between gap-4">
          <div>
            <CardTitle className="text-lg flex items-center gap-2">
              <Download className="w-5 h-5 text-primary" /> Asistente de Importación de Cursos
            </CardTitle>
            <CardDescription className="mt-1">
              Selecciona un curso de Google Classroom para crear el curso y matricular a tus alumnos en Profe A+.
            </CardDescription>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={handleLoadCourses}
            disabled={loadingCourses}
            className="gap-1.5"
            data-testid="btn-fetch-classroom-courses"
          >
            {loadingCourses ? <RefreshCw className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
            {courses.length > 0 ? "Actualizar Cursos" : "Cargar Cursos de Classroom"}
          </Button>
        </div>
      </CardHeader>

      <CardContent className="space-y-6">
        {error && (
          <div className="p-3 bg-red-50 text-red-800 border border-red-200 rounded-lg text-sm flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {result && (
          <div className="p-4 bg-emerald-50 text-emerald-900 border border-emerald-200 rounded-lg space-y-2">
            <div className="flex items-center gap-2 font-semibold">
              <CheckCircle2 className="w-5 h-5 text-emerald-600" />
              ¡Curso importado exitosamente a Profe A+!
            </div>
            <p className="text-sm">
              Se ha creado el curso <strong>{result.courseName}</strong> con{" "}
              <strong>{result.studentsImported} estudiantes</strong> matriculados y{" "}
              <strong>{result.courseworkImported} tareas/actividades</strong> registradas.
            </p>
            {result.courseId && (
              <div className="pt-2">
                <Link
                  href={`/app/cursos/${result.courseId}`}
                  className={cn(buttonVariants({ variant: "default", size: "sm" }), "bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5")}
                >
                  Ver Curso en Mis Cursos <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            )}
          </div>
        )}

        {courses.length === 0 && !loadingCourses && (
          <div className="text-center py-6 border rounded-lg bg-muted/10 space-y-2">
            <BookOpen className="w-8 h-8 text-muted-foreground/50 mx-auto" />
            <p className="text-sm text-muted-foreground">
              Haz clic en <strong>&quot;Cargar Cursos de Classroom&quot;</strong> para listar tus asignaturas disponibles.
            </p>
          </div>
        )}

        {courses.length > 0 && (
          <div className="space-y-4">
            <div>
              <Label className="text-xs font-semibold uppercase text-muted-foreground">
                1. Selecciona la asignatura de Google Classroom
              </Label>
              <div className="grid sm:grid-cols-3 gap-3 mt-2">
                {courses.map((c) => {
                  const isSelected = selectedCourseId === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => handleSelectCourse(c)}
                      className={`text-left p-3 rounded-lg border transition-all ${
                        isSelected
                          ? "border-primary bg-primary/5 ring-2 ring-primary/20 shadow-sm"
                          : "border-border hover:border-primary/40 bg-card"
                      }`}
                      data-testid={`classroom-course-card-${c.id}`}
                    >
                      <div className="font-medium text-sm text-foreground line-clamp-1">{c.name}</div>
                      <div className="text-xs text-muted-foreground mt-0.5">{c.section || "Sin sección"}</div>
                      {c.enrollmentCode && (
                        <Badge variant="outline" className="mt-2 text-[10px] py-0 px-1 font-mono">
                          Código: {c.enrollmentCode}
                        </Badge>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {selectedCourseId && (
              <div className="space-y-4 pt-2">
                <Label className="text-xs font-semibold uppercase text-muted-foreground">
                  2. Parámetros del Curso a crear en Profe A+
                </Label>
                <div className="grid sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="targetCourseName" className="text-xs font-medium">
                      Nombre en Profe A+
                    </Label>
                    <Input
                      id="targetCourseName"
                      value={courseName}
                      onChange={(e) => setCourseName(e.target.value)}
                      placeholder="Ej. Lenguaje 7° Básico A"
                      data-testid="input-course-name"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="targetCourseLevel" className="text-xs font-medium">
                      Nivel / Grado
                    </Label>
                    <Input
                      id="targetCourseLevel"
                      value={courseLevel}
                      onChange={(e) => setCourseLevel(e.target.value)}
                      placeholder="Ej. 7° Básico"
                      data-testid="input-course-level"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="targetSchoolName" className="text-xs font-medium">
                    Colegio / Establecimiento (Opcional)
                  </Label>
                  <Input
                    id="targetSchoolName"
                    value={schoolName}
                    onChange={(e) => setSchoolName(e.target.value)}
                    placeholder="Ej. Liceo Bicentenario"
                  />
                </div>

                <div className="pt-2">
                  <Label className="text-xs font-semibold uppercase text-muted-foreground">
                    3. Vista previa de alumnos y tareas encontradas
                  </Label>

                  {loadingDetails ? (
                    <div className="p-4 text-center text-sm text-muted-foreground flex items-center justify-center gap-2">
                      <RefreshCw className="w-4 h-4 animate-spin" /> Cargando nómina de estudiantes...
                    </div>
                  ) : (
                    <div className="grid sm:grid-cols-2 gap-4 mt-2">
                      <div className="border rounded-lg p-3 bg-muted/20 space-y-2">
                        <div className="flex items-center justify-between text-xs font-medium">
                          <span className="flex items-center gap-1.5 text-foreground">
                            <Users className="w-4 h-4 text-primary" /> {students.length} Alumnos en nómina
                          </span>
                          <label className="flex items-center gap-1 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={importStudents}
                              onChange={(e) => setImportStudents(e.target.checked)}
                              className="rounded border-gray-300"
                            />
                            <span>Importar</span>
                          </label>
                        </div>
                        <div className="max-h-32 overflow-y-auto space-y-1 text-xs text-muted-foreground pr-1">
                          {students.map((st) => (
                            <div key={st.userId} className="truncate">
                              • {st.profile.name.fullName}
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="border rounded-lg p-3 bg-muted/20 space-y-2">
                        <div className="flex items-center justify-between text-xs font-medium">
                          <span className="flex items-center gap-1.5 text-foreground">
                            <FileCheck className="w-4 h-4 text-primary" /> {courseWork.length} Tareas / Evaluaciones
                          </span>
                          <label className="flex items-center gap-1 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={importCourseWork}
                              onChange={(e) => setImportCourseWork(e.target.checked)}
                              className="rounded border-gray-300"
                            />
                            <span>Registrar</span>
                          </label>
                        </div>
                        <div className="max-h-32 overflow-y-auto space-y-1 text-xs text-muted-foreground pr-1">
                          {courseWork.map((cw) => (
                            <div key={cw.id} className="truncate">
                              • {cw.title}
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </CardContent>

      {courses.length > 0 && selectedCourseId && (
        <CardFooter className="flex justify-end gap-3 pt-4 border-t">
          <Button
            variant="default"
            onClick={handleImport}
            disabled={importing || loadingDetails || !courseName.trim()}
            className="gap-2"
            data-testid="btn-confirm-import"
          >
            {importing ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
            Importar Curso a Profe A+
          </Button>
        </CardFooter>
      )}
    </Card>
  );
}
