"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { acceptAllCurrentLegalDocuments } from "@/app/actions/legal";
import { Button } from "@/components/ui/button";
import Link from "next/link";

/**
 * R2 -- Reacceptance form for existing authenticated users.
 * Checkboxes start unchecked (no defaultChecked, no prechecked, no implicitly true).
 * Server Action receives explicit boolean values for all three documents.
 */
export function ReacceptanceForm() {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  // R2: all checkboxes start false -- requires explicit user action
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [privacyAccepted, setPrivacyAccepted] = useState(false);
  const [responsibilityAccepted, setResponsibilityAccepted] = useState(false);

  const canSubmit = termsAccepted && privacyAccepted && responsibilityAccepted;

  function handleAccept() {
    setError(null);

    // UX guard
    if (!canSubmit) {
      setError("Debes aceptar los tres documentos legales para continuar.");
      return;
    }

    startTransition(async () => {
      // R2: server action receives explicit boolean values, not void
      const result = await acceptAllCurrentLegalDocuments({
        termsAccepted,
        privacyAccepted,
        teacherResponsibilityAccepted: responsibilityAccepted,
      });

      if ("error" in result) {
        setError(result.error);
      } else {
        router.push("/app");
        router.refresh();
      }
    });
  }

  return (
    <div className="bg-card rounded-xl shadow-lg border-0 p-6 space-y-4">
      {error && (
        <div className="text-sm font-medium text-destructive bg-destructive/10 p-3 rounded-lg">
          {error}
        </div>
      )}

      <div className="space-y-3">
        {/* Terminos -- R2: no defaultChecked */}
        <div className="flex items-start gap-2">
          <input
            id="reaccept-terms"
            type="checkbox"
            checked={termsAccepted}
            onChange={(e) => setTermsAccepted(e.target.checked)}
            className="mt-0.5 accent-primary"
          />
          <label htmlFor="reaccept-terms" className="text-sm text-foreground leading-relaxed cursor-pointer">
            Acepto los{" "}
            <Link href="/terminos" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline font-medium">
              Términos y Condiciones de Profe A+
            </Link>
          </label>
        </div>

        {/* Privacidad -- R2: no defaultChecked */}
        <div className="flex items-start gap-2">
          <input
            id="reaccept-privacy"
            type="checkbox"
            checked={privacyAccepted}
            onChange={(e) => setPrivacyAccepted(e.target.checked)}
            className="mt-0.5 accent-primary"
          />
          <label htmlFor="reaccept-privacy" className="text-sm text-foreground leading-relaxed cursor-pointer">
            Acepto la{" "}
            <Link href="/politica-de-privacidad" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline font-medium">
              Política de Privacidad de Profe A+
            </Link>
          </label>
        </div>

        {/* Responsabilidad -- R2: no defaultChecked */}
        <div className="flex items-start gap-2">
          <input
            id="reaccept-responsibility"
            type="checkbox"
            checked={responsibilityAccepted}
            onChange={(e) => setResponsibilityAccepted(e.target.checked)}
            className="mt-0.5 accent-primary"
          />
          <label htmlFor="reaccept-responsibility" className="text-sm text-foreground leading-relaxed cursor-pointer">
            <Link href="/responsabilidad-docente" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline font-medium block mb-1">
              Declaración de Responsabilidad Docente y Uso de Datos de Estudiantes
            </Link>
            Declaro que soy responsable de los datos de estudiantes que ingreso y que revisaré todo contenido generado por IA antes de usarlo.
          </label>
        </div>
      </div>

      <Button
        onClick={handleAccept}
        disabled={isPending || !canSubmit}
        className="w-full"
      >
        {isPending ? "Guardando..." : "Aceptar y continuar"}
      </Button>
    </div>
  );
}