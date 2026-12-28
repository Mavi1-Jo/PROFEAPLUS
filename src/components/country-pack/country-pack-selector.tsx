"use client";

import { useState, useTransition } from "react";
import {
  type FullCountryPack,
} from "@/lib/country-pack/country-pack-service";
import type { CountryPackSummary } from "@/app/actions/country-pack";
import { updateTeacherCountryPack } from "@/app/actions/country-pack";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Globe,
  CheckCircle2,
  AlertCircle,
  BookOpen,
  GraduationCap,
  Building2,
  Scale,
  Sparkles,
  Loader2,
} from "lucide-react";

interface CountryPackSelectorProps {
  initialActivePack: FullCountryPack;
  initialConfirmed: boolean;
  availablePacks: CountryPackSummary[];
  isAuthenticated: boolean;
}

const COUNTRY_FLAGS: Record<string, string> = {
  CL: "🇨🇱",
  MX: "🇲🇽",
  CO: "🇨🇴",
  PE: "🇵🇪",
  AR: "🇦🇷",
};

/** Nombre visible de cada término; la clave interna no se muestra al docente. */
const VOCABULARY_LABELS: Record<string, string> = {
  course: "Grupo de clases",
  grade_level: "Nivel",
  guardian: "Responsable del alumno",
  head_teacher: "Profesor a cargo",
  school: "Establecimiento",
  academic_lead: "Jefatura académica",
  student_id: "Identificación del alumno",
};

