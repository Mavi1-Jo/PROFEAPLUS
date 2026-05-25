"use client";

import { ShieldCheck } from "lucide-react";
import { AuthModalTrigger } from "./auth-modal-trigger";

export function UnauthenticatedSessionNotice({
  isAuthenticated,
}: {
  isAuthenticated: boolean;
}) {
  if (isAuthenticated) return null;

  // Fixed overlay: no layout space consumed.
  // Desktop (sm+): top-4 right-16 — to the left of the absolute ModeToggle (w-9 at right-4).
  // Mobile: top-16 right-3 — just below the mobile header (h-14 = 56px), clear of ModeToggle.
  return (
    <div className="fixed top-16 right-3 z-40 sm:top-4 sm:right-16 max-w-[calc(100vw-1.5rem)] pointer-events-none">
      <div className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full border border-border/60 bg-background/85 px-3 py-1.5 text-xs text-muted-foreground shadow-sm backdrop-blur-md">
        <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-muted-foreground/60" />
        <span className="hidden sm:inline">Sin sesión iniciada</span>
        <span className="sm:hidden">Sin sesión</span>
        <span className="text-muted-foreground/30">·</span>
        <AuthModalTrigger
          mode="login"
          className="font-medium text-primary hover:underline cursor-pointer whitespace-nowrap"
        >
          Iniciar sesión
        </AuthModalTrigger>
      </div>
    </div>
  );
}
