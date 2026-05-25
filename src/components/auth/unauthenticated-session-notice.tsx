"use client";

import { ShieldCheck } from "lucide-react";
import { useAuthModal } from "./auth-modal-provider";

export function UnauthenticatedSessionNotice({
  isAuthenticated,
}: {
  isAuthenticated: boolean;
}) {
  // Hook called unconditionally — required by React rules.
  const { openModal } = useAuthModal();

  if (isAuthenticated) return null;

  // Fixed overlay — no layout space consumed.
  // w-fit: wrapper sizes to pill only, no invisible area blocking clicks.
  // Desktop (sm+): top-4 right-16 — left of ModeToggle (w-9 at right-4 z-50).
  // Mobile: top-16 right-3 — below mobile header (h-14 = 56px), clear of ModeToggle.
  return (
    <div className="fixed top-16 right-3 z-40 sm:top-4 sm:right-16 w-fit">
      <div className="inline-flex items-center gap-1.5 rounded-full border border-border/60 bg-background/85 px-3 py-1.5 text-xs text-muted-foreground shadow-sm backdrop-blur-md">
        <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-muted-foreground/60" />
        <span className="hidden sm:inline">Sin sesión iniciada</span>
        <span className="sm:hidden">Sin sesión</span>
        <span className="text-muted-foreground/30">·</span>
        <button
          type="button"
          onClick={() => openModal("login")}
          className="font-medium text-primary hover:underline cursor-pointer whitespace-nowrap"
        >
          Iniciar sesión
        </button>
      </div>
    </div>
  );
}