export function CountryPackSelector({
  initialActivePack,
  initialConfirmed,
  availablePacks,
  isAuthenticated,
}: CountryPackSelectorProps) {
  const [activePack, setActivePack] = useState<FullCountryPack>(initialActivePack);
  const [selectedCode, setSelectedCode] = useState<string>(
    initialActivePack.metadata.country_code
  );
  const [isConfirmed, setIsConfirmed] = useState<boolean>(initialConfirmed);
  const [isPending, startTransition] = useTransition();
  const [statusMessage, setStatusMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const handleSelectCountry = (code: string) => {
    setSelectedCode(code);
    setStatusMessage(null);
  };

  const handleApplyCountry = () => {
    if (!isAuthenticated) {
      setStatusMessage({
        type: "error",
        text: "Inicia sesión para guardar tu país permanentemente en tu perfil.",
      });
      return;
    }

    startTransition(async () => {
      const result = await updateTeacherCountryPack(selectedCode);
      if (result.success && result.activePack) {
        setActivePack(result.activePack);
        setIsConfirmed(true);
        setStatusMessage({
          type: "success",
          text: `Configuración regional actualizada a ${result.activePack.metadata.country_name}.`,
        });
      } else {
        setStatusMessage({
          type: "error",
          text: result.error || "No se pudo actualizar el país seleccionado.",
        });
      }
    });
  };

  const selectedSummary =
    availablePacks.find((p) => p.countryCode === selectedCode) ||
    availablePacks[0];

  return (
    <div className="space-y-8" data-testid="country-pack-selector">
      {/* Feedback Banner */}
      {statusMessage && (
        <div
          role="alert"
          className={`p-4 rounded-xl border flex items-center gap-3 text-sm font-medium transition-all ${
            statusMessage.type === "success"
              ? "bg-emerald-50 text-emerald-900 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-200 dark:border-emerald-800"
              : "bg-red-50 text-red-900 border-red-200 dark:bg-red-950/40 dark:text-red-200 dark:border-red-800"
          }`}
        >
          {statusMessage.type === "success" ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
          ) : (
            <AlertCircle className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0" />
          )}
          <span>{statusMessage.text}</span>
        </div>
      )}

      {/* Country Selection Grid */}
      <div className="grid sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
        {availablePacks.map((pack) => {
          const isCurrentActive = activePack.metadata.country_code === pack.countryCode;
          const isCardSelected = selectedCode === pack.countryCode;

          return (
            <button
              key={pack.countryCode}
              type="button"
              onClick={() => handleSelectCountry(pack.countryCode)}
              data-testid={`country-card-${pack.countryCode.toLowerCase()}`}
              className={`text-left p-4 rounded-xl border-2 transition-all flex flex-col justify-between relative overflow-hidden bg-card hover:shadow-md ${
                isCardSelected
                  ? "border-primary ring-2 ring-primary/20 shadow-sm"
                  : "border-border hover:border-primary/40"
              }`}
            >
              {isCurrentActive && (
                <div className="absolute top-2 right-2 flex items-center gap-1 bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 text-[10px] font-bold px-2 py-0.5 rounded-full">
                  <CheckCircle2 className="w-3 h-3" /> ACTIVO
                </div>
              )}

              <div>
                <div className="text-3xl mb-2">
                  {COUNTRY_FLAGS[pack.countryCode] || "🌐"}
                </div>
                <h3 className="font-bold text-foreground text-base">
                  {pack.countryName}
                </h3>
                <p className="text-xs text-muted-foreground font-mono mt-0.5">
                  {pack.countryCode} • {pack.defaultLocale}
                </p>
              </div>

              <div className="mt-4 pt-3 border-t border-border/60 text-xs text-muted-foreground space-y-1">
                <div className="flex justify-between">
                  <span>Escala:</span>
                  <span className="font-medium text-foreground">
                    {pack.minGrade} – {pack.maxGrade}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Aprobación:</span>
                  <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                    {pack.passingGrade}
                  </span>
                </div>
                <div className="flex justify-between items-center pt-1">
                  <span className="text-[10px] uppercase tracking-wider font-semibold text-muted-foreground/80">
                    Estado:
                  </span>
                  <span
                    className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                      pack.status === "GA"
                        ? "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300"
                        : "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                    }`}
                  >
                    {pack.status === "GA" ? "OFICIAL GA" : "PILOTO"}
                  </span>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Detail Card for Selected Country */}
      {selectedSummary && (
        <Card className="border-border shadow-sm">
          <CardHeader className="bg-muted/30 border-b border-border/80">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-2xl">
                    {COUNTRY_FLAGS[selectedSummary.countryCode] || "🌐"}
                  </span>
                  <CardTitle className="text-xl">
                    {selectedSummary.countryName} ({selectedSummary.countryCode})
                  </CardTitle>
                  <span
                    className={`text-xs font-semibold px-2 py-0.5 rounded-full ${
                      selectedSummary.status === "GA"
                        ? "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300"
                        : "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                    }`}
                  >
                    {selectedSummary.status === "GA"
                      ? "Disponibilidad General (GA)"
                      : "Marco Piloto Regional"}
                  </span>
                </div>
                <CardDescription className="mt-1">
                  {selectedSummary.ministryName}
                </CardDescription>
              </div>

              <Button
                onClick={handleApplyCountry}
                disabled={
                  isPending ||
                  (activePack.metadata.country_code === selectedSummary.countryCode &&
                    isConfirmed)
                }
                className="shrink-0 font-medium"
                data-testid="apply-country-pack-button"
              >
                {isPending ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" /> Guardando...
                  </>
                ) : activePack.metadata.country_code === selectedSummary.countryCode &&
                  isConfirmed ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 mr-2 text-emerald-500" /> Configuración Vigente
                  </>
                ) : (
                  <>
                    <Globe className="w-4 h-4 mr-2" /> Establecer como mi País
                  </>
                )}
              </Button>
            </div>
          </CardHeader>

          <CardContent className="pt-6 space-y-6">
            <div className="grid md:grid-cols-3 gap-6">
              {/* Grading Scale */}
              <div className="p-4 rounded-xl border border-border bg-card/60 space-y-3">
                <div className="flex items-center gap-2 text-primary font-semibold text-sm">
                  <Scale className="w-4 h-4" /> Escala de Calificación
                </div>
                <div className="space-y-1.5 text-sm">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Sistema:</span>
                    <span className="font-medium text-foreground">
                      {selectedSummary.gradingScaleName}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Rango oficial:</span>
                    <span className="font-semibold text-foreground">
                      {selectedSummary.minGrade} a {selectedSummary.maxGrade}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Nota aprobatoria mínima:</span>
                    <span className="font-bold text-emerald-600 dark:text-emerald-400">
                      {selectedSummary.passingGrade}
                    </span>
                  </div>
                </div>
              </div>

              {/* Currency & Locale */}
              <div className="p-4 rounded-xl border border-border bg-card/60 space-y-3">
                <div className="flex items-center gap-2 text-primary font-semibold text-sm">
                  <Building2 className="w-4 h-4" /> Entorno & Moneda
                </div>
                <div className="space-y-1.5 text-sm">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Moneda oficial:</span>
                    <span className="font-mono font-medium text-foreground">
                      {selectedSummary.officialCurrency}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Locale regional:</span>
                    <span className="font-mono font-medium text-foreground">
                      {selectedSummary.defaultLocale}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Jurisdicción:</span>
                    <span className="font-medium text-foreground">
                      {selectedSummary.countryName}
                    </span>
                  </div>
                </div>
              </div>

              {/* Ministry Framework */}
              <div className="p-4 rounded-xl border border-border bg-card/60 space-y-3">
                <div className="flex items-center gap-2 text-primary font-semibold text-sm">
                  <BookOpen className="w-4 h-4" /> Marco Curricular
                </div>
                <div className="space-y-1.5 text-sm">
                  <div className="text-xs text-muted-foreground">
                    Autoridad rectora:
                  </div>
                  <div className="font-medium text-foreground text-xs leading-relaxed">
                    {selectedSummary.ministryName}
                  </div>
                </div>
              </div>
            </div>

            {/* Regional Vocabulary Comparison */}
            <div className="space-y-3 pt-2">
              <div className="flex items-center gap-2 font-semibold text-sm text-foreground">
                <GraduationCap className="w-4 h-4 text-primary" /> Terminología Escolar Regional
              </div>
              <p className="text-xs text-muted-foreground">
                Profe A+ adapta las etiquetas en tus planificaciones, informes y evaluaciones para respetar las convenciones de tu país.
              </p>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-7 gap-2 pt-2">
                {Object.entries(selectedSummary.vocabularySample).map(([key, value]) => (
                  <div
                    key={key}
                    className="p-2.5 rounded-lg border border-border/80 bg-muted/20 text-center"
                  >
                    <span className="block text-[10px] uppercase font-bold text-muted-foreground mb-1 tracking-wider">
                      {VOCABULARY_LABELS[key] ?? key}
                    </span>
                    <span className="block text-xs font-semibold text-foreground truncate" title={value}>
                      {value}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Chilean Baseline Note */}
      <div className="p-4 rounded-xl bg-blue-50/60 border border-blue-200 dark:bg-blue-950/20 dark:border-blue-900 flex items-start gap-3 text-xs text-blue-900 dark:text-blue-200">
        <Sparkles className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
        <div>
          <strong>Garantía de Estabilidad Pedagógica:</strong> Chile (CL) es la base canónica GA completamente integrada con las Bases Curriculares MINEDUC, el SIMCE y el Sistema de Información General de Estudiantes (SIGE). Los marcos de México, Colombia, Perú y Argentina permiten una experiencia adaptada a sus escalas oficiales de calificación y vocabulario escolar.
        </div>
      </div>
    </div>
  );
}
