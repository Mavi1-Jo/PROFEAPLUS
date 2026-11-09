import { Metadata } from "next";
import { getTeacherIntegrationsStatusAction } from "@/app/actions/google-classroom";
import { GoogleClassroomPanel } from "@/components/integrations/google-classroom-panel";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Sparkles, Clock } from "lucide-react";

export const metadata: Metadata = {
  title: "Integraciones y LMS | Profe A+",
  description: "Conecta Google Classroom y plataformas educativas externas para importar tus cursos y alumnos.",
};

export default async function IntegracionesPage() {
  const status = await getTeacherIntegrationsStatusAction();

  return (
    <div className="space-y-8 max-w-5xl mx-auto">
      <div>
        <div className="flex items-center gap-2">
          <Badge variant="outline" className="text-primary border-primary/30">
            Conectores Externos
          </Badge>
          <span className="text-xs text-muted-foreground font-mono">P2-01 Direct LMS Integration</span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight mt-1">Integraciones y LMS Docente</h1>
        <p className="text-muted-foreground mt-2 max-w-2xl">
          Centraliza tus cursos escolares y nóminas de alumnos conectando tus herramientas educativas habituales de
          forma segura y privada.
        </p>
      </div>

      <div className="space-y-6">
        <GoogleClassroomPanel initialStatus={status} />

        <div className="pt-4">
          <h2 className="text-lg font-semibold tracking-tight mb-3">Otras Plataformas Educativas</h2>
          <div className="grid sm:grid-cols-2 gap-4">
            <Card className="border opacity-70">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base">Microsoft Teams for Education</CardTitle>
                  <Badge variant="secondary" className="gap-1 text-xs">
                    <Clock className="w-3 h-3" /> Próximamente
                  </Badge>
                </div>
                <CardDescription>Sincronización de tareas y grupos docentes en Office 365.</CardDescription>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                Conector en preparación para docentes con correos institucionales de Microsoft.
              </CardContent>
            </Card>

            <Card className="border opacity-70">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base">Canvas / Moodle LMS (LTI 1.3)</CardTitle>
                  <Badge variant="secondary" className="gap-1 text-xs">
                    <Sparkles className="w-3 h-3" /> En Diseño
                  </Badge>
                </div>
                <CardDescription>Exportación e importación de rúbricas y calificaciones vía estándar LTI.</CardDescription>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                Estandarización de evaluaciones para educación media y superior técnico-profesional.
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
