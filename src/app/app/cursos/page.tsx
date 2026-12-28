import { getCourses } from "@/app/actions/courses";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { NewCourseModal } from "@/components/courses/new-course-modal";
import { EditCourseModal } from "@/components/courses/edit-course-modal";
import { DeleteCourseButton } from "@/components/courses/delete-course-button";
import { FileText, Users, ArrowRight, Info, Share2 } from "lucide-react";
import { buttonVariants } from "@/components/ui/button-variants";
import { cn } from "@/lib/utils";
import { createClient } from "@/lib/supabase/server";
import { AuthModalTrigger } from "@/components/auth/auth-modal-trigger";
import Link from "next/link";

export default async function CursosPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  const courses = user ? await getCourses() : [];

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Mis cursos</h1>
          <p className="text-muted-foreground mt-2">
            Gestiona tus cursos y añade a tus alumnos para interactuar con IA.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {user && (
            <Link
              href="/app/configuracion/integraciones"
              className={cn(buttonVariants({ variant: "outline", size: "sm" }), "gap-1.5")}
              data-testid="btn-classroom-sync-shortcut"
            >
              <Share2 className="w-4 h-4 text-primary" /> Importar de Classroom
            </Link>
          )}
          <NewCourseModal />
        </div>
      </div>

      {!user && (
        <div className="bg-primary/5 border border-primary/20 rounded-lg px-4 py-3 flex items-start gap-3 text-sm">
          <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
          <p className="text-foreground">
            <strong>Vista previa.</strong> Aquí organizarás tus cursos y alumnos.{" "}
            <AuthModalTrigger mode="signup" className="text-primary underline font-medium">Crea tu cuenta gratis</AuthModalTrigger>
            {" "}para añadir cursos y alumnos reales.
          </p>
        </div>
      )}

      {courses.length === 0 ? (
        <div className="bg-card p-12 text-center rounded-lg border shadow-sm flex flex-col items-center">
          <FileText className="w-12 h-12 text-muted-foreground/40 mb-4" />
          <h3 className="text-lg font-medium text-foreground">No hay cursos aún</h3>
          <p className="text-muted-foreground mt-1 max-w-sm mb-4">
            Crea tu primer curso para empezar a centralizar la información de tus estudiantes.
          </p>
          <NewCourseModal />
        </div>
      ) : (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
          {courses.map((course) => {
            const hasLevelInName = course.level && course.name.toLowerCase().includes(course.level.toLowerCase());
            const displayLevel = course.level && !hasLevelInName ? course.level : null;
            const subtitle = [displayLevel, course.school_name].filter(Boolean).join(" • ") || course.school_name || "Curso activo";

            return (
              <Card key={course.id} className="hover:border-primary/40 hover:shadow-md transition-all h-full flex flex-col">
                <CardHeader>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1 min-w-0">
                      <CardTitle>
                        <Link
                          href={`/app/cursos/${course.id}`}
                          className="hover:text-primary transition-colors"
                        >
                          {course.name}
                        </Link>
                      </CardTitle>
                      <CardDescription className="mt-1">
                        {subtitle}
                      </CardDescription>
                    </div>
                    {user && (
                      <div className="flex gap-0.5 shrink-0 mt-0.5">
                        <EditCourseModal course={course} />
                        <DeleteCourseButton courseId={course.id} courseName={course.name} />
                      </div>
                    )}
                  </div>
                </CardHeader>
                <CardContent className="flex-1 flex items-end">
                  <Link
                    href={`/app/cursos/${course.id}`}
                    className="flex items-center justify-between w-full text-sm font-medium text-muted-foreground hover:text-primary transition-colors"
                  >
                    <span className="flex items-center gap-2">
                      <Users className="w-4 h-4" /> Ver estudiantes
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
