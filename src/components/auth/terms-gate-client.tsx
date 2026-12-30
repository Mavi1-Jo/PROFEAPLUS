"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { acceptAllCurrentLegalDocuments } from "@/app/actions/legal";

interface TermsGateClientProps {
  needsTerms?: boolean;
  needsPrivacy?: boolean;
  needsResponsibility?: boolean;
}

/**
 * R2 -- Updated TermsGateClient.
 * Checkboxes start unchecked (no defaultChecked, no prechecked).
 * Server action receives explicit boolean values for all three documents.
 * Uses acceptAllCurrentLegalDocuments({termsAccepted, privacyAccepted, teacherResponsibilityAccepted}).
 */
export function TermsGateClient({
  needsTerms = true,
  needsPrivacy = false,
  needsResponsibility = false,
}: TermsGateClientProps) {
  const router = useRouter();
  const [open, setOpen] = useState(true);
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  // R2: all checkboxes start unchecked -- requires explicit user action
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [privacyAccepted, setPrivacyAccepted] = useState(false);
  const [responsibilityAccepted, setResponsibilityAccepted] = useState(false);

  if (!open) return null;

  const canSubmit =
    (!needsTerms || termsAccepted) &&
    (!needsPrivacy || privacyAccepted) &&
    (!needsResponsibility || responsibilityAccepted);

  function handleAccept() {
    if (!canSubmit) return;
    setError(null);

    startTransition(async () => {
      // R2: server action receives explicit boolean values
      const result = await acceptAllCurrentLegalDocuments({
        termsAccepted: needsTerms ? termsAccepted : true,
        privacyAccepted: needsPrivacy ? privacyAccepted : true,
        teacherResponsibilityAccepted: needsResponsibility ? responsibilityAccepted : true,
      });

      if ("error" in result) {
        setError(result.error);
      } else {
        setOpen(false);
        router.refresh();
      }
    });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
      <div className="bg-card w-full max-w-md rounded-xl shadow-lg border border-border p-6 flex flex-col space-y-4">
        <div>
          <h2 className="text-xl font-bold">Actualizamos nuestros documentos legales</h2>
          <p className="text-sm text-muted-foreground mt-2">
            Para continuar usando Profe A+, revisa y acepta nuestros documentos legales actualizados.
          </p>
        </div>

        {error && (
          <div className="text-sm font-medium text-destructive bg-destructive/10 p-3 rounded-lg">
            {error}
          </div>
        )}

        <div className="py-2 space-y-3">
          {needsTerms && (
            <div className="flex items-start gap-2">
              <input
                id="gate-terms"
                type="checkbox"
                checked={termsAccepted}
                onChange={(e) => setTermsAccepted(e.target.checked)}
                className="mt-0.5 accent-primary"
              />
              <label htmlFor="gate-terms" className="text-sm text-foreground leading-relaxed cursor-pointer">
                Acepto los{" "}
                <a href="/terminos" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline font-medium">
                  Términos y Condiciones de Profe A+
                </a>
              </label>
            </div>
          )}

          {needsPrivacy && (
            <div className="flex items-start gap-2">
              <input
                id="gate-privacy"
                type="checkbox"
                checked={privacyAccepted}
                onChange={(e) => setPrivacyAccepted(e.target.checked)}
                className="mt-0.5 accent-primary"
              />
              <label htmlFor="gate-privacy" className="text-sm text-foreground leading-relaxed cursor-pointer">
                Acepto la{" "}
                <a href="/politica-de-privacidad" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline font-medium">
                  Política de Privacidad de Profe A+
                </a>
              </label>
            </div>
          )}

          {needsResponsibility && (
            <div className="flex items-start gap-2">
              <input
                id="gate-responsibility"
                type="checkbox"
                checked={responsibilityAccepted}
                onChange={(e) => setResponsibilityAccepted(e.target.checked)}
                className="mt-0.5 accent-primary"
              />
              <label htmlFor="gate-responsibility" className="text-sm text-foreground leading-relaxed cursor-pointer">
                <a href="/responsabilidad-docente" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline font-medium block mb-1">
                  Declaración de Responsabilidad Docente y Uso de Datos de Estudiantes
                </a>
                Declaro que soy responsable de los datos de estudiantes que ingreso y que revisaré todo contenido generado por IA antes de usarlo.
              </label>
            </div>
          )}
        </div>

        <Button onClick={handleAccept} disabled={isPending || !canSubmit} className="w-full">
          {isPending ? "Guardando..." : "Aceptar y continuar"}
        </Button>
      </div>
    </div>
  );
}