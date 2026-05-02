"use client";

import { useState, useTransition } from "react";
import { signup, resendConfirmation } from "@/app/actions/auth";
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
import { BookOpen, Eye, EyeOff, Mail, ShieldCheck } from "lucide-react";

function passwordStrength(pw: string): { label: string; color: string; width: string } {
  if (pw.length === 0) return { label: "", color: "", width: "0%" };
  if (pw.length < 8) return { label: "Débil", color: "bg-red-400", width: "33%" };
  if (pw.length < 12 && !/[^a-zA-Z0-9]/.test(pw))
    return { label: "Aceptable", color: "bg-yellow-400", width: "66%" };
  return { label: "Buena", color: "bg-green-500", width: "100%" };
}

export default function SignupPage() {
  const [isPending, startTransition] = useTransition();
  const [isResending, startResend] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [resendInfo, setResendInfo] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [password, setPassword] = useState("");
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [registeredEmail, setRegisteredEmail] = useState<string | null>(null);

  const strength = passwordStrength(password);
  const emailConfirmPending = info === "confirm_email";

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setInfo(null);

    if (!termsAccepted) {
      setError("Debes aceptar los Términos y la Política de Privacidad para continuar.");
      return;
    }

    const formData = new FormData(e.currentTarget);
    const pw = formData.get("password") as string;
    const confirm = formData.get("confirmPassword") as string;
    const email = formData.get("email") as string;

    if (pw.length < 8) {
      setError("La contraseña debe tener al menos 8 caracteres.");
      return;
    }
    if (pw !== confirm) {
      setError("Las contraseñas no coinciden.");
      return;
    }

    startTransition(async () => {
      const result = await signup(formData);
      if (!result) return;
      if (result.error) {
        setError(result.error);
      } else if (result.info === "confirm_email") {
        setRegisteredEmail(email);
        setInfo("confirm_email");
      }
    });
  }

  function handleResend() {
    if (!registeredEmail) return;
    setResendInfo(null);
    const fd = new FormData();
    fd.append("email", registeredEmail);
    startResend(async () => {
      const result = await resendConfirmation(fd);
      if (result?.info) setResendInfo(result.info);
    });
  }

  return (
    <div className="flex min-h-screen items-center justify-center p-4 bg-gradient-to-br from-blue-50 via-indigo-50 to-violet-50">
      <div className="w-full max-w-sm space-y-6">

        {/* Branding */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-primary shadow-lg shadow-primary/25">
            <BookOpen className="w-7 h-7 text-white" />
          </div>
          <h1 className="text-2xl font-bold text-foreground">PROFEA</h1>
          <p className="text-sm text-muted-foreground">Tu asistente pedagógico con IA</p>
        </div>

        <Card className="shadow-lg border-0 bg-card/80 backdrop-blur-sm">

          {/* ── Estado: confirmar email ── */}
          {emailConfirmPending ? (
            <>
              <CardHeader className="pb-2">
                <CardTitle className="text-xl">Revisa tu correo</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-start gap-3 bg-green-50 border border-green-200 text-green-800 p-4 rounded-lg text-sm">
                  <Mail className="w-5 h-5 mt-0.5 shrink-0" />
                  <p>
                    Cuenta creada exitosamente. Enviamos un enlace de confirmación a{" "}
                    <strong>{registeredEmail}</strong>. Revisa tu bandeja de entrada
                    (y la carpeta de spam).
                  </p>
                </div>
                {resendInfo && (
                  <p className="text-xs text-muted-foreground bg-muted p-3 rounded-lg">
                    {resendInfo}
                  </p>
                )}
                <Button
                  variant="outline"
                  size="sm"
                  className="w-full gap-2"
                  disabled={isResending}
                  onClick={handleResend}
                >
                  <Mail className="w-4 h-4" />
                  {isResending ? "Enviando..." : "Reenviar correo de confirmación"}
                </Button>
              </CardContent>
              <CardFooter>
                <p className="text-sm text-center text-muted-foreground w-full">
                  Una vez confirmado,{" "}
                  <Link href="/login" className="text-primary hover:underline font-medium">
                    inicia sesión
                  </Link>
                </p>
              </CardFooter>
            </>
          ) : (

            /* ── Formulario de registro ── */
            <form onSubmit={handleSubmit}>
              <CardHeader className="pb-4">
                <CardTitle className="text-xl">Crear Cuenta</CardTitle>
                <CardDescription>
                  Regístrate gratis y empieza a ahorrar tiempo.
                </CardDescription>
              </CardHeader>

              <CardContent className="space-y-4">
                {error && (
                  <div className="text-sm font-medium text-destructive bg-destructive/10 p-3 rounded-lg">
                    {error}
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
                  <label htmlFor="password" className="text-sm font-medium leading-none">
                    Contraseña
                  </label>
                  <div className="relative">
                    <Input
                      id="password"
                      name="password"
                      type={showPassword ? "text" : "password"}
                      required
                      autoComplete="new-password"
                      className="bg-card pr-10"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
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

                  {/* Indicador de fuerza */}
                  {password.length > 0 && (
                    <div className="space-y-1">
                      <div className="h-1.5 w-full bg-muted rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${strength.color}`}
                          style={{ width: strength.width }}
                        />
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Contraseña: <span className="font-medium">{strength.label}</span>
                        {password.length < 8 && " — mínimo 8 caracteres"}
                      </p>
                    </div>
                  )}
                </div>

                {/* Confirm Password */}
                <div className="space-y-2">
                  <label htmlFor="confirmPassword" className="text-sm font-medium leading-none">
                    Confirmar Contraseña
                  </label>
                  <div className="relative">
                    <Input
                      id="confirmPassword"
                      name="confirmPassword"
                      type={showConfirm ? "text" : "password"}
                      required
                      autoComplete="new-password"
                      className="bg-card pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirm((v) => !v)}
                      aria-label={showConfirm ? "Ocultar confirmación de contraseña" : "Mostrar confirmación de contraseña"}
                      className="absolute inset-y-0 right-0 flex items-center px-3 text-muted-foreground hover:text-foreground transition-colors"
                    >
                      {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {/* Términos */}
                <div className="flex items-start gap-2 pt-1">
                  <input
                    id="terms"
                    type="checkbox"
                    checked={termsAccepted}
                    onChange={(e) => setTermsAccepted(e.target.checked)}
                    className="mt-0.5 accent-primary"
                  />
                  <label htmlFor="terms" className="text-xs text-muted-foreground leading-relaxed cursor-pointer">
                    Acepto los{" "}
                    <Link href="/terminos" className="text-primary hover:underline">
                      Términos de Uso
                    </Link>{" "}
                    y la{" "}
                    <Link href="/privacidad" className="text-primary hover:underline">
                      Política de Privacidad
                    </Link>
                  </label>
                </div>
              </CardContent>

              <CardFooter className="flex flex-col space-y-4">
                <Button className="w-full gap-2" type="submit" disabled={isPending}>
                  {isPending ? (
                    "Creando cuenta..."
                  ) : (
                    <>
                      <ShieldCheck className="w-4 h-4" />
                      Crear Cuenta Gratis
                    </>
                  )}
                </Button>
                <div className="text-sm text-center text-muted-foreground w-full space-y-1">
                  <p>
                    ¿Ya tienes una cuenta?{" "}
                    <Link href="/login" className="text-primary hover:underline font-medium">
                      Inicia sesión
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
          )}
        </Card>
      </div>
    </div>
  );
}
