import { getStudentsByCourse } from "@/app/actions/students";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { NewStudentModal } from "@/components/courses/new-student-modal";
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

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <Link href="/app/cursos" className="inline-flex items-center text-sm text-gray-500 hover:text-blue-600 mb-2 transition-colors">
        <ArrowLeft className="w-4 h-4 mr-1" /> Volver a cursos
      </Link>
      
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{course.name}</h1>
          <p className="text-muted-foreground mt-1">
            {course.level} {course.school_name ? `• ${course.school_name}` : ""}
          </p>
        </div>
        <NewStudentModal courseId={id} />
      </div>

      <Card>
        <CardContent className="p-0">
          {students.length === 0 ? (
            <div className="p-12 text-center flex flex-col items-center justify-center text-gray-500">
              <Users className="w-12 h-12 text-gray-300 mb-4" />
              <h3 className="text-lg font-medium text-gray-900 mb-1">Sin alumnos registrados</h3>
              <p>Añade tu primer estudiante para comenzar a gestionar el curso.</p>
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
                {students.map((student) => (
                  <TableRow key={student.id}>
                    <TableCell className="font-medium">{student.last_name}</TableCell>
                    <TableCell>{student.first_name}</TableCell>
                    <TableCell className="text-gray-500 truncate max-w-xs" title={student.notes}>
                      {student.notes || "-"}
                    </TableCell>
                    <TableCell className="text-right">
                      <Link href={`/app/cursos/${id}/alumno/${student.id}`} className="text-xs text-indigo-600 hover:text-indigo-800 hover:underline border border-indigo-100 bg-indigo-50/50 px-3 py-1.5 rounded-md font-medium transition-colors">Ver Perfil</Link>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
