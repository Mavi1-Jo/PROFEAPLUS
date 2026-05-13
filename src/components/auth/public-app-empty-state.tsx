import { AuthModalTrigger } from "./auth-modal-trigger";
import { Sparkles } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";

interface PublicAppEmptyStateProps {
  title?: string;
  description?: string;
  featureList?: string[];
}

export function PublicAppEmptyState({
  title = "Crea tu cuenta gratis para usar Profe A+",
  description = "Guarda cursos, evaluaciones, alertas y usa inteligencia artificial para apoyar tu trabajo docente.",
  featureList,
}: PublicAppEmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] px-4">
      <Card className="w-full max-w-md border-primary/20 shadow-sm">
        <CardContent className="pt-8 pb-8 flex flex-col items-center text-center gap-5">
          <div className="w-14 h-14 rounded-2xl bg-primary/10 flex items-center justify-center">
            <Sparkles className="w-7 h-7 text-primary" />
          </div>

          <div className="space-y-2">
            <h2 className="text-xl font-semibold text-foreground">{title}</h2>
            <p className="text-sm text-muted-foreground leading-relaxed">{description}</p>
          </div>

          {featureList && featureList.length > 0 && (
            <ul className="text-sm text-muted-foreground space-y-1 text-left w-full px-2">
              {featureList.map((f) => (
                <li key={f} className="flex items-center gap-2">
                  <span className="text-primary">✓</span>
                  {f}
                </li>
              ))}
            </ul>
          )}

          <div className="flex flex-col gap-2 w-full">
            <AuthModalTrigger
              mode="signup"
              className="w-full inline-flex items-center justify-center h-8 gap-1.5 px-2.5 rounded-lg bg-primary text-primary-foreground text-sm font-medium transition-all hover:bg-primary/90"
            >
              Crear cuenta gratis
            </AuthModalTrigger>
            <AuthModalTrigger
              mode="login"
              className="w-full inline-flex items-center justify-center h-8 gap-1.5 px-2.5 rounded-lg border border-border bg-background text-sm font-medium transition-all hover:bg-muted"
            >
              Ya tengo cuenta
            </AuthModalTrigger>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
