"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { acceptTerms } from "@/app/actions/legal";

export function TermsGateClient() {
  const [open, setOpen] = useState(true);
  const [isPending, startTransition] = useTransition();

  if (!open) return null;

  function handleAccept() {
    startTransition(async () => {
      await acceptTerms();
      setOpen(false);
    });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
      <div className="bg-card w-full max-w-md rounded-xl shadow-lg border border-border p-6 flex flex-col space-y-4">
        <div>
          <h2 className="text-xl font-bold">Actualizamos nuestros Términos y Condiciones</h2>
          <p className="text-sm text-muted-foreground mt-2">
            Para continuar usando Profe A+, debes revisarlos y aceptarlos.
          </p>
        </div>
        <div className="py-2">
          <a href="/terminos" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline text-sm font-medium">
            Leer Términos y Condiciones
          </a>
        </div>
        <Button onClick={handleAccept} disabled={isPending} className="w-full">
          {isPending ? "Guardando..." : "Aceptar Términos y continuar"}
        </Button>
      </div>
    </div>
  );
}
