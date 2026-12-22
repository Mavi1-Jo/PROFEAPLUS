"use client";

import { useState, useMemo } from "react";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import {
  BookOpen,
  Search,
  Check,
  X,
  PenLine,
  Sparkles,
  Info,
} from "lucide-react";
import {
  searchLearningObjectives,
  normalizeSubject,
  normalizeEducationLevel,
  formatMultipleObjectives,
} from "@/lib/curriculum/curriculum-engine-service";
import type {
  LearningObjective,
  EducationLevel,
  SubjectArea,
  CurriculumCountryCode,
} from "@/lib/curriculum/curriculum-engine-types";

export interface CurriculumOaPickerProps {
  id?: string;
  subject?: string;
  level?: string;
  country?: CurriculumCountryCode;
  value: string;
  onChange: (value: string, selectedOas?: LearningObjective[]) => void;
  disabled?: boolean;
  placeholder?: string;
  maxLength?: number;
  className?: string;
  /** Texto de ayuda del ingreso libre (por defecto promete conservar el texto tal cual). */
  manualHelperText?: string;
}

const SUBJECT_OPTIONS: { value: SubjectArea; label: string }[] = [
  { value: "LENGUAJE", label: "Lenguaje y Comunicación" },
  { value: "MATEMATICAS", label: "Matemáticas" },
  { value: "CIENCIAS_NATURALES", label: "Ciencias Naturales" },
  { value: "HISTORIA_GEOGRAFIA_CS", label: "Historia, Geografía y Cs. Sociales" },
  { value: "INGLES", label: "Inglés" },
  { value: "EDUCACION_FISICA", label: "Educación Física" },
  { value: "ARTES_VISUALES", label: "Artes Visuales" },
  { value: "MUSICA", label: "Música" },
  { value: "TECNOLOGIA", label: "Tecnología" },
  { value: "ORIENTACION", label: "Orientación" },
  { value: "RELIGION", label: "Religión" },
  { value: "FILOSOFIA", label: "Filosofía" },
];

const LEVEL_OPTIONS: { value: EducationLevel; label: string }[] = [
  { value: "PREESCOLAR", label: "Educación Parvularia / Preescolar" },
  { value: "BASICA_1_4", label: "1° a 4° Básico" },
  { value: "BASICA_5_6", label: "5° y 6° Básico" },
  { value: "BASICA_7_8", label: "7° y 8° Básico" },
  { value: "MEDIA_1_2", label: "1° y 2° Medio" },
  { value: "MEDIA_3_4", label: "3° y 4° Medio" },
  { value: "TECNICO", label: "Técnico Profesional" },
  { value: "ESPECIAL", label: "Educación Especial / Diferencial" },
];

