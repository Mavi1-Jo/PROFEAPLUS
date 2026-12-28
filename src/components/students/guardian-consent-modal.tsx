"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { ShieldCheck, ShieldAlert, Clock, Copy, Check, MessageCircle, ExternalLink, RefreshCw, Ban } from "lucide-react";
import { createGuardianConsentLink, revokeGuardianConsentLink } from "@/app/actions/consent";
import { buildWhatsAppDeepLink } from "@/lib/communications/phone-utils";

interface GuardianConsentModalProps {
  studentId: string;
  studentName: string;
  guardianName?: string | null;
  guardianPhone?: string | null;
  initialConsentStatus?: "GRANTED" | "PENDING" | "REVOKED" | string | null;
  triggerClassName?: string;
  onStatusChange?: (newStatus: string) => void;
}

export function GuardianConsentModal({
  studentId,
  studentName,
  guardianName,
  guardianPhone,
  initialConsentStatus = "PENDING",
  triggerClassName,
  onStatusChange,
}: GuardianConsentModalProps) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [expiresAt, setExpiresAt] = useState<string | null>(null);
  const [currentStatus, setCurrentStatus] = useState<string>(initialConsentStatus || "PENDING");

  async function handleGenerateLink() {
    setLoading(true);
    try {
      const res = await createGuardianConsentLink(studentId, 7);
      if (res.success && res.sharePath) {
        const fullUrl = `${window.location.origin}${res.sharePath}`;
        setShareUrl(fullUrl);
        setExpiresAt(res.expiresAt || null);
        setCurrentStatus("PENDING");
        onStatusChange?.("PENDING");
        toast.success("Enlace seguro de consentimiento generado.");
      } else {
        toast.error(res.error || "No se pudo generar el enlace.");
      }
    } catch {
      toast.error("Error al generar el enlace de consentimiento.");
    } finally {
      setLoading(false);
    }
  }

  function handleCopy() {
    if (!shareUrl) return;
    navigator.clipboard.writeText(shareUrl);
    setCopied(true);
    toast.success("Enlace copiado al portapapeles.");
    setTimeout(() => setCopied(false), 2500);
  }

  function handleShareWhatsApp() {
    if (!shareUrl) return;
    const msg = `Estimado/a apoderado/a de ${studentName}: Le comparto el enlace seguro para autorizar o actualizar el consentimiento de comunicaciones escolares: ${shareUrl}`;
    const linkResult = buildWhatsAppDeepLink({ phone: guardianPhone || "", message: msg });
    if (linkResult.valid && linkResult.url) {
      window.open(linkResult.url, "_blank", "noopener,noreferrer");
    } else {
      toast.error(linkResult.error || "No se pudo generar el enlace de WhatsApp.");
    }
  }

  const statusBadge = () => {
    switch (currentStatus) {
      case "GRANTED":
        return (
          <Badge className="bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border-emerald-300 hover:bg-emerald-100 flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5" /> Autorizado
          </Badge>
        );
      case "REVOKED":
        return (
          <Badge className="bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300 border-red-300 hover:bg-red-100 flex items-center gap-1">
            <ShieldAlert className="w-3.5 h-3.5" /> Revocado
          </Badge>
        );
      case "PENDING":
      default:
        return (
          <Badge className="bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border-amber-300 hover:bg-amber-100 flex items-center gap-1">
            <Clock className="w-3.5 h-3.5" /> Pendiente
          </Badge>
        );
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={
        <Button
          variant="outline"
          size="sm"
          className={triggerClassName || "gap-1.5 text-xs h-8 border-indigo-200 text-indigo-700 hover:bg-indigo-50 dark:border-indigo-900/60 dark:text-indigo-300 dark:hover:bg-indigo-950/30"}
          title="Gestionar consentimiento del apoderado"
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          Consentimiento
        </Button>
      } />
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center justify-between text-lg">
            <span>Consentimiento Familiar</span>
            {statusBadge()}
          </DialogTitle>
          <DialogDescription>
            Gestiona la autorización del apoderado para recibir comunicaciones y reportes pedagógicos sobre <strong>{studentName}</strong>.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-3">
          <div className="rounded-lg border p-3 bg-muted/30 space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Apoderado:</span>
              <span className="font-medium text-foreground">{guardianName || "No registrado"}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Teléfono:</span>
              <span className="font-medium text-foreground">{guardianPhone || "No registrado"}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Estado actual:</span>
              <span className="font-semibold">{currentStatus === "GRANTED" ? "Comunicaciones autorizadas" : currentStatus === "REVOKED" ? "Comunicaciones no autorizadas" : "Esperando confirmación"}</span>
            </div>
          </div>

          {shareUrl ? (
            <div className="space-y-3 p-3 bg-indigo-50/50 dark:bg-indigo-950/20 rounded-lg border border-indigo-100 dark:border-indigo-900/40">
              <Label className="text-xs font-semibold text-indigo-900 dark:text-indigo-300">
                Enlace seguro generado (Válido por 7 días)
              </Label>
              <div className="flex items-center gap-2">
                <Input
                  readOnly
                  value={shareUrl}
                  className="text-xs font-mono bg-background"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleCopy}
                  className="shrink-0 gap-1"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? "Copiado" : "Copiar"}
                </Button>
              </div>

              <div className="flex gap-2 pt-1">
                {guardianPhone && (
                  <Button
                    type="button"
                    size="sm"
                    className="flex-1 gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs h-8"
                    onClick={handleShareWhatsApp}
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    Enviar por WhatsApp
                  </Button>
                )}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="flex-1 gap-1.5 text-xs h-8"
                  onClick={() => window.open(shareUrl, "_blank")}
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Abrir enlace
                </Button>
              </div>
            </div>
          ) : (
            <div className="text-center py-2 space-y-2">
              <p className="text-xs text-muted-foreground">
                Genera un enlace web de un solo uso para que el apoderado confirme o revoque su consentimiento de forma directa y segura.
              </p>
              <Button
                type="button"
                onClick={handleGenerateLink}
                disabled={loading}
                className="w-full gap-2"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
                Generar Enlace de Consentimiento
              </Button>
            </div>
          )}
        </div>

        <DialogFooter className="flex sm:justify-between items-center gap-2">
          {shareUrl && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleGenerateLink}
              disabled={loading}
              className="text-xs text-muted-foreground hover:text-foreground"
            >
              Regenerar enlace
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setOpen(false)}
          >
            Cerrar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
