import { createClient } from "@/lib/supabase/server";
import { GraduationCap, Users, Info, ArrowRight, BookOpen } from "lucide-react";
import { EditStudentModal } from "@/components/courses/edit-student-modal";
import { DeleteStudentButton } from "@/components/courses/delete-student-button";
import { NewStudentModal } from "@/components/courses/new-student-modal";
import { BulkStudentImportModal } from "@/components/courses/bulk-student-import-modal";
import { AuthModalTrigger } from "@/components/auth/auth-modal-trigger";
import Link from "next/link";

type StudentRow = {
  id: string;
  first_name: string;
  last_name: string | null;
  notes: string | null;
  course_id: string;
  courses: { id: string; name: string; level: string | null } | null;
};

export default async function EstudiantesPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const students: StudentRow[] = [];
  const courses: Array<{ id: string; name: string }> = [];

  if (user) {
    const { data: coursesData } = await supabase
      .from("courses")
      .select("id, name")
      .eq("user_id", user.id)
      .order("name", { ascending: true });

    if (coursesData) {
      courses.push(...coursesData);
    }

    const { data } = await supabase
      .from("students")
      .select("id, first_name, last_name, notes, course_id, courses(id, name, level)")
      .eq("user_id", user.id)
      .order("last_name", { ascending: true })
      .order("first_name", { ascending: true });

    if (data) {
      for (const row of data) {
        students.push({
          ...row,
          courses: Array.isArray(row.courses)
            ? (row.courses[0] ?? null)
            : (row.courses as { id: string; name: string; level: string | null } | null),
        });
      }
    }
  }

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Estudiantes</h1>
          <p className="text-muted-foreground mt-1 text-sm">
            Vista global de todos tus estudiantes registrados.
          </p>
        </div>

        {user && courses.length > 0 && (
          <div className="flex items-center gap-2 shrink-0">
            <NewStudentModal courses={courses} />
            <BulkStudentImportModal courses={courses} />
          </div>
        )}
      </div>

      {!user && (
        <div className="bg-primary/5 border border-primary/20 rounded-lg px-4 py-3 flex items-start gap-3 text-sm">
          <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
          <p className="text-foreground">
            <strong>Vista previa.</strong> Aquí verás todos tus estudiantes organizados por curso.{" "}
            <AuthModalTrigger mode="signup" className="text-primary underline font-medium">
              Crea tu cuenta gratis
            </AuthModalTrigger>{" "}
            para agregar cursos y estudiantes reales.
          </p>
        </div>
      )}

      {user && students.length === 0 && (
        <div className="bg-card p-12 text-center rounded-lg border shadow-sm flex flex-col items-center">
          <GraduationCap className="w-12 h-12 text-muted-foreground/40 mb-4" />
          <h3 className="text-lg font-medium text-foreground">Aún no tienes estudiantes registrados</h3>
          {courses.length > 0 ? (
            <>
              <p className="text-muted-foreground mt-1 max-w-sm text-sm">
                Puedes añadir estudiantes individualmente o importar una nómina completa en tus cursos creados.
              </p>
              <div className="mt-4 flex items-center gap-3">
                <NewStudentModal courses={courses} />
                <BulkStudentImportModal courses={courses} />
              </div>
            </>
          ) : (
            <>
              <p className="text-muted-foreground mt-1 max-w-sm text-sm">
                Para agregar estudiantes, primero crea un curso y luego añade estudiantes desde el detalle del curso.
              </p>
              <Link
                href="/app/cursos"
                className="mt-4 inline-flex items-center gap-2 text-sm text-primary font-medium hover:underline"
              >
                <BookOpen className="w-4 h-4" /> Ir a Mis cursos
              </Link>
            </>
          )}
        </div>
      )}

      {students.length > 0 && (
        <div className="space-y-2">
          <p className="text-sm text-muted-foreground">
            {students.length} {students.length === 1 ? "estudiante" : "estudiantes"}
          </p>
          <div className="rounded-lg border divide-y bg-card">
            {students.map((student) => {
              const fullName = [student.first_name, student.last_name].filter(Boolean).join(" ");
              const courseId = student.courses?.id ?? student.course_id;
              const courseName = student.courses?.name ?? "Curso desconocido";
              const courseLevel = student.courses?.level;
              const showLevel = courseLevel && !courseName.toLowerCase().includes(courseLevel.toLowerCase());

              return (
                <div
                  key={student.id}
                  className="flex items-center justify-between px-4 py-3 hover:bg-accent/50 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                      <span className="text-xs font-semibold text-primary">
                        {student.first_name.charAt(0).toUpperCase()}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-foreground">{fullName}</p>
                      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Users className="w-3 h-3 shrink-0" />
                        <span className="truncate">{courseName}</span>
                        {showLevel && (
                          <>
                            <span className="text-muted-foreground/40">·</span>
                            <span>{courseLevel}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0 ml-3">
                    <EditStudentModal student={student} />
                    <DeleteStudentButton studentId={student.id} studentName={fullName} />
                    <Link
                      href={`/app/cursos/${courseId}/alumno/${student.id}`}
                      className="flex items-center gap-1 text-xs text-muted-foreground hover:text-primary transition-colors font-medium ml-1"
                    >
                      Ver perfil <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
