"use client";

import { useState, useTransition } from "react";
import { resendConfirmation } from "@/app/actions/auth";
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
import { BookOpen, Mail } from "lucide-react";

export default function ResendConfirmationPage() {
  const [isPending, startTransition] = useTransition();
  const [info, setInfo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setInfo(null);
    const formData = new FormData(e.currentTarget);
    startTransition(async () => {
      const result = await resendConfirmation(formData);
      if (result?.error) setError(result.error);
      else if (result?.info) setInfo(result.info);
    });
  }

  return (
    <div className="flex min-h-screen items-center justify-center p-4 bg-gradient-to-br from-blue-50 via-indigo-50 to-violet-50 dark:from-slate-950 dark:via-indigo-950/20 dark:to-slate-900">
      <div className="w-full max-w-sm space-y-6">
        <div className="text-center space-y-2">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-primary shadow-lg shadow-primary/25">
            <BookOpen className="w-7 h-7 text-white" />
          </div>
          <h1 className="text-2xl font-bold text-foreground">Profe A+</h1>
          <p className="text-sm text-muted-foreground">Tu asistente pedagógico con IA</p>
        </div>

        <Card className="shadow-lg border-0 bg-card/80 backdrop-blur-sm">
          <form onSubmit={handleSubmit}>
            <CardHeader className="pb-4">
              <CardTitle className="text-xl">Reenviar confirmación</CardTitle>
              <CardDescription>
                Ingresa tu correo y te reenviaremos el enlace de confirmación de cuenta.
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
                  {isPending ? "Enviando..." : "Reenviar correo de confirmación"}
                </Button>
              )}
              <div className="text-sm text-center text-muted-foreground w-full space-y-1">
                <p>
                  <Link href="/login" className="hover:text-primary hover:underline">
                    ← Volver a iniciar sesión
                  </Link>
                </p>
                <p>
                  <Link href="/signup" className="hover:text-primary hover:underline">
                    Crear una cuenta nueva
                  </Link>
                </p>
              </div>
            </CardFooter>
          </form>
        </Card>
      </div>
    </div>
  );
}