export function CurriculumOaPicker({
  id = "curriculum-oa-picker",
  subject = "",
  level = "",
  country = "CL",
  value,
  onChange,
  disabled = false,
  placeholder = "Ej: Fortalecer lectura inicial y comprensión de textos breves.",
  maxLength = 2000,
  className = "",
  manualHelperText = "Ingreso libre: escribe o pega tus propios objetivos pedagógicos. Se conservarán exactamente como los redactes.",
}: CurriculumOaPickerProps) {
  const [mode, setMode] = useState<"suggested" | "manual">("suggested");
  const [userSubject, setUserSubject] = useState<SubjectArea | "" | null>(null);
  const [userLevel, setUserLevel] = useState<EducationLevel | "" | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedOas, setSelectedOas] = useState<LearningObjective[]>([]);

  // Derive active filters: user manual override takes precedence, fallback to normalized props
  const selectedSubject = userSubject !== null ? userSubject : (normalizeSubject(subject) ?? "");
  const selectedLevel = userLevel !== null ? userLevel : (normalizeEducationLevel(level) ?? "");

  // Query catalog with current filters
  const filteredOas = useMemo(() => {
    return searchLearningObjectives(searchQuery, {
      country,
      subject: selectedSubject || undefined,
      level: selectedLevel || undefined,
      activeOnly: true,
    });
  }, [searchQuery, country, selectedSubject, selectedLevel]);

  function handleToggleOa(oa: LearningObjective) {
    if (disabled) return;
    const exists = selectedOas.some((o) => o.oa_id === oa.oa_id);
    let updated: LearningObjective[];
    if (exists) {
      updated = selectedOas.filter((o) => o.oa_id !== oa.oa_id);
    } else {
      updated = [...selectedOas, oa];
    }
    setSelectedOas(updated);

    const formatted = formatMultipleObjectives(updated);
    onChange(formatted, updated);
  }

  function handleRemoveOa(oaId: string) {
    if (disabled) return;
    const updated = selectedOas.filter((o) => o.oa_id !== oaId);
    setSelectedOas(updated);
    const formatted = formatMultipleObjectives(updated);
    onChange(formatted, updated);
  }

  function handleTextChange(newText: string) {
    onChange(newText, selectedOas);
  }

  return (
    <div
      id="curriculum-oa-picker"
      data-testid="curriculum-oa-picker"
      className={`space-y-3 rounded-lg border border-border p-3.5 bg-card text-card-foreground shadow-xs ${className}`}
    >
      {/* Header & Mode Switcher */}
      <div className="flex items-center justify-between gap-2 flex-wrap pb-1 border-b border-border/60">
        <div className="flex items-center gap-1.5">
          <BookOpen className="w-4 h-4 text-primary" />
          <Label htmlFor={id} className="text-xs font-semibold text-foreground">
            Objetivos de Aprendizaje (OA)
          </Label>
          <span className="sr-only">Curriculum Engine</span>
        </div>

        <div className="flex items-center gap-1 bg-muted p-0.5 rounded-md text-xs">
          <button
            type="button"
            data-testid="oa-mode-suggested"
            onClick={() => setMode("suggested")}
            disabled={disabled}
            className={`flex items-center gap-1 px-2.5 py-1 rounded-sm font-medium transition-colors ${
              mode === "suggested"
                ? "bg-background text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Sparkles className="w-3 h-3 text-amber-500" />
            OA Sugeridos PROFE A+
          </button>
          <button
            type="button"
            data-testid="oa-mode-manual"
            onClick={() => setMode("manual")}
            disabled={disabled}
            className={`flex items-center gap-1 px-2.5 py-1 rounded-sm font-medium transition-colors ${
              mode === "manual"
                ? "bg-background text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <PenLine className="w-3 h-3" />
            Ingreso Manual
          </button>
        </div>
      </div>

      {/* Suggested Mode Controls */}
      {mode === "suggested" && (
        <div className="space-y-2.5">
          {/* Filters Bar */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div>
              <label htmlFor={`${id}-subject-select`} className="text-[11px] font-medium text-muted-foreground mb-1 block">
                Asignatura
              </label>
              <select
                id={`${id}-subject-select`}
                data-testid="oa-filter-subject"
                value={selectedSubject}
                onChange={(e) => setUserSubject(e.target.value as SubjectArea | "")}
                disabled={disabled}
                className="w-full h-8 rounded-md border border-input bg-background px-2 text-xs focus:outline-none focus:ring-1 focus:ring-ring"
              >
                <option value="">Todas las asignaturas</option>
                {SUBJECT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor={`${id}-level-select`} className="text-[11px] font-medium text-muted-foreground mb-1 block">
                Nivel / Ciclo
              </label>
              <select
                id={`${id}-level-select`}
                data-testid="oa-filter-level"
                value={selectedLevel}
                onChange={(e) => setUserLevel(e.target.value as EducationLevel | "")}
                disabled={disabled}
                className="w-full h-8 rounded-md border border-input bg-background px-2 text-xs focus:outline-none focus:ring-1 focus:ring-ring"
              >
                <option value="">Todos los niveles</option>
                {LEVEL_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor={`${id}-search-input`} className="text-[11px] font-medium text-muted-foreground mb-1 block">
                Buscar por texto o código
              </label>
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-muted-foreground" />
                <Input
                  id={`${id}-search-input`}
                  data-testid="oa-filter-search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Ej: OA 01, lectura, células…"
                  className="h-8 pl-8 text-xs"
                  disabled={disabled}
                />
              </div>
            </div>
          </div>

          {/* Results List */}
          {filteredOas.length > 0 ? (
            <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
              <p className="text-[11px] text-muted-foreground font-medium">
                Objetivos encontrados ({filteredOas.length}):
              </p>
              <div className="grid grid-cols-1 gap-1.5">
                {filteredOas.map((oa) => {
                  const isSelected = selectedOas.some((o) => o.oa_id === oa.oa_id);
                  return (
                    <button
                      key={oa.oa_id}
                      type="button"
                      data-testid={`oa-item-${oa.oa_id}`}
                      onClick={() => handleToggleOa(oa)}
                      disabled={disabled}
                      className={`text-left p-2 rounded-md border text-xs transition-colors flex items-start gap-2.5 ${
                        isSelected
                          ? "border-primary bg-primary/5 text-foreground ring-1 ring-primary/40"
                          : "border-border hover:bg-accent/40 text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      <div
                        className={`w-4 h-4 rounded-sm border shrink-0 mt-0.5 flex items-center justify-center transition-colors ${
                          isSelected
                            ? "bg-primary border-primary text-primary-foreground"
                            : "border-muted-foreground/40 bg-background"
                        }`}
                      >
                        {isSelected && <Check className="w-3 h-3" />}
                      </div>

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-bold text-foreground">{oa.code}</span>
                          <span className="text-[10px] bg-muted px-1.5 py-0.2 rounded text-muted-foreground">
                            {oa.axis}
                          </span>
                          <span className="text-[10px] bg-muted px-1.5 py-0.2 rounded text-muted-foreground">
                            MINEDUC {oa.country} {oa.curriculum_version}
                          </span>
                        </div>
                        <p className="line-clamp-2 text-foreground/90">{oa.description}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            /* Honest, respectful empty state */
            <div
              data-testid="oa-empty-state"
              className="rounded-md border border-dashed border-border/80 bg-muted/30 p-3 text-center space-y-2"
            >
              <p className="text-xs text-muted-foreground">
                Todavía no tenemos objetivos sugeridos para esta combinación. Puedes escribirlos manualmente usando la pestaña{" "}
                <span className="font-semibold text-foreground">Ingreso Manual</span>.
              </p>
              <Button
                type="button"
                size="sm"
                variant="outline"
                data-testid="oa-switch-to-manual"
                onClick={() => setMode("manual")}
                disabled={disabled}
                className="h-7 text-xs gap-1.5"
              >
                <PenLine className="w-3 h-3" />
                Escribir manualmente
              </Button>
            </div>
          )}

          {/* Selected chips if any */}
          {selectedOas.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              <span className="text-[11px] font-medium text-muted-foreground self-center mr-1">
                Seleccionados:
              </span>
              {selectedOas.map((oa) => (
                <span
                  key={oa.oa_id}
                  className="inline-flex items-center gap-1 text-[11px] bg-primary/10 text-primary px-2 py-0.5 rounded-full font-medium"
                >
                  {oa.code}
                  <button
                    type="button"
                    onClick={() => handleRemoveOa(oa.oa_id)}
                    disabled={disabled}
                    className="hover:text-destructive transition-colors ml-0.5"
                    aria-label={`Eliminar ${oa.code}`}
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Manual Mode Explanation */}
      {mode === "manual" && (
        <div className="flex items-center gap-2 p-2 rounded-md bg-muted/40 text-xs text-muted-foreground">
          <Info className="w-3.5 h-3.5 shrink-0 text-primary" />
          <span>
            {manualHelperText}
          </span>
        </div>
      )}

      {/* Primary Editable Textarea */}
      <div className="space-y-1">
        <div className="flex items-center justify-between text-[11px] text-muted-foreground">
          <span>Texto del objetivo pedagógico final (editable por el docente):</span>
          <span>{value?.length || 0}/{maxLength}</span>
        </div>
        <Textarea
          id={id}
          data-testid="oa-final-textarea"
          value={value}
          onChange={(e) => handleTextChange(e.target.value)}
          placeholder={placeholder}
          rows={3}
          maxLength={maxLength}
          className="text-xs resize-y min-h-[70px]"
          disabled={disabled}
        />
      </div>
    </div>
  );
}
