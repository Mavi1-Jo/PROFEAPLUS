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
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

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
  description = "Para usar esta función necesitas iniciar sesión o crear una cuenta gratis. Así PROFEA puede guardar tus resultados, proteger tus datos y aplicar correctamente los límites del plan.",
  featureName,
}: AuthRequiredDialogProps) {
  const resolvedTitle = featureName
    ? `Usa ${featureName} con tu cuenta`
    : (title ?? "Crea tu cuenta para usar PROFEA");

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showCloseButton className="sm:max-w-sm">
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
          <Link
            href="/signup"
            className={cn(buttonVariants({ variant: "default" }), "w-full justify-center")}
          >
            Crear cuenta gratis
          </Link>
          <Link
            href="/login"
            className={cn(buttonVariants({ variant: "outline" }), "w-full justify-center")}
          >
            Ya tengo cuenta
          </Link>
          <button
            type="button"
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
