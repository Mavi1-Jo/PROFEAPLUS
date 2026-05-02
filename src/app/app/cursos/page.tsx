import { getCourses } from "@/app/actions/courses";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { NewCourseModal } from "@/components/courses/new-course-modal";
import Link from "next/link";
import { FileText, Users, ArrowRight } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { PublicAppEmptyState } from "@/components/auth/public-app-empty-state";

export default async function CursosPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return (
      <PublicAppEmptyState
        title="Gestiona tus cursos con PROFEA"
        description="Crea y organiza tus cursos, agrega alumnos y lleva un seguimiento completo con apoyo de IA."
        featureList={["Cursos y alumnos organizados", "Seguimiento por estudiante", "Interacción con IA por alumno"]}
      />
    );
  }

  const courses = await getCourses();

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Cursos y Alumnos</h1>
          <p className="text-muted-foreground mt-2">
            Gestiona tus cursos y añade a tus alumnos para interactuar con IA.
          </p>
        </div>
        <NewCourseModal />
      </div>

      {courses.length === 0 ? (
        <div className="bg-card p-12 text-center rounded-lg border shadow-sm flex flex-col items-center">
          <FileText className="w-12 h-12 text-muted-foreground/40 mb-4" />
          <h3 className="text-lg font-medium text-foreground">No hay cursos aún</h3>
          <p className="text-muted-foreground mt-1 max-w-sm">
            Crea tu primer curso para empezar a centralizar la información de tus estudiantes.
          </p>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
          {courses.map((course) => (
            <Link key={course.id} href={`/app/cursos/${course.id}`}>
              <Card className="hover:border-blue-500 hover:shadow-md transition-all h-full cursor-pointer flex flex-col group">
                <CardHeader>
                  <CardTitle className="group-hover:text-blue-600 transition-colors">
                    {course.name}
                  </CardTitle>
                  <CardDescription>
                    {course.level || "Nivel no especificado"} {course.school_name ? `• ${course.school_name}` : ""}
                  </CardDescription>
                </CardHeader>
                <CardContent className="flex-1 flex items-end">
                  <div className="flex items-center justify-between w-full text-sm font-medium text-muted-foreground group-hover:text-blue-600">
                    <span className="flex items-center gap-2">
                      <Users className="w-4 h-4" /> Ver Alumnos
                    </span>
                    <ArrowRight className="w-4 h-4 transform group-hover:translate-x-1 transition-transform" />
                  </div>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
