"use client";

import { useState, useTransition } from "react";
import { confirmAccountCountry } from "@/app/actions/account-country";
import { Button } from "@/components/ui/button";
import { ACCOUNT_COUNTRY_LABELS } from "@/lib/auth/account-country";

interface Props {
  initialCountry: "CL" | "MX" | null;
  isUserConfirmed: boolean;
  /** compact banner variant for the app layout */
  compact?: boolean;
}

export function AccountCountryConfirm({ initialCountry, isUserConfirmed, compact }: Props) {
  const [country, setCountry] = useState<"CL" | "MX">(initialCountry ?? "CL");
  const [confirmed, setConfirmed] = useState(isUserConfirmed);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (confirmed && compact && !message) return null;

  function submit() {
    const fd = new FormData();
    fd.set("country", country);
    startTransition(async () => {
      const res = await confirmAccountCountry(fd);
      if (res.success) {
        setConfirmed(true);
        setMessage(`Listo: tu país quedó confirmado como ${ACCOUNT_COUNTRY_LABELS[country]}.`);
      } else {
        setMessage(res.error ?? "No pudimos guardar tu país.");
      }
    });
  }

  return (
    <div
      role="region"
      aria-label="Confirmar país de la cuenta"
      className={
        compact
          ? "mb-4 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-100"
          : "rounded-lg border border-border bg-card px-4 py-4 text-sm"
      }
    >
      <p className="font-medium">
        {initialCountry
          ? `Detectamos que usas Profe A+ desde ${ACCOUNT_COUNTRY_LABELS[initialCountry]}. ¿Es correcto?`
          : "Confirma el país de tu cuenta para usar la IA."}
      </p>
      <p className="mt-1 text-muted-foreground">
        El país define dónde se puede procesar la IA y qué normas aplican. Puedes cambiarlo cuando quieras.
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <select
          aria-label="País de la cuenta"
          className="h-9 rounded-md border border-input bg-background px-2"
          value={country}
          onChange={(e) => setCountry(e.target.value as "CL" | "MX")}
          disabled={pending}
        >
          {(Object.keys(ACCOUNT_COUNTRY_LABELS) as Array<"CL" | "MX">).map((code) => (
            <option key={code} value={code}>
              {ACCOUNT_COUNTRY_LABELS[code]}
            </option>
          ))}
        </select>
        <Button type="button" size="sm" onClick={submit} disabled={pending}>
          {pending ? "Guardando..." : confirmed ? "Actualizar país" : "Confirmar país"}
        </Button>
      </div>
      {message && (
        <p role="status" className="mt-2">
          {message}
        </p>
      )}
    </div>
  );
}
