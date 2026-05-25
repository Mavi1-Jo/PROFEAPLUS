"use client";

import { ShieldCheck } from "lucide-react";
import { AuthModalTrigger } from "./auth-modal-trigger";

export function UnauthenticatedSessionNotice({
  isAuthenticated,
}: {
  isAuthenticated: boolean;
}) {
  if (isAuthenticated) return null;

  return (
    <div className="mb-3 flex justify-end">
      <div className="inline-flex items-center gap-1.5 rounded-full border border-border/60 bg-background/80 px-3 py-1.5 text-xs text-muted-foreground backdrop-blur-sm">
        <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-muted-foreground/60" />
        <span className="hidden sm:inline">Sin sesión iniciada</span>
        <span className="sm:hidden">Sin sesión</span>
        <span className="text-muted-foreground/30">·</span>
        <AuthModalTrigger
          mode="login"
          className="font-medium text-primary hover:underline cursor-pointer"
        >
          Iniciar sesión
        </AuthModalTrigger>
      </div>
    </div>
  );
}
