"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ShieldCheck,
  FileText,
  Search,
  CheckCircle2,
  Clock,
  AlertCircle,
  Copy,
  Check,
  Scale,
  ArrowLeft,
} from "lucide-react";
import {
  submitArcopRequest,
  getArcopStatus,
  type SubmitArcopInput,
  type ArcopStatusResult,
} from "@/app/actions/arcop";

export default function SolicitudArcopPage() {
  const [activeTab, setActiveTab] = useState<"new" | "track">("new");

  // Form state
  const [requesterName, setRequesterName] = useState("");
  const [requesterEmail, setRequesterEmail] = useState("");
  const [requesterType, setRequesterType] = useState<SubmitArcopInput["requesterType"]>("DOCENTE");
  const [rightExercised, setRightExercised] = useState<SubmitArcopInput["rightExercised"]>("ACCESO");
  const [details, setDetails] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submittedData, setSubmittedData] = useState<{
    trackingToken: string;
    receivedAt: string;
    deadlineAt: string;
  } | null>(null);

  // Tracking state
  const [searchToken, setSearchToken] = useState("");
  const [isSearching, setIsSearching] = useState(false);
  const [trackResult, setTrackResult] = useState<ArcopStatusResult["request"] | null>(null);
  const [trackError, setTrackError] = useState<string | null>(null);

  // Copy state
  const [copied, setCopied] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setIsSubmitting(true);
    setSubmitError(null);

    const res = await submitArcopRequest({
      requesterName,
      requesterEmail,
      requesterType,
      rightExercised,
      details,
    });

    setIsSubmitting(false);
    if (!res.success) {
      setSubmitError(res.error || "Ocurrió un error al registrar la solicitud");
      return;
    }

    setSubmittedData({
      trackingToken: res.trackingToken!,
      receivedAt: res.receivedAt!,
      deadlineAt: res.deadlineAt!,
    });
  }

  async function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    if (!searchToken.trim()) return;

    setIsSearching(true);
    setTrackError(null);
    setTrackResult(null);

    const res = await getArcopStatus(searchToken);
    setIsSearching(false);

    if (!res.success) {
      setTrackError(res.error || "No se pudo consultar el estado");
      return;
    }

    setTrackResult(res.request || null);
  }

  function copyToClipboard(text: string) {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-indigo-50 to-violet-50 dark:from-slate-950 dark:via-indigo-950/20 dark:to-slate-900 py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-3xl mx-auto space-y-8">
        {/* Navigation & Header */}
        <div className="space-y-4">
          <Link
            href="/privacidad"
            className="inline-flex items-center text-sm font-medium text-primary hover:underline"
          >
            <ArrowLeft className="w-4 h-4 mr-1" />
            Volver a Política de Privacidad
          </Link>
          <div className="flex items-center space-x-3">
            <div className="p-3 bg-primary/10 rounded-xl text-primary">
              <Scale className="w-7 h-7" />
            </div>
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
                Portal de Derechos ARCOP
              </h1>
              <p className="text-sm text-muted-foreground mt-0.5">
                Ley N° 21.719 sobre Protección de Datos Personales (República de Chile)
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200">
              <Clock className="w-3.5 h-3.5 mr-1" /> Plazo legal: 30 días corridos
            </span>
            <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold bg-blue-100 text-blue-800 border border-blue-200">
              <ShieldCheck className="w-3.5 h-3.5 mr-1" /> Trazabilidad criptográfica SHA-256
            </span>
          </div>
        </div>

        {/* Tab Selector */}
        <div className="flex border-b border-border/60">
          <button
            type="button"
            onClick={() => setActiveTab("new")}
            className={`py-3 px-4 text-sm font-semibold border-b-2 flex items-center space-x-2 transition-colors ${
              activeTab === "new"
                ? "border-primary text-primary"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            <FileText className="w-4 h-4" />
            <span>Ingresar Nueva Solicitud</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("track")}
            className={`py-3 px-4 text-sm font-semibold border-b-2 flex items-center space-x-2 transition-colors ${
              activeTab === "track"
                ? "border-primary text-primary"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            <Search className="w-4 h-4" />
            <span>Consultar Estado con Token</span>
          </button>
        </div>

        {/* Tab 1: New Petition */}
        {activeTab === "new" && (
          <div className="bg-card rounded-2xl p-6 sm:p-8 shadow-sm border border-border/80 space-y-6">
            {submittedData ? (
              <div className="space-y-6 py-4">
                <div className="flex items-start space-x-4">
                  <div className="p-3 bg-emerald-100 text-emerald-700 rounded-full mt-1">
                    <CheckCircle2 className="w-8 h-8" />
                  </div>
                  <div>
                    <h2 className="text-xl font-bold text-foreground">
                      ¡Solicitud Registrada Exitosamente!
                    </h2>
                    <p className="text-sm text-muted-foreground mt-1">
                      Tu petición formal bajo la Ley 21.719 ha sido recepcionada con fecha{" "}
                      {new Date(submittedData.receivedAt).toLocaleDateString("es-CL")}.
                    </p>
                  </div>
                </div>

                <div className="bg-muted/50 rounded-xl p-5 border border-border/60 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                      Token Criptográfico de Consulta
                    </span>
                    <button
                      type="button"
                      onClick={() => copyToClipboard(submittedData.trackingToken)}
                      className="inline-flex items-center text-xs font-medium text-primary hover:text-primary/80 transition-colors"
                    >
                      {copied ? (
                        <>
                          <Check className="w-3.5 h-3.5 mr-1" /> Copiado
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5 mr-1" /> Copiar Token
                        </>
                      )}
                    </button>
                  </div>
                  <div className="font-mono text-xs sm:text-sm bg-background p-3 rounded-lg border border-border/80 break-all select-all text-foreground">
                    {submittedData.trackingToken}
                  </div>
                  <p className="text-xs text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/30 p-2.5 rounded-lg border border-amber-200/60 dark:border-amber-900/60">
                    <strong>Importante:</strong> Guarda este token en un lugar seguro. Es el único identificador que
                    te permitirá consultar el avance y la resolución oficial de tu solicitud sin revelar tu correo
                    ni datos identificatorios en consultas públicas.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div className="p-3 rounded-lg border border-border/60 bg-muted/20">
                    <span className="text-muted-foreground block">Fecha Límite Legal (30 días corridos):</span>
                    <strong className="text-foreground text-sm font-semibold">
                      {new Date(submittedData.deadlineAt).toLocaleDateString("es-CL", {
                        weekday: "long",
                        year: "numeric",
                        month: "long",
                        day: "numeric",
                      })}
                    </strong>
                  </div>
                  <div className="p-3 rounded-lg border border-border/60 bg-muted/20">
                    <span className="text-muted-foreground block">Autoridad de Supervisión:</span>
                    <strong className="text-foreground text-sm font-semibold">
                      Agencia de Protección de Datos Personales
                    </strong>
                  </div>
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSubmittedData(null);
                      setDetails("");
                    }}
                    className="px-4 py-2 text-sm font-medium text-primary bg-primary/10 hover:bg-primary/20 rounded-lg transition-colors"
                  >
                    Ingresar otra solicitud
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-6">
                {submitError && (
                  <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-sm flex items-center space-x-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{submitError}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-foreground uppercase tracking-wider">
                      Tipo de Titular *
                    </label>
                    <select
                      value={requesterType}
                      onChange={(e) => setRequesterType(e.target.value as SubmitArcopInput["requesterType"])}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-input bg-background focus:ring-2 focus:ring-primary focus:outline-none"
                    >
                      <option value="DOCENTE">Docente / Profesor</option>
                      <option value="APODERADO">Padre, Madre o Apoderado</option>
                      <option value="ESTUDIANTE">Estudiante</option>
                      <option value="OTRO">Otro titular de datos</option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-foreground uppercase tracking-wider">
                      Nombre Completo del Titular *
                    </label>
                    <input
                      type="text"
                      required
                      value={requesterName}
                      onChange={(e) => setRequesterName(e.target.value)}
                      placeholder="Ej. Constanza Morales Soto"
                      className="w-full px-3 py-2 text-sm rounded-lg border border-input bg-background focus:ring-2 focus:ring-primary focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-foreground uppercase tracking-wider">
                      Correo Electrónico de Contacto *
                    </label>
                    <input
                      type="email"
                      required
                      value={requesterEmail}
                      onChange={(e) => setRequesterEmail(e.target.value)}
                      placeholder="correo@ejemplo.cl"
                      className="w-full px-3 py-2 text-sm rounded-lg border border-input bg-background focus:ring-2 focus:ring-primary focus:outline-none"
                    />
                    <span className="text-[11px] text-muted-foreground block">
                      Enviaremos copia de la resolución formal a este correo.
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-foreground uppercase tracking-wider">
                      Derecho a Ejercer (ARCOP) *
                    </label>
                    <select
                      value={rightExercised}
                      onChange={(e) => setRightExercised(e.target.value as SubmitArcopInput["rightExercised"])}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-input bg-background focus:ring-2 focus:ring-primary focus:outline-none"
                    >
                      <option value="ACCESO">Acceso (Conocer qué datos personales tratamos)</option>
                      <option value="RECTIFICACION">Rectificación (Corregir datos inexactos o desactualizados)</option>
                      <option value="CANCELACION">Supresión / Eliminación (Derecho al olvido)</option>
                      <option value="OPOSICION">Oposición (Oponerse al tratamiento para fines específicos)</option>
                      <option value="PORTABILIDAD">Portabilidad (Recibir datos en formato estructurado)</option>
                      <option value="BLOQUEO">Bloqueo (Suspensión temporal del tratamiento)</option>
                      <option value="OPOSICION_PERFILADO">Oposición a Perfilamiento Automatizado</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-foreground uppercase tracking-wider">
                    Detalle y Fundamento de la Solicitud *
                  </label>
                  <textarea
                    required
                    rows={4}
                    value={details}
                    onChange={(e) => setDetails(e.target.value)}
                    placeholder="Describe con precisión qué datos deseas acceder, rectificar, suprimir u oponerte..."
                    className="w-full px-3 py-2 text-sm rounded-lg border border-input bg-background focus:ring-2 focus:ring-primary focus:outline-none resize-y"
                  />
                  <span className="text-[11px] text-muted-foreground block">
                    Mínimo 10 caracteres. Proporciona detalles suficientes para individualizar la información.
                  </span>
                </div>

                <div className="p-3 bg-muted/40 rounded-lg border border-border/60 text-xs text-muted-foreground space-y-1">
                  <p>
                    <strong>Aviso Legal (Ley 21.719 — Vigencia 1 de diciembre de 2026):</strong> En preparación y
                    alineación normativa, Profe A+ responderá tu solicitud en el plazo legal de 30 días corridos contados
                    desde su recepción (prorrogable fundadamente por hasta 30 días adicionales). La respuesta se enviará al
                    correo indicado y quedará accesible mediante el token de seguimiento asignado.
                  </p>
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="px-5 py-2.5 text-sm font-semibold text-white bg-primary hover:bg-primary/90 rounded-xl transition-colors disabled:opacity-50 shadow-sm"
                  >
                    {isSubmitting ? "Registrando solicitud..." : "Ingresar Solicitud Formal"}
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        {/* Tab 2: Track Petition */}
        {activeTab === "track" && (
          <div className="bg-card rounded-2xl p-6 sm:p-8 shadow-sm border border-border/80 space-y-6">
            <form onSubmit={handleSearch} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground uppercase tracking-wider">
                  Token Secreto de Seguimiento (64 caracteres)
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    required
                    value={searchToken}
                    onChange={(e) => setSearchToken(e.target.value)}
                    placeholder="Ingresa tu token de 64 caracteres..."
                    className="w-full px-3 py-2 text-sm rounded-lg border border-input bg-background font-mono focus:ring-2 focus:ring-primary focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={isSearching || !searchToken.trim()}
                    className="px-5 py-2 text-sm font-semibold text-white bg-primary hover:bg-primary/90 rounded-lg transition-colors disabled:opacity-50 shrink-0"
                  >
                    {isSearching ? "Buscando..." : "Consultar"}
                  </button>
                </div>
              </div>
            </form>

            {trackError && (
              <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-sm flex items-center space-x-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{trackError}</span>
              </div>
            )}

            {trackResult && (
              <div className="border border-border/80 rounded-xl p-5 bg-muted/20 space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-border/60">
                  <div>
                    <span className="text-xs text-muted-foreground uppercase font-semibold">Estado de Solicitud</span>
                    <div className="flex items-center space-x-2 mt-0.5">
                      <span
                        className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-bold ${
                          trackResult.status === "COMPLETED"
                            ? "bg-emerald-100 text-emerald-800"
                            : trackResult.status === "RECEIVED"
                            ? "bg-blue-100 text-blue-800"
                            : trackResult.status === "UNDER_REVIEW"
                            ? "bg-amber-100 text-amber-800"
                            : "bg-destructive/10 text-destructive"
                        }`}
                      >
                        {trackResult.status}
                      </span>
                      <span className="text-sm font-semibold text-foreground">
                        {trackResult.rightExercised}
                      </span>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="text-xs text-muted-foreground">Tipo de Titular:</span>
                    <div className="text-xs font-semibold text-foreground">{trackResult.requesterType}</div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div>
                    <span className="text-muted-foreground block">Fecha de Recepción:</span>
                    <strong className="text-foreground">
                      {new Date(trackResult.receivedAt).toLocaleDateString("es-CL", {
                        year: "numeric",
                        month: "long",
                        day: "numeric",
                      })}
                    </strong>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">Plazo Legal Límite:</span>
                    <strong className="text-foreground">
                      {new Date(trackResult.deadlineAt).toLocaleDateString("es-CL", {
                        year: "numeric",
                        month: "long",
                        day: "numeric",
                      })}
                    </strong>
                  </div>
                </div>

                {trackResult.resolvedAt && (
                  <div className="bg-background rounded-lg p-4 border border-border/80 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-foreground">Resolución Oficial</span>
                      <span className="text-muted-foreground">
                        Resuelto el: {new Date(trackResult.resolvedAt).toLocaleDateString("es-CL")}
                      </span>
                    </div>
                    {trackResult.outcome && (
                      <p>
                        <strong>Resultado:</strong> {trackResult.outcome}
                      </p>
                    )}
                    {trackResult.actionSummary && (
                      <p className="text-muted-foreground">
                        <strong>Medidas adoptadas:</strong> {trackResult.actionSummary}
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
