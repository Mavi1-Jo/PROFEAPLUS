import { getStudentsByCourse } from "@/app/actions/students";
import { getCourseCurriculumCoverage } from "@/app/actions/curriculum";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { NewStudentModal } from "@/components/courses/new-student-modal";
import { BulkStudentImportModal } from "@/components/courses/bulk-student-import-modal";
import { EditStudentModal } from "@/components/courses/edit-student-modal";
import { DeleteStudentButton } from "@/components/courses/delete-student-button";
import { GuardianConsentModal } from "@/components/students/guardian-consent-modal";
import { CourseCurriculumCoverageCard } from "@/components/curriculum/course-curriculum-coverage";
import { ArrowLeft, Users } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

export default async function CourseDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: course, error: courseError } = await supabase
    .from("courses")
    .select("*")
    .eq("id", id)
    .single();

  if (courseError || !course) {
    notFound();
  }

  const students = await getStudentsByCourse(id);
  const coverageRes = await getCourseCurriculumCoverage(id);

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <Link href="/app/cursos" className="inline-flex items-center text-sm text-muted-foreground hover:text-primary mb-2 transition-colors">
        <ArrowLeft className="w-4 h-4 mr-1" /> Volver a cursos
      </Link>

      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{course.name}</h1>
          <p className="text-muted-foreground mt-1">
            {course.level} {course.school_name ? `• ${course.school_name}` : ""}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <BulkStudentImportModal courseId={id} courseName={course.name} existingStudents={students} />
          <NewStudentModal courseId={id} />
        </div>
      </div>

      {coverageRes.success && coverageRes.data && (
        <CourseCurriculumCoverageCard initialData={coverageRes.data} />
      )}

      <Card>
        <CardContent className="p-0">
          {students.length === 0 ? (
            <div className="p-12 text-center flex flex-col items-center justify-center text-muted-foreground">
              <Users className="w-12 h-12 text-muted-foreground/30 mb-4" />
              <h3 className="text-lg font-medium text-foreground mb-1">Sin alumnos registrados</h3>
              <p className="mb-4">Añade estudiantes individualmente o importa tu nómina completa desde Excel/CSV.</p>
              <div className="flex items-center gap-2">
                <BulkStudentImportModal courseId={id} courseName={course.name} existingStudents={students} />
                <NewStudentModal courseId={id} />
              </div>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Inicial</TableHead>
                  <TableHead>Nombres</TableHead>
                  <TableHead>Observación Inicial</TableHead>
                  <TableHead className="text-right">Acciones</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {students.map((student) => {
                  const studentName = [student.first_name, student.last_name].filter(Boolean).join(" ");
                  return (
                    <TableRow key={student.id}>
                      <TableCell className="font-medium">{student.last_name || "—"}</TableCell>
                      <TableCell>{student.first_name}</TableCell>
                      <TableCell className="text-muted-foreground truncate max-w-xs" title={student.notes ?? undefined}>
                        {student.notes || "—"}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          <GuardianConsentModal
                            studentId={student.id}
                            studentName={student.first_name}
                            guardianName={student.guardian_name}
                            guardianPhone={student.guardian_phone}
                            initialConsentStatus={student.guardian_consent_status}
                          />
                          <EditStudentModal student={student} />
                          <DeleteStudentButton studentId={student.id} studentName={studentName} />
                          <Link
                            href={`/app/cursos/${id}/alumno/${student.id}`}
                            className="text-xs text-indigo-600 hover:text-indigo-800 hover:underline border border-indigo-100 bg-indigo-50/50 dark:border-indigo-900/60 dark:bg-indigo-950/30 dark:text-indigo-300 dark:hover:text-indigo-200 px-3 py-1.5 rounded-md font-medium transition-colors ml-1"
                          >
                            Ver Perfil
                          </Link>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
