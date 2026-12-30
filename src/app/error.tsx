"use client";

import { useEffect } from "react";
import { ErrorScreen } from "@/components/errors/error-screen";

export default function Error({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  useEffect(() => {
    // Solo el identificador; el detalle técnico no se muestra al docente.
    console.error("[ui-error]", error.digest ?? "sin-digest");
  }, [error]);

  return (
    <ErrorScreen
      title="Algo no salió como esperábamos"
      description="No pudimos mostrar esta pantalla. Tu trabajo guardado no se ha perdido. Puedes reintentar o volver al inicio."
      onRetry={retry}
    />
  );
}
