"use client";

import { useState, useTransition } from "react";
import { useSearchParams } from "next/navigation";
import { login } from "@/app/actions/auth";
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
import { BookOpen, Eye, EyeOff, CheckCircle } from "lucide-react";
import { Suspense } from "react";

function LoginForm() {
  const searchParams = useSearchParams();
  const resetSuccess = searchParams.get("reset") === "success";
  const callbackError = searchParams.get("error") === "auth_callback_failed";

  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const formData = new FormData(e.currentTarget);
    startTransition(async () => {
      const result = await login(formData);
      if (!result) return;
      if (result.error) setError(result.error);
    });
  }

  return (
    <Card className="shadow-lg border-0 bg-card/80 backdrop-blur-sm">
      <form onSubmit={handleSubmit}>
        <CardHeader className="pb-4">
          <CardTitle className="text-xl">Iniciar Sesión</CardTitle>
          <CardDescription>Ingresa tus credenciales para acceder.</CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          {/* Éxito: contraseña restablecida */}
          {resetSuccess && (
            <div className="flex items-center gap-2 text-sm text-green-700 bg-green-50 border border-green-200 p-3 rounded-lg">
              <CheckCircle className="w-4 h-4 shrink-0" />
              Contraseña actualizada. Inicia sesión con tu nueva contraseña.
            </div>
          )}

          {/* Error: callback fallido */}
          {callbackError && !error && (
            <div className="text-sm text-destructive bg-destructive/10 p-3 rounded-lg">
              El enlace no es válido o ya expiró. Solicita uno nuevo.
            </div>
          )}

          {/* Error de login */}
          {error && (
            <div className="text-sm font-medium text-destructive bg-destructive/10 p-3 rounded-lg">
              {error}
              {error.includes("confirmar tu correo") && (
                <p className="mt-1">
                  <Link href="/resend-confirmation" className="underline font-medium">
                    Reenviar correo de confirmación
                  </Link>
                </p>
              )}
            </div>
          )}

          {/* Email */}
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

          {/* Password */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label htmlFor="password" className="text-sm font-medium leading-none">
                Contraseña
              </label>
              <Link
                href="/forgot-password"
                className="text-xs text-primary hover:underline"
              >
                ¿Olvidaste tu contraseña?
              </Link>
            </div>
            <div className="relative">
              <Input
                id="password"
                name="password"
                type={showPassword ? "text" : "password"}
                required
                autoComplete="current-password"
                className="bg-card pr-10"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                className="absolute inset-y-0 right-0 flex items-center px-3 text-muted-foreground hover:text-foreground transition-colors"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </CardContent>

        <CardFooter className="flex flex-col space-y-4">
          <Button className="w-full" type="submit" disabled={isPending}>
            {isPending ? "Iniciando sesión..." : "Iniciar Sesión"}
          </Button>
          <div className="text-sm text-center text-muted-foreground w-full space-y-1">
            <p>
              ¿No tienes una cuenta?{" "}
              <Link href="/signup" className="text-primary hover:underline font-medium">
                Regístrate
              </Link>
            </p>
            <p>
              <Link href="/resend-confirmation" className="text-xs text-muted-foreground hover:text-primary hover:underline">
                ¿No recibiste el correo de confirmación?
              </Link>
            </p>
          </div>
        </CardFooter>
      </form>
    </Card>
  );
}

export default function LoginPage() {
  return (
    <div className="flex min-h-screen items-center justify-center p-4 bg-gradient-to-br from-blue-50 via-indigo-50 to-violet-50 dark:from-slate-950 dark:via-indigo-950/20 dark:to-slate-900">
      <div className="w-full max-w-sm space-y-6">
        <div className="text-center space-y-2">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-primary shadow-lg shadow-primary/25">
            <BookOpen className="w-7 h-7 text-white" />
          </div>
          <h1 className="text-2xl font-bold text-foreground">PROFEA</h1>
          <p className="text-sm text-muted-foreground">Tu asistente pedagógico con IA</p>
        </div>
        <Suspense fallback={<div className="h-64 animate-pulse bg-muted rounded-xl" />}>
          <LoginForm />
        </Suspense>
      </div>
    </div>
  );
}
