"use client";

import { useState, useEffect } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Compass,
  CheckCircle2,
  Clock,
  Plus,
  BookOpen,
  Info,
  Layers,
  Sparkles,
  Check,
} from "lucide-react";
import {
  CourseCurriculumCoverageData,
  CourseObjectiveView,
  addManualCourseObjective,
  toggleCourseObjectiveCovered,
} from "@/app/actions/curriculum";
import { toast } from "sonner";
import { useRouter } from "next/navigation";

interface Props {
  initialData: CourseCurriculumCoverageData;
}

export function CourseCurriculumCoverageCard({ initialData }: Props) {
  const router = useRouter();
  const [data, setData] = useState<CourseCurriculumCoverageData>(initialData);
  const [filter, setFilter] = useState<"all" | "covered" | "pending" | "manual">("all");
  const [modalOpen, setModalOpen] = useState(false);
  const [oaCode, setOaCode] = useState("");
  const [oaDesc, setOaDesc] = useState("");
  const [savingManual, setSavingManual] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  useEffect(() => {
    setData(initialData);
  }, [initialData]);

  const percent = data.totalConfiguredOas > 0
    ? Math.round((data.coveredOasCount / data.totalConfiguredOas) * 100)
    : 0;

  const filteredObjectives = data.objectives.filter((obj) => {
    if (filter === "covered") return obj.isCovered;
    if (filter === "pending") return !obj.isCovered;
    if (filter === "manual") return obj.isManual;
    return true;
  });

  async function handleAddManual(e: React.FormEvent) {
    e.preventDefault();
    if (!oaCode.trim() || !oaDesc.trim()) {
      toast.error("Complete el código y la descripción del objetivo.");
      return;
    }

    setSavingManual(true);
    try {
      const res = await addManualCourseObjective(data.courseId, oaCode, oaDesc);
      if (res.success) {
        toast.success("Objetivo de Aprendizaje manual añadido.");
        const cleanCode = oaCode.trim().toUpperCase();
        const cleanDesc = oaDesc.trim();
        const newManualObj: CourseObjectiveView = {
          id: `manual-${Date.now()}`,
          code: cleanCode,
          description: cleanDesc,
          isManual: true,
          isCovered: false,
          coveredSources: [],
        };
        const updatedObjectives = [...data.objectives, newManualObj];
        setData({
          ...data,
          objectives: updatedObjectives,
          totalConfiguredOas: updatedObjectives.length,
        });
        setModalOpen(false);
        setOaCode("");
        setOaDesc("");
        router.refresh();
      } else {
        toast.error(res.error || "No se pudo añadir el objetivo manual.");
      }
    } catch {
      toast.error("Error al guardar objetivo manual.");
    } finally {
      setSavingManual(false);
    }
  }

  async function handleToggle(obj: CourseObjectiveView) {
    setTogglingId(obj.id);
    const targetState = !obj.isCovered;
    try {
      const res = await toggleCourseObjectiveCovered(data.courseId, obj.code, targetState);
      if (res.success) {
        // Optimistic update
        const updatedList = data.objectives.map((o) =>
          o.id === obj.id
            ? {
                ...o,
                isCovered: targetState,
                coveredSources: targetState
                  ? [...o.coveredSources, "Marcado por docente"]
                  : o.coveredSources.filter((s) => s !== "Marcado por docente"),
              }
            : o
        );
        const newCovered = updatedList.filter((o) => o.isCovered).length;
        setData({
          ...data,
          objectives: updatedList,
          coveredOasCount: newCovered,
          coveragePercent: Math.round((newCovered / data.totalConfiguredOas) * 100),
        });
        toast.success(targetState ? `Objetivo ${obj.code} marcado como trabajado.` : `Objetivo ${obj.code} marcado como pendiente.`);
        router.refresh();
      } else {
        toast.error(res.error || "Error al actualizar estado del objetivo.");
      }
    } catch {
      toast.error("Error de comunicación.");
    } finally {
      setTogglingId(null);
    }
  }

  return (
    <Card className="border border-border/80 shadow-sm overflow-hidden" id="curriculum-coverage-section">
      <CardHeader className="pb-3 bg-muted/20 border-b">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Compass className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
              <CardTitle className="text-lg font-bold tracking-tight">
                Progreso de Objetivos de Aprendizaje configurados
              </CardTitle>
            </div>
            <CardDescription className="text-xs mt-1">
              Cobertura referencial de OAs base • Seguimiento del plan formativo
            </CardDescription>
          </div>

          <div className="flex items-center gap-2">
            <Dialog open={modalOpen} onOpenChange={setModalOpen}>
              <DialogTrigger render={
                <Button variant="outline" size="sm" className="h-8 gap-1 text-xs">
                  <Plus className="w-3.5 h-3.5" />
                  <span>Añadir OA Manual</span>
                </Button>
              } />
              <DialogContent>
                <form onSubmit={handleAddManual}>
                  <DialogHeader>
                    <DialogTitle>Añadir Objetivo de Aprendizaje Manual</DialogTitle>
                    <DialogDescription className="text-xs">
                      Incorpora un objetivo personalizado o institucional para este curso.
                    </DialogDescription>
                  </DialogHeader>

                  <div className="space-y-4 py-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="oa-code" className="text-xs">Código del Objetivo</Label>
                      <Input
                        id="oa-code"
                        placeholder="Ej: OA 03 o OA-MANUAL-1"
                        value={oaCode}
                        onChange={(e) => setOaCode(e.target.value)}
                        required
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="oa-desc" className="text-xs">Descripción Pedagógica</Label>
                      <Textarea
                        id="oa-desc"
                        placeholder="Ej: Desarrollar habilidades de pensamiento crítico y análisis..."
                        value={oaDesc}
                        onChange={(e) => setOaDesc(e.target.value)}
                        rows={3}
                        required
                      />
                    </div>
                  </div>

                  <DialogFooter>
                    <Button type="button" variant="outline" size="sm" onClick={() => setModalOpen(false)}>
                      Cancelar
                    </Button>
                    <Button type="submit" size="sm" disabled={savingManual}>
                      {savingManual ? "Guardando..." : "Guardar Objetivo"}
                    </Button>
                  </DialogFooter>
                </form>
              </DialogContent>
            </Dialog>
          </div>
        </div>
      </CardHeader>

      <CardContent className="pt-4 space-y-5">
        {/* KPI & Progress Section */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 rounded-xl bg-slate-50 dark:bg-slate-900/50 border border-slate-100 dark:border-slate-800">
          <div className="sm:col-span-2 space-y-2">
            <div className="flex items-center justify-between text-xs font-medium">
              <span className="text-muted-foreground">Avance sobre OAs configurados</span>
              <span className="font-bold text-foreground text-sm">{percent}%</span>
            </div>
            
            {/* Dynamic Progress Bar */}
            <div className="w-full bg-slate-200 dark:bg-slate-800 rounded-full h-3 overflow-hidden">
              <div
                className={`h-full transition-all duration-500 rounded-full ${
                  percent === 100
                    ? "bg-emerald-500"
                    : percent > 0
                    ? "bg-indigo-600"
                    : "bg-slate-300 dark:bg-slate-700"
                }`}
                style={{ width: `${Math.min(100, Math.max(0, percent))}%` }}
              />
            </div>

            <div className="flex items-center justify-between text-xs text-muted-foreground pt-1">
              <span>{data.coveredOasCount} de {data.totalConfiguredOas} OAs trabajados</span>
              <Badge
                variant="outline"
                className={`text-[10px] font-medium ${
                  percent === 100
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                    : percent > 0
                    ? "bg-indigo-50 text-indigo-700 border-indigo-200"
                    : "bg-slate-100 text-slate-700 border-slate-200"
                }`}
              >
                {data.statusLabel}
              </Badge>
            </div>
          </div>

          <div className="flex flex-col justify-center border-t sm:border-t-0 sm:border-l sm:pl-4 pt-3 sm:pt-0 border-border text-xs space-y-1">
            <div className="text-muted-foreground flex justify-between">
              <span>Catálogo base:</span>
              <strong className="text-foreground">{data.canonicalBaselineTotal} OAs (Ref. MINEDUC)</strong>
            </div>
            <div className="text-muted-foreground flex justify-between">
              <span>OAs Manuales:</span>
              <strong className="text-foreground">{data.objectives.filter((o) => o.isManual).length}</strong>
            </div>
            <div className="text-muted-foreground flex justify-between">
              <span>Nivel / Área:</span>
              <strong className="text-foreground truncate max-w-[120px]">{data.detectedSubject || "General"}</strong>
            </div>
          </div>
        </div>

        {/* Canonical Disclaimer notice */}
        <div className="flex items-start gap-2 p-2.5 rounded-lg bg-blue-50/60 dark:bg-blue-950/20 text-blue-900 dark:text-blue-300 text-xs border border-blue-100 dark:border-blue-900/40">
          <Info className="w-4 h-4 shrink-0 text-blue-600 dark:text-blue-400 mt-0.5" />
          <p className="leading-relaxed">
            {data.disclaimer}
          </p>
        </div>

        {/* Filter Tabs */}
        {data.totalConfiguredOas > 0 && (
          <div className="flex flex-wrap gap-1.5 text-xs border-b pb-2">
            <Button
              variant={filter === "all" ? "secondary" : "ghost"}
              size="sm"
              className="h-7 text-xs"
              onClick={() => setFilter("all")}
            >
              Todos ({data.objectives.length})
            </Button>
            <Button
              variant={filter === "covered" ? "secondary" : "ghost"}
              size="sm"
              className="h-7 text-xs text-emerald-700 dark:text-emerald-300"
              onClick={() => setFilter("covered")}
            >
              Cubiertos ({data.objectives.filter((o) => o.isCovered).length})
            </Button>
            <Button
              variant={filter === "pending" ? "secondary" : "ghost"}
              size="sm"
              className="h-7 text-xs text-muted-foreground"
              onClick={() => setFilter("pending")}
            >
              Pendientes ({data.objectives.filter((o) => !o.isCovered).length})
            </Button>
            <Button
              variant={filter === "manual" ? "secondary" : "ghost"}
              size="sm"
              className="h-7 text-xs text-indigo-700 dark:text-indigo-300"
              onClick={() => setFilter("manual")}
            >
              Manuales ({data.objectives.filter((o) => o.isManual).length})
            </Button>
          </div>
        )}

        {/* Objectives List */}
        {data.totalConfiguredOas === 0 ? (
          <div className="text-center py-8 text-muted-foreground text-xs space-y-2 border border-dashed rounded-lg">
            <BookOpen className="w-8 h-8 text-muted-foreground/30 mx-auto" />
            <p className="font-medium text-foreground text-sm">Este curso no tiene un catálogo referencial automático asignado.</p>
            <p className="max-w-md mx-auto">
              Puede incorporar Objetivos de Aprendizaje manuales para realizar el seguimiento curricular específico del curso.
            </p>
            <Button
              variant="outline"
              size="sm"
              className="mt-2 text-xs"
              onClick={() => setModalOpen(true)}
            >
              <Plus className="w-3.5 h-3.5 mr-1" /> Añadir OA Manual
            </Button>
          </div>
        ) : filteredObjectives.length === 0 ? (
          <div className="text-center py-6 text-xs text-muted-foreground">
            No hay objetivos en esta categoría.
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredObjectives.map((obj) => (
              <div
                key={obj.id}
                className={`p-3 rounded-lg border text-xs flex flex-col sm:flex-row sm:items-start justify-between gap-3 transition-colors ${
                  obj.isCovered
                    ? "bg-emerald-50/30 dark:bg-emerald-950/10 border-emerald-100 dark:border-emerald-900/40"
                    : "bg-background border-border"
                }`}
              >
                <div className="space-y-1 flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Badge variant={obj.isCovered ? "default" : "outline"} className="text-[11px] font-mono">
                      {obj.code}
                    </Badge>
                    {obj.isManual && (
                      <Badge variant="secondary" className="text-[10px] bg-purple-100 text-purple-800 border-purple-200">
                        Manual
                      </Badge>
                    )}
                    {obj.axis && (
                      <span className="text-muted-foreground text-[11px]">
                        Eje: {obj.axis}
                      </span>
                    )}
                    {obj.isCovered ? (
                      <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-semibold text-[11px]">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Cubierto
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-muted-foreground text-[11px]">
                        <Clock className="w-3.5 h-3.5" /> Pendiente
                      </span>
                    )}
                  </div>

                  <p className="text-foreground leading-relaxed pt-0.5">
                    {obj.description}
                  </p>

                  {obj.coveredSources.length > 0 && (
                    <div className="text-[10px] text-muted-foreground pt-1 flex items-center gap-1 flex-wrap">
                      <span>Fuentes:</span>
                      {obj.coveredSources.map((s, idx) => (
                        <span key={idx} className="bg-muted px-1.5 py-0.5 rounded text-foreground">
                          {s}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="shrink-0 self-end sm:self-center">
                  <Button
                    type="button"
                    variant={obj.isCovered ? "outline" : "default"}
                    size="sm"
                    className="h-7 text-xs gap-1"
                    disabled={togglingId === obj.id}
                    onClick={() => handleToggle(obj)}
                  >
                    {obj.isCovered ? "Marcar pendiente" : "Marcar cubierto"}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
