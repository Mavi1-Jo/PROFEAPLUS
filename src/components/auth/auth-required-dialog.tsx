"use client";

import Link from "next/link";
import { Sparkles } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

interface AuthRequiredDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title?: string;
  description?: string;
  featureName?: string;
}

export function AuthRequiredDialog({
  open,
  onOpenChange,
  title,
  description = "Las funciones de inteligencia artificial requieren una cuenta para guardar tus resultados, proteger tus datos y aplicar los límites del plan.",
  featureName,
}: AuthRequiredDialogProps) {
  const resolvedTitle = featureName
    ? `Usa ${featureName} con tu cuenta`
    : (title ?? "Crea tu cuenta para usar IA en PROFEA");

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showCloseButton={false} className="sm:max-w-sm">
        <DialogHeader>
          <div className="flex items-center gap-3 mb-1">
            <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5 text-primary" />
            </div>
            <DialogTitle className="text-base leading-snug">{resolvedTitle}</DialogTitle>
          </div>
          <DialogDescription className="leading-relaxed">{description}</DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-2 mt-1">
          <Button render={<Link href="/signup" />} className="w-full">
            Crear cuenta gratis
          </Button>
          <Button render={<Link href="/login" />} variant="outline" className="w-full">
            Ya tengo cuenta
          </Button>
          <button
            onClick={() => onOpenChange(false)}
            className="text-sm text-muted-foreground hover:text-foreground transition-colors text-center py-1"
          >
            Seguir explorando
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
