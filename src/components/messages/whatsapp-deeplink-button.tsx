"use client";

import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { MessageCircle, ExternalLink, ShieldCheck, AlertCircle, Copy, Check } from "lucide-react";
import {
  normalizePhoneNumber,
  buildWhatsAppDeepLink,
  maskPhoneNumber,
} from "@/lib/communications/phone-utils";
import { updateStudentGuardianContact } from "@/app/actions/students";
import { recordWhatsAppDeepLinkOpened } from "@/app/actions/messages";

export interface WhatsAppDeepLinkButtonProps {
  messageText: string;
  studentId?: string | null;
  studentName?: string | null;
  initialPhone?: string | null;
  initialGuardianName?: string | null;
  initialConsentStatus?: string | null;
  messageId?: string | null;
  onSuccess?: () => void;
  variant?: "default" | "outline" | "secondary";
  className?: string;
}

export function WhatsAppDeepLinkButton({
  messageText,
  studentId,
  studentName,
  initialPhone,
  initialGuardianName,
  initialConsentStatus = "PENDING",
  messageId,
  onSuccess,
  className = "",
}: WhatsAppDeepLinkButtonProps) {
  const effectiveConsent =
    initialConsentStatus === "GRANTED"
      ? "GRANTED"
      : initialConsentStatus === "REVOKED"
      ? "REVOKED"
      : "PENDING";

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [missingPhoneOpen, setMissingPhoneOpen] = useState(false);
  const [phoneInput, setPhoneInput] = useState(initialPhone || "");
  const [guardianNameInput, setGuardianNameInput] = useState(initialGuardianName || "");
  const [saveToRoster, setSaveToRoster] = useState(true);
  const [consentConfirmed, setConsentConfirmed] = useState(effectiveConsent === "GRANTED");
  const [copied, setCopied] = useState(false);
  const [phoneError, setPhoneError] = useState<string | null>(null);
  // Contacto confirmado en el diálogo: reemplaza al guardado en la ficha.
  const [confirmedContact, setConfirmedContact] = useState<{ phone: string; guardian: string } | null>(null);

  // Sync state when props change
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPhoneInput(initialPhone || "");
    setGuardianNameInput(initialGuardianName || "");
    const eff =
      initialConsentStatus === "GRANTED"
        ? "GRANTED"
        : initialConsentStatus === "REVOKED"
        ? "REVOKED"
        : "PENDING";
    setConsentConfirmed(eff === "GRANTED");
    setPhoneError(null);
    setConfirmedContact(null);
  }, [studentId, initialPhone, initialGuardianName, initialConsentStatus]);

  // Active contact values
  const currentPhone = confirmedContact?.phone ?? (initialPhone || phoneInput);
  const currentGuardian = confirmedContact?.guardian || initialGuardianName || guardianNameInput;

  function handleClick() {
    if (!messageText || !messageText.trim()) {
      toast.error("El mensaje no puede estar vacío.");
      return;
    }

    if (effectiveConsent === "REVOKED") {
      toast.error("Canal no autorizado: el apoderado ha revocado el consentimiento para comunicaciones por WhatsApp.");
      return;
    }

    if (!currentPhone) {
      setPhoneError(null);
      setMissingPhoneOpen(true);
      return;
    }

    const norm = normalizePhoneNumber(currentPhone, "CL");
    if (!norm.valid) {
      setPhoneError(norm.error || "Número de teléfono inválido.");
      setMissingPhoneOpen(true);
      return;
    }

    if (effectiveConsent === "PENDING" && !consentConfirmed) {
      setPhoneError(null);
      setMissingPhoneOpen(true);
      return;
    }

    setConfirmOpen(true);
  }

  async function handleConfirmAndOpen() {
    if (effectiveConsent === "REVOKED" || !consentConfirmed) {
      toast.error("Canal no autorizado: falta consentimiento válido del apoderado.");
      return;
    }

    const norm = normalizePhoneNumber(currentPhone, "CL");
    if (!norm.valid) {
      toast.error(norm.error || "Número de teléfono inválido.");
      return;
    }

    const res = buildWhatsAppDeepLink({
      phone: norm.normalized,
      message: messageText,
      defaultCountry: "CL",
    });

    if (!res.valid || !res.url) {
      toast.error(res.error || "Error al generar enlace de WhatsApp.");
      return;
    }

    // Abrir en otra pestaña. No se usa la opción "noopener" porque con ella el navegador
    // siempre devuelve null y no se podría distinguir una ventana bloqueada de una abierta
    // (el docente veía el aviso de bloqueo aunque WhatsApp sí abría). El mismo aislamiento
    // se logra anulando opener.
    const opened = window.open(res.url, "_blank");
    if (!opened) {
      // Bloqueada: el mensaje no se abrió, así que no se registra y el diálogo
      // queda abierto para reintentar o copiar.
      toast.warning("El navegador bloqueó la ventana emergente. Usa el botón copiar.");
      return;
    }
    try {
      opened.opener = null;
    } catch {
      // Ventana de otro origen: el navegador ya la aísla.
    }
    toast.success("WhatsApp abierto. Recuerda presionar Enviar en la app.");

    // Audit action in background if messageId exists
    if (messageId) {
      try {
        await recordWhatsAppDeepLinkOpened(messageId, res.phoneMasked);
      } catch (err) {
        console.error("[WHATSAPP_OPEN_AUDIT_FAILED]");
      }
    }

    setConfirmOpen(false);
    onSuccess?.();
  }

  async function handleSaveContactAndProceed() {
    const norm = normalizePhoneNumber(phoneInput, "CL");
    if (!norm.valid) {
      setPhoneError(norm.error || "Número de teléfono inválido.");
      return;
    }
    setPhoneError(null);

    if (!consentConfirmed) {
      toast.error("Se requiere confirmación de consentimiento para contactar al apoderado.");
      return;
    }

    // Save contact to student profile if requested and studentId exists
    if (saveToRoster && studentId) {
      try {
        const updateRes = await updateStudentGuardianContact(studentId, {
          guardian_name: guardianNameInput.trim() || null,
          guardian_phone: norm.normalized,
          guardian_relationship: "apoderado",
          consent_status: "GRANTED",
        });

        if (!updateRes.success) {
          toast.error(updateRes.error || "Error al guardar el contacto del estudiante.");
        } else {
          toast.success("Teléfono guardado en la ficha del alumno.");
        }
      } catch {
        toast.error("Error al actualizar la ficha del alumno.");
      }
    }

    setConfirmedContact({ phone: norm.normalized, guardian: guardianNameInput.trim() });
    setMissingPhoneOpen(false);
    setConfirmOpen(true);
  }

  function handleCopyFallback() {
    navigator.clipboard.writeText(messageText);
    setCopied(true);
    toast.success("Mensaje copiado al portapapeles.");
    setTimeout(() => setCopied(false), 3000);
  }

  const phoneRes = currentPhone ? normalizePhoneNumber(currentPhone, "CL") : null;
  const deepLinkRes = phoneRes?.valid
    ? buildWhatsAppDeepLink({ phone: phoneRes.normalized, message: messageText, defaultCountry: "CL" })
    : null;

  return (
    <>
      <Button
        type="button"
        onClick={handleClick}
        className={`bg-emerald-600 hover:bg-emerald-700 text-white gap-2 font-medium shadow-sm transition-all ${className}`}
      >
        <MessageCircle className="w-4 h-4 fill-current" />
        Abrir en WhatsApp
      </Button>

      {/* Confirmation & Preview Modal */}
      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400">
              <MessageCircle className="w-5 h-5" />
              Confirmar Envío por WhatsApp
            </DialogTitle>
            <DialogDescription>
              El mensaje se pre-cargará en WhatsApp para que tú lo revises antes de enviarlo.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            {/* Recipient summary */}
            <div className="p-3 bg-muted/60 rounded-lg border border-border space-y-1 text-sm">
              <div className="flex justify-between items-center">
                <span className="text-muted-foreground">Destinatario:</span>
                <span className="font-semibold text-foreground">
                  {currentGuardian ? `${currentGuardian} ` : ""}
                  {studentName ? `(Apoderado de ${studentName})` : "Apoderado"}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-muted-foreground">Teléfono:</span>
                <span className="font-mono text-foreground font-medium">
                  {phoneRes?.valid ? phoneRes.formatted : maskPhoneNumber(currentPhone)}
                </span>
              </div>
              {consentConfirmed ? (
                <div className="flex items-center gap-1.5 pt-1 text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Canal autorizado y consentimiento registrado</span>
                </div>
              ) : (
                <div className="flex items-center gap-1.5 pt-1 text-xs text-amber-600 dark:text-amber-400 font-medium">
                  <AlertCircle className="w-3.5 h-3.5" />
                  <span>Canal pendiente de confirmación de consentimiento</span>
                </div>
              )}
            </div>

            {/* Warnings if RUT is detected */}
            {deepLinkRes?.warnings && deepLinkRes.warnings.length > 0 && (
              <div className="p-2.5 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-md flex items-start gap-2 text-xs text-amber-800 dark:text-amber-300">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  {deepLinkRes.warnings.map((w, idx) => (
                    <p key={idx}>{w}</p>
                  ))}
                </div>
              </div>
            )}

            {/* Preview snippet */}
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Vista previa del mensaje a enviar:</Label>
              <div className="max-h-36 overflow-y-auto p-3 bg-card border border-border rounded-md text-xs font-sans whitespace-pre-wrap leading-relaxed">
                {messageText}
              </div>
            </div>

            <p className="text-xs text-muted-foreground leading-normal">
              <strong>Control docente final:</strong> PROFE A+ nunca envía mensajes de forma automática. Al hacer clic, WhatsApp abrirá el chat con este texto ya escrito.
            </p>
          </div>

          <DialogFooter className="flex sm:justify-between gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleCopyFallback}
              className="gap-1.5 text-xs"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-green-600" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? "Copiado" : "Copiar texto"}
            </Button>
            <div className="flex gap-2">
              <Button type="button" variant="ghost" size="sm" onClick={() => setConfirmOpen(false)}>
                Cancelar
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={handleConfirmAndOpen}
                disabled={!consentConfirmed}
                className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5 text-xs font-medium disabled:opacity-50"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Continuar a WhatsApp
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Missing Phone Number Dialog */}
      <Dialog open={missingPhoneOpen} onOpenChange={setMissingPhoneOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-foreground">
              <MessageCircle className="w-5 h-5 text-emerald-600" />
              Teléfono de Contacto del Apoderado
            </DialogTitle>
            <DialogDescription>
              {studentName
                ? `Ingresa el número de WhatsApp para contactar a la familia de ${studentName}.`
                : "Ingresa el número de WhatsApp del destinatario."}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label htmlFor="wp-guardian-name" className="text-sm">
                Nombre del Apoderado (Opcional)
              </Label>
              <Input
                id="wp-guardian-name"
                placeholder="Ej: Carmen Gómez"
                value={guardianNameInput}
                onChange={(e) => setGuardianNameInput(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="wp-phone-input" className="text-sm">
                WhatsApp del Apoderado <span className="text-red-500">*</span>
              </Label>
              <Input
                id="wp-phone-input"
                placeholder="+56 9 1234 5678 o 912345678"
                value={phoneInput}
                onChange={(e) => {
                  setPhoneInput(e.target.value);
                  setPhoneError(null);
                }}
                className={phoneError ? "border-red-500 focus-visible:ring-red-500" : ""}
              />
              {phoneError ? (
                <p className="text-xs text-red-500">{phoneError}</p>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Formato Chile: 9 dígitos móviles (ej: +56 9 1234 5678).
                </p>
              )}
            </div>

            {studentId && (
              <div className="flex items-start space-x-2 pt-1">
                <input
                  type="checkbox"
                  id="wp-save-roster"
                  checked={saveToRoster}
                  onChange={(e) => setSaveToRoster(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-border text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                />
                <Label htmlFor="wp-save-roster" className="text-xs font-normal leading-snug cursor-pointer">
                  Guardar este teléfono en la ficha del alumno para futuras comunicaciones
                </Label>
              </div>
            )}

            <div className="flex items-start space-x-2">
              <input
                type="checkbox"
                id="wp-consent"
                checked={consentConfirmed}
                onChange={(e) => setConsentConfirmed(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-border text-emerald-600 focus:ring-emerald-500 cursor-pointer"
              />
              <Label htmlFor="wp-consent" className="text-xs font-normal leading-snug cursor-pointer">
                Cuento con autorización del apoderado o del establecimiento para comunicaciones escolares (Consentimiento informado)
              </Label>
            </div>
          </div>

          <DialogFooter className="flex sm:justify-between gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                handleCopyFallback();
                setMissingPhoneOpen(false);
              }}
              className="gap-1.5 text-xs"
            >
              <Copy className="w-3.5 h-3.5" />
              Copiar texto en vez
            </Button>
            <div className="flex gap-2">
              <Button type="button" variant="ghost" size="sm" onClick={() => setMissingPhoneOpen(false)}>
                Cancelar
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={handleSaveContactAndProceed}
                disabled={!phoneInput.trim() || !consentConfirmed}
                className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium"
              >
                Continuar
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
