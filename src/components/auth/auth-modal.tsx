"use client";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { BrandLogo } from "@/components/brand-logo";
import { LoginForm } from "./login-form";
import { SignupForm } from "./signup-form";
import { useAuthModal } from "./auth-modal-provider";

export function AuthModal() {
  const { isOpen, mode, closeModal } = useAuthModal();

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && closeModal()}>
      {/* 
        Using backdrop-blur-sm on the Overlay is handled by Dialog automatically if customized, 
        but we can add a custom overlay class if needed. 
        Actually, shadcn's DialogOverlay defaults to bg-background/80 backdrop-blur-sm.
      */}
      <DialogContent className="sm:max-w-md p-0 max-h-[calc(100dvh-2rem)] flex flex-col overflow-hidden border-0 bg-card/95 backdrop-blur-md shadow-2xl">
        {/* Header — fixed height, not scrollable */}
        <div className="px-5 pt-5 pb-3 shrink-0">
          <div className="text-center space-y-1.5 mb-4">
            <BrandLogo
              href="#"
              imageClassName="max-h-10 max-w-[150px] mx-auto sm:max-h-12 sm:max-w-[170px]"
            />
            <p className="text-xs text-muted-foreground">Tu asistente pedagógico con IA</p>
          </div>

          <DialogHeader className="text-left">
            <DialogTitle className="text-lg sm:text-xl">
              {mode === "login" ? "Iniciar Sesión" : "Crear Cuenta"}
            </DialogTitle>
            <DialogDescription>
              {mode === "login"
                ? "Ingresa tus credenciales para acceder."
                : "Regístrate gratis y empieza a ahorrar tiempo."}
            </DialogDescription>
          </DialogHeader>
        </div>

        {/* Body — scrollable, takes remaining space */}
        <div className="px-5 pb-5 flex-1 overflow-y-auto min-h-0">
          {mode === "login" ? (
            <LoginForm isModal onSuccess={closeModal} />
          ) : (
            <SignupForm isModal onSuccess={closeModal} />
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
