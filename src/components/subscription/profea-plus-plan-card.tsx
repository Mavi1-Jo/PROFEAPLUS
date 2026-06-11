import { Check, Sparkles, Clock } from "lucide-react";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export function ProfeaPlusPlanCard() {
  return (
    <Card className="border-primary/20 shadow-md relative overflow-hidden max-w-sm mx-auto w-full">
      <div className="absolute top-0 right-0 p-3">
        <div className="inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 border-transparent bg-primary text-primary-foreground">
          Nuevo
        </div>
      </div>
      <CardHeader>
        <CardTitle className="text-2xl flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-primary" /> PROFEA+
        </CardTitle>
        <CardDescription>
          Acceso mensual simple para docentes
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div>
          <span className="text-4xl font-bold">USD 22</span>
          <span className="text-muted-foreground">/mes</span>
          <p className="text-sm text-muted-foreground mt-2">
            Un solo plan, sin créditos ni recargas.
          </p>
        </div>

        <ul className="space-y-2.5 text-sm">
          {[
            "Planificación mensual y semanal",
            "Preparación de pruebas",
            "Evaluaciones y diagnóstico",
            "Reportes e informes automatizados",
            "Exportaciones a DOCX/PDF",
            "IA bajo uso justo",
            "Historial y biblioteca docente",
          ].map((feature, i) => (
            <li key={i} className="flex items-start gap-2">
              <Check className="w-4 h-4 text-green-500 mt-0.5 shrink-0" />
              <span>{feature}</span>
            </li>
          ))}
        </ul>
      </CardContent>
      <CardFooter className="flex flex-col gap-3">
        <Button className="w-full" disabled>
          Activación próximamente
        </Button>
        <div className="flex items-start gap-2 text-xs text-muted-foreground bg-muted/50 p-2.5 rounded-lg border">
          <Clock className="w-4 h-4 shrink-0 text-muted-foreground/70" />
          <p>
            El nuevo plan PROFEA+ estará disponible cuando finalice la migración segura de pagos. Tu acceso actual seguirá funcionando normalmente.
          </p>
        </div>
      </CardFooter>
    </Card>
  );
}
