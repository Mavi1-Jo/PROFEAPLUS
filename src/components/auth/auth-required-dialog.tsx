"use client";

import Link from "next/link";
import { Sparkles, PlayCircle } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { PROFEA_COPY } from "@/lib/copy/profea-copy";
import { useAuthModal } from "./auth-modal-provider";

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
  description = PROFEA_COPY.authRequiredDescription,
  featureName,
}: AuthRequiredDialogProps) {
  const { openModal } = useAuthModal();
  const resolvedTitle = title ?? (featureName
    ? `Inicia sesión para ${featureName}`
    : PROFEA_COPY.authRequiredTitle);

  const handleAction = (mode: "login" | "signup") => {
    onOpenChange(false); // Close this dialog first to avoid double overlays
    openModal(mode); // Open the auth modal
  };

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
          <Button
            variant="default"
            className="w-full justify-center"
            onClick={() => handleAction("signup")}
          >
            Crear cuenta gratis
          </Button>
          <Button
            variant="outline"
            className="w-full justify-center"
            onClick={() => handleAction("login")}
          >
            Iniciar sesión
          </Button>
          <Link
            href="/app/demo-piloto"
            onClick={() => onOpenChange(false)}
            className="flex items-center justify-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors py-1"
          >
            <PlayCircle className="w-3.5 h-3.5" />
            Ver demo piloto
          </Link>
        </div>
      </DialogContent>
    </Dialog>
  );
}
