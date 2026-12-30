"use client";

import Link from "next/link";

interface ErrorScreenProps {
  title: string;
  description: string;
  onRetry?: () => void;
  homeHref?: string;
  homeLabel?: string;
}

/**
 * Pantalla de error en lenguaje docente (PROFEA-100): sin detalles técnicos,
 * con un camino claro para reintentar o volver al inicio.
 */
export function ErrorScreen({ title, description, onRetry, homeHref = "/app", homeLabel = "Ir al inicio" }: ErrorScreenProps) {
  return (
    <div role="alert" className="mx-auto flex min-h-[50vh] max-w-lg flex-col items-center justify-center gap-4 px-6 py-16 text-center">
      <h1 className="text-2xl font-semibold text-foreground">{title}</h1>
      <p className="text-sm text-muted-foreground">{description}</p>
      <div className="flex flex-wrap items-center justify-center gap-3">
        {onRetry ? (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex h-9 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:opacity-90"
          >
            Reintentar
          </button>
        ) : null}
        <Link
          href={homeHref}
          className="inline-flex h-9 items-center rounded-lg border border-border px-4 text-sm font-medium text-foreground hover:bg-muted"
        >
          {homeLabel}
        </Link>
      </div>
    </div>
  );
}
