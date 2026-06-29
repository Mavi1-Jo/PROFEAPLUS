"use client";

import { useState, useTransition } from "react";
import { useSearchParams, useRouter, usePathname } from "next/navigation";
import { login } from "@/app/actions/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Eye, EyeOff, CheckCircle } from "lucide-react";
import Link from "next/link";
import { useAuthModal } from "./auth-modal-provider";

interface LoginFormProps {
  onSuccess?: () => void;
  isModal?: boolean;
}

export function LoginForm({ onSuccess, isModal }: LoginFormProps) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const { openModal } = useAuthModal();
  
  const resetSuccess = searchParams?.get("reset") === "success";
  const callbackError = searchParams?.get("error") === "auth_callback_failed";

  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const formData = new FormData(e.currentTarget);
    
    // We add a hidden field to tell the server action NOT to redirect if we want to handle it here
    formData.append("preventRedirect", "true");

    startTransition(async () => {
      const result = await login(formData);
      if (result?.error) {
        setError(result.error);
        return;
      }
      
      // Success
      if (onSuccess) {
        onSuccess();
      }
      
      // Determine navigation
      if (pathname.startsWith("/app")) {
        router.refresh();
      } else {
        router.push("/app");
      }
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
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
              <Link href="/resend-confirmation" className="underline font-medium" onClick={() => onSuccess && onSuccess()}>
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
          data-testid="login-email"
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
            onClick={() => onSuccess && onSuccess()}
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
            data-testid="login-password"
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

      <div className="pt-2 flex flex-col space-y-4">
        <Button className="w-full" type="submit" disabled={isPending} data-testid="login-submit">
          {isPending ? "Iniciando sesión..." : "Iniciar Sesión"}
        </Button>
        <div className="text-sm text-center text-muted-foreground w-full space-y-1">
          <p>
            ¿No tienes una cuenta?{" "}
            {isModal ? (
              <button type="button" onClick={() => openModal("signup")} className="text-primary hover:underline font-medium">
                Regístrate
              </button>
            ) : (
              <Link href="/signup" className="text-primary hover:underline font-medium">
                Regístrate
              </Link>
            )}
          </p>
          <p>
            <Link href="/resend-confirmation" className="text-xs text-muted-foreground hover:text-primary hover:underline" onClick={() => onSuccess && onSuccess()}>
              ¿No recibiste el correo de confirmación?
            </Link>
          </p>
        </div>
      </div>
    </form>
  );
}
