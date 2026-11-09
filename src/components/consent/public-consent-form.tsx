"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { ShieldCheck, ShieldAlert, CheckCircle2, XCircle, Clock, AlertTriangle, GraduationCap, ArrowRight } from "lucide-react";
import { ConsentLinkData, submitPublicConsentDecision } from "@/app/actions/consent";

interface PublicConsentFormProps {
  token: string;
  data: ConsentLinkData;
}

export function PublicConsentForm({ token, data }: PublicConsentFormProps) {
  const [submitting, setSubmitting] = useState(false);
  const [submittedDecision, setSubmittedDecision] = useState<string | null>(
    data.is_resolved ? data.current_decision : null
  );
  const [guardianName, setGuardianName] = useState(data.guardian_name || "");
  const [guardianPhone, setGuardianPhone] = useState(data.guardian_phone || "");

  // Handlers
  async function handleSubmit(decision: "GRANTED" | "REVOKED") {
    setSubmitting(true);
    try {
      const res = await submitPublicConsentDecision(
        token,
        decision,
        guardianName,
        guardianPhone
      );

      if (res.success && res.decision) {
        setSubmittedDecision(res.decision);
        if (res.decision === "GRANTED") {
          toast.success("¡Consentimiento autorizado con éxito!");
        } else {
          toast.info("Respuesta registrada: No autorizado.");
        }
      } else {
        toast.error(res.error || "No se pudo procesar la respuesta.");
      }
    } catch {
      toast.error("Error al enviar la confirmación. Intente nuevamente.");
    } finally {
      setSubmitting(false);
    }
  }

  // 1. Expired state
  if (data.is_expired && !submittedDecision) {
    return (
      <Card className="border-amber-200 shadow-md">
        <CardHeader className="text-center pb-2">
          <div className="w-12 h-12 rounded-full bg-amber-100 text-amber-700 mx-auto flex items-center justify-center mb-2">
            <Clock className="w-6 h-6" />
          </div>
          <CardTitle className="text-xl">Enlace Expirado</CardTitle>
          <CardDescription>
            Este enlace de confirmación superó el límite de tiempo de seguridad.
          </CardDescription>
        </CardHeader>
        <CardContent className="text-center text-sm text-muted-foreground py-4">
          <p>
            Por seguridad de los datos escolares, los enlaces tienen vigencia limitada.
            Por favor, solicite al docente responsable de <strong>{data.student_first_name} {data.student_last_name}</strong> que genere un nuevo enlace.
          </p>
        </CardContent>
      </Card>
    );
  }

  // 2. Revoked state
  if (data.is_revoked && !submittedDecision) {
    return (
      <Card className="border-red-200 shadow-md">
        <CardHeader className="text-center pb-2">
          <div className="w-12 h-12 rounded-full bg-red-100 text-red-700 mx-auto flex items-center justify-center mb-2">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <CardTitle className="text-xl">Enlace No Válido</CardTitle>
          <CardDescription>
            Este enlace fue cancelado o actualizado por el docente.
          </CardDescription>
        </CardHeader>
        <CardContent className="text-center text-sm text-muted-foreground py-4">
          <p>
            Si necesita registrar su consentimiento, comuníquese con el profesor/a del curso <strong>{data.course_name}</strong> para recibir el enlace actualizado.
          </p>
        </CardContent>
      </Card>
    );
  }

  // 3. Submitted / Resolved state
  if (submittedDecision) {
    const isGranted = submittedDecision === "GRANTED";
    return (
      <Card className={`shadow-md border ${isGranted ? "border-emerald-200" : "border-slate-200"}`}>
        <CardHeader className="text-center pb-2">
          <div
            className={`w-14 h-14 rounded-full mx-auto flex items-center justify-center mb-2 ${
              isGranted
                ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400"
                : "bg-slate-100 text-slate-700 dark:bg-slate-900 dark:text-slate-400"
            }`}
          >
            {isGranted ? <CheckCircle2 className="w-8 h-8" /> : <XCircle className="w-8 h-8" />}
          </div>
          <CardTitle className="text-2xl">
            {isGranted ? "Consentimiento Confirmado" : "Respuesta Registrada"}
          </CardTitle>
          <CardDescription>
            {isGranted
              ? `Ha autorizado las comunicaciones escolares de ${data.student_first_name}.`
              : `Ha registrado no autorizar el canal directo para ${data.student_first_name}.`}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 py-4 text-center text-sm text-muted-foreground">
          <div className="bg-muted/40 p-4 rounded-lg border text-left space-y-1">
            <p className="text-xs text-muted-foreground">Detalle del registro:</p>
            <p className="font-medium text-foreground">
              Estudiante: {data.student_first_name} {data.student_last_name} ({data.course_name})
            </p>
            {guardianName && <p className="text-foreground">Apoderado: {guardianName}</p>}
            {guardianPhone && <p className="text-foreground">Teléfono registrado: {guardianPhone}</p>}
            <p className="text-xs pt-1 text-muted-foreground">
              Estado: <span className="font-semibold text-foreground">{isGranted ? "Autorizado" : "No autorizado"}</span>
            </p>
          </div>
          <p className="text-xs text-muted-foreground">
            El docente ya cuenta con esta actualización en su plataforma de gestión pedagógica. Puede cerrar esta ventana con seguridad.
          </p>
        </CardContent>
      </Card>
    );
  }

  // 4. Active submission form
  return (
    <Card className="shadow-lg border-indigo-100 dark:border-indigo-900/50">
      <CardHeader className="text-center pb-4">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300 text-xs font-semibold mx-auto mb-2 border border-indigo-100 dark:border-indigo-900">
          <GraduationCap className="w-3.5 h-3.5" />
          {data.course_name}
        </div>
        <CardTitle className="text-2xl font-bold tracking-tight">
          Consentimiento para Comunicaciones Escolares
        </CardTitle>
        <CardDescription className="text-sm text-balance max-w-md mx-auto mt-1">
          Autorización oficial para que el docente pueda enviarle reportes pedagógicos, avisos y avisos escolares sobre <strong>{data.student_first_name} {data.student_last_name}</strong>.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-5">
        <div className="bg-indigo-50/60 dark:bg-indigo-950/30 rounded-xl p-4 border border-indigo-100/80 dark:border-indigo-900/50 space-y-2 text-sm">
          <h4 className="font-semibold text-indigo-950 dark:text-indigo-200 flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            ¿Para qué se solicita esta autorización?
          </h4>
          <p className="text-indigo-900/80 dark:text-indigo-300/80 text-xs leading-relaxed">
            Permite al profesor titular compartir resúmenes formativos de avance, felicitaciones, recordatorios de evaluaciones y alertas oportunas directamente a su teléfono mediante canales oficiales y respetuosos.
          </p>
        </div>

        <div className="space-y-3 pt-1">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Datos de contacto del apoderado
          </h4>
          <div className="space-y-2">
            <Label htmlFor="guardian-name" className="text-xs">
              Nombre y apellido del apoderado/a
            </Label>
            <Input
              id="guardian-name"
              placeholder="Ej: Carmen Gloria Soto"
              value={guardianName}
              onChange={(e) => setGuardianName(e.target.value)}
              className="text-sm"
              disabled={submitting}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="guardian-phone" className="text-xs">
              Teléfono de contacto (WhatsApp)
            </Label>
            <Input
              id="guardian-phone"
              placeholder="Ej: +56 9 1234 5678"
              value={guardianPhone}
              onChange={(e) => setGuardianPhone(e.target.value)}
              className="text-sm"
              disabled={submitting}
            />
            <p className="text-[11px] text-muted-foreground">
              Utilizado únicamente para las comunicaciones escolares oficiales de este curso.
            </p>
          </div>
        </div>

        <div className="pt-2 space-y-3">
          <Button
            type="button"
            className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-medium py-5 gap-2 shadow-sm"
            onClick={() => handleSubmit("GRANTED")}
            disabled={submitting}
          >
            <ShieldCheck className="w-5 h-5" />
            <span>Autorizar Comunicaciones Escolares</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            className="w-full text-muted-foreground hover:text-foreground text-xs py-2 border-border"
            onClick={() => handleSubmit("REVOKED")}
            disabled={submitting}
          >
            <ShieldAlert className="w-4 h-4 mr-1 text-muted-foreground" />
            No autorizar / Preferir no recibir comunicaciones
          </Button>
        </div>
      </CardContent>

      <CardFooter className="flex flex-col text-center border-t py-4 text-[11px] text-muted-foreground space-y-1">
        <p>Profe A+ • Plataforma Docente Protegida</p>
        <p>Tratamiento confidencial de datos de conformidad con la ley de protección de la vida privada.</p>
      </CardFooter>
    </Card>
  );
}
