"use client";

import { useState, useTransition } from "react";
import { requestPasswordReset } from "@/app/actions/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import Link from "next/link";
import { BrandLogo } from "@/components/brand-logo";
import { Mail } from "lucide-react";

export default function ForgotPasswordPage() {
  const [isPending, startTransition] = useTransition();
  const [info, setInfo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setInfo(null);
    const formData = new FormData(e.currentTarget);
    startTransition(async () => {
      const result = await requestPasswordReset(formData);
      if (result?.error) setError(result.error);
      else if (result?.info) setInfo(result.info);
    });
  }

  return (
    <div className="flex min-h-screen items-center justify-center p-4 bg-gradient-to-br from-blue-50 via-indigo-50 to-violet-50 dark:from-slate-950 dark:via-indigo-950/20 dark:to-slate-900">
      <div className="w-full max-w-sm space-y-6">
        <div className="text-center space-y-2">
          <BrandLogo
            href="/app"
            imageClassName="max-h-24 max-w-[280px] mx-auto"
            priority
          />
          <p className="text-sm text-muted-foreground">Tu asistente pedagógico con IA</p>
        </div>

        <Card className="shadow-lg border-0 bg-card/80 backdrop-blur-sm">
          <form onSubmit={handleSubmit}>
            <CardHeader className="pb-4">
              <CardTitle className="text-xl">Recuperar contraseña</CardTitle>
              <CardDescription>
                Ingresa tu correo y te enviaremos un enlace para crear una nueva contraseña.
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-4">
              {error && (
                <div className="text-sm font-medium text-destructive bg-destructive/10 p-3 rounded-lg">
                  {error}
                </div>
              )}
              {info && (
                <div className="flex items-start gap-2 text-sm text-green-700 bg-green-50 border border-green-200 p-3 rounded-lg">
                  <Mail className="w-4 h-4 mt-0.5 shrink-0" />
                  {info}
                </div>
              )}
              {!info && (
                <div className="space-y-2">
                  <label htmlFor="email" className="text-sm font-medium leading-none">
                    Correo Electrónico
                  </label>
                  <Input
                    id="email"
                    name="email"
                    type="email"
                    placeholder="profe@ejemplo.cl"
                    required
                    autoComplete="email"
                    className="bg-card"
                  />
                </div>
              )}
            </CardContent>

            <CardFooter className="flex flex-col space-y-4">
              {!info && (
                <Button className="w-full gap-2" type="submit" disabled={isPending}>
                  <Mail className="w-4 h-4" />
                  {isPending ? "Enviando..." : "Enviar enlace de recuperación"}
                </Button>
              )}
              <Link
                href="/login"
                className="text-sm text-center text-muted-foreground hover:text-primary hover:underline w-full text-center block"
              >
                ← Volver a iniciar sesión
              </Link>
            </CardFooter>
          </form>
        </Card>
      </div>
    </div>
  );
}
