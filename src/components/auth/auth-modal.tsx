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
      <DialogContent className="sm:max-w-md p-0 overflow-hidden border-0 bg-card/95 backdrop-blur-md shadow-2xl">
        <div className="p-6 pb-2">
          <div className="text-center space-y-2 mb-6">
            <BrandLogo
              href="#"
              imageClassName="max-h-16 max-w-[200px] mx-auto"
            />
            <p className="text-sm text-muted-foreground">Tu asistente pedagógico con IA</p>
          </div>
          
          <DialogHeader className="text-left mb-4">
            <DialogTitle className="text-xl">
              {mode === "login" ? "Iniciar Sesión" : "Crear Cuenta"}
            </DialogTitle>
            <DialogDescription>
              {mode === "login" 
                ? "Ingresa tus credenciales para acceder." 
                : "Regístrate gratis y empieza a ahorrar tiempo."}
            </DialogDescription>
          </DialogHeader>
        </div>

        <div className="px-6 pb-6 max-h-[70vh] overflow-y-auto">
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
