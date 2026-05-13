"use client";

import { AuthModalTrigger } from "@/components/auth/auth-modal-trigger";
import { PlayCircle, X } from "lucide-react";
import { useState } from "react";

export function DemoBanner() {
  const [dismissed, setDismissed] = useState(false);
  if (dismissed) return null;

  return (
    <div className="relative rounded-xl border-2 border-primary/30 bg-primary/5 px-5 py-4 flex flex-col sm:flex-row items-start sm:items-center gap-4">
      <div className="flex items-center gap-3 flex-1 min-w-0">
        <div className="w-9 h-9 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
          <PlayCircle className="w-5 h-5 text-primary" />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-foreground">
            Estás viendo el modo demo de Profe A+
          </p>
          <p className="text-xs text-muted-foreground mt-0.5">
            Todos los datos son ficticios y de ejemplo. Crea una cuenta gratuita para usar Profe A+
            con tus propios cursos y alumnos.
          </p>
        </div>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <AuthModalTrigger
          mode="signup"
          className="inline-flex items-center px-4 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 transition-colors"
        >
          Crear cuenta gratis
        </AuthModalTrigger>
        <AuthModalTrigger
          mode="login"
          className="inline-flex items-center px-3 py-1.5 rounded-lg border border-border text-xs font-medium text-muted-foreground hover:bg-accent hover:text-accent-foreground transition-colors"
        >
          Iniciar sesión
        </AuthModalTrigger>
        <button
          onClick={() => setDismissed(true)}
          className="ml-1 text-muted-foreground hover:text-foreground transition-colors"
          aria-label="Cerrar banner"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
