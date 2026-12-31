"use client";

import { useState, useTransition } from "react";
import { useRouter, usePathname } from "next/navigation";
import { signup, resendConfirmation } from "@/app/actions/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Eye, EyeOff, Mail, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useAuthModal } from "./auth-modal-provider";

function passwordStrength(pw: string): { label: string; color: string; width: string } {
  if (pw.length === 0) return { label: "", color: "", width: "0%" };
  if (pw.length < 8) return { label: "Debil", color: "bg-red-400", width: "33%" };
  if (pw.length < 12 && !/[^a-zA-Z0-9]/.test(pw))
    return { label: "Aceptable", color: "bg-yellow-400", width: "66%" };
  return { label: "Buena", color: "bg-green-500", width: "100%" };
}

interface SignupFormProps {
  onSuccess?: () => void;
  isModal?: boolean;
}

export function SignupForm({ onSuccess, isModal }: SignupFormProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { openModal } = useAuthModal();

  const [isPending, startTransition] = useTransition();
  const [isResending, startResend] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [resendInfo, setResendInfo] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [password, setPassword] = useState("");
  // R2: checkboxes start unchecked -- no defaultChecked, no prechecked, no implicitly true
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [privacyAccepted, setPrivacyAccepted] = useState(false);
  const [responsibilityAccepted, setResponsibilityAccepted] = useState(false);
  const [registeredEmail, setRegisteredEmail] = useState<string | null>(null);

  const strength = passwordStrength(password);
  const emailConfirmPending = info === "confirm_email";

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setInfo(null);

    // UX guard (server will also validate independently)
    if (!termsAccepted || !privacyAccepted || !responsibilityAccepted) {
      setError("Debes aceptar los tres documentos legales para continuar.");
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

    // R2: Physically append acceptance values to FormData so server can validate them.
    // React state is UX-only; server reads these FormData values as authority.
    // SIGNUP_TERMS_FIELD_CONNECTED=true
    formData.set("termsAccepted", termsAccepted ? "true" : "false");
    // SIGNUP_PRIVACY_FIELD_CONNECTED=true
    formData.set("privacyAccepted", privacyAccepted ? "true" : "false");
    // SIGNUP_TEACHER_RESPONSIBILITY_FIELD_CONNECTED=true
    formData.set("teacherResponsibilityAccepted", responsibilityAccepted ? "true" : "false");
    formData.set("terms", termsAccepted ? "true" : "false");
    formData.set("privacy", privacyAccepted ? "true" : "false");
    formData.set("responsibility", responsibilityAccepted ? "true" : "false");

    formData.append("preventRedirect", "true");

    startTransition(async () => {
      const result = await signup(formData);
      if (result?.error) {
        setError(result.error);
      } else if (result?.info === "confirm_email") {
        setRegisteredEmail(email);
        setInfo("confirm_email");
      } else if (result?.success) {
        if (onSuccess) {
          onSuccess();
        } else if (pathname !== "/signup") {
          router.refresh();
        } else {
          router.push("/app");
        }
      }
    });
  }

  async function handleResend() {
    if (!registeredEmail) return;
    startResend(async () => {
      const formData = new FormData();
      formData.set("email", registeredEmail);
      const result = await resendConfirmation(formData);
      if (result?.error) {
        setResendInfo(result.error);
      } else if (result?.info) {
        setResendInfo(result.info);
      }
    });
  }

  if (emailConfirmPending) {
    return (
      <div className="space-y-4">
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
          type="button"
        >
          <Mail className="w-4 h-4" />
          {isResending ? "Enviando..." : "Reenviar correo de confirmación"}
        </Button>
        <div className="text-sm text-center text-muted-foreground w-full">
          Una vez confirmado,{" "}
          {isModal ? (
            <button type="button" onClick={() => openModal("login")} className="text-primary hover:underline font-medium">
              inicia sesión
            </button>
          ) : (
            <Link href="/login" className="text-primary hover:underline font-medium">
              inicia sesión
            </Link>
          )}
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && (
        <div className="text-sm font-medium text-destructive bg-destructive/10 p-3 rounded-lg">
          {error}
        </div>
      )}

      {/* Email */}
      <div className="space-y-2">
        <label htmlFor="email" className="text-sm font-medium leading-none">
          Correo electrónico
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

        {password.length > 0 && (
          <div className="space-y-1 mt-2">
            <div className="h-1.5 w-full bg-muted rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${strength.color}`}
                style={{ width: strength.width }}
              />
            </div>
            <p className="text-xs text-muted-foreground">
              Contrasena: <span className="font-medium">{strength.label}</span>
              {password.length < 8 && " — minimo 8 caracteres"}
            </p>
          </div>
        )}
      </div>

      {/* Confirm Password */}
      <div className="space-y-2">
        <label htmlFor="confirmPassword" className="text-sm font-medium leading-none">
          Confirmar contraseña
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

      {/* Terminos -- R2: no defaultChecked, starts unchecked, requires explicit user action */}
      <div className="flex items-start gap-2 pt-1">
        <input
          id="terms"
          name="termsAccepted"
          value="true"
          type="checkbox"
          checked={termsAccepted}
          onChange={(e) => setTermsAccepted(e.target.checked)}
          className="mt-0.5 accent-primary"
        />
        <label htmlFor="terms" className="text-xs text-muted-foreground leading-relaxed cursor-pointer">
          Acepto los{" "}
          <Link href="/terminos" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
            Términos y Condiciones de Profe A+
          </Link>
        </label>
      </div>

      {/* Privacidad -- R2: no defaultChecked, starts unchecked */}
      <div className="flex items-start gap-2 pt-1">
        <input
          id="privacy"
          name="privacyAccepted"
          value="true"
          type="checkbox"
          checked={privacyAccepted}
          onChange={(e) => setPrivacyAccepted(e.target.checked)}
          className="mt-0.5 accent-primary"
        />
        <label htmlFor="privacy" className="text-xs text-muted-foreground leading-relaxed cursor-pointer">
          Acepto la{" "}
          <Link href="/politica-de-privacidad" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
            Política de Privacidad de Profe A+
          </Link>
        </label>
      </div>

      {/* Responsabilidad Docente -- R2: no defaultChecked, starts unchecked */}
      <div className="flex items-start gap-2 pt-1">
        <input
          id="responsibility"
          name="teacherResponsibilityAccepted"
          value="true"
          type="checkbox"
          checked={responsibilityAccepted}
          onChange={(e) => setResponsibilityAccepted(e.target.checked)}
          className="mt-0.5 accent-primary"
        />
        <label htmlFor="responsibility" className="text-xs text-muted-foreground leading-relaxed cursor-pointer">
          <Link href="/responsabilidad-docente" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline font-medium block mb-1">
            Declaración de Responsabilidad Docente y Uso de Datos de Estudiantes
          </Link>
          Declaro que soy responsable de los datos de estudiantes que ingreso y que revisaré todo contenido generado por IA antes de usarlo.
        </label>
      </div>

      <div className="pt-2 flex flex-col space-y-4">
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
            {isModal ? (
              <button type="button" onClick={() => openModal("login")} className="text-primary hover:underline font-medium">
                Inicia sesión
              </button>
            ) : (
              <Link href="/login" className="text-primary hover:underline font-medium">
                Inicia sesión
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