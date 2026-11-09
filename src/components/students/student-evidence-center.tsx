"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  FolderArchive,
  TrendingUp,
  TrendingDown,
  Minus,
  AlertCircle,
  Plus,
  Trash2,
  Award,
  BookOpen,
  FileText,
  MessageSquare,
  Shield,
  Filter,
  CheckCircle2,
  Calendar,
  Sparkles,
} from "lucide-react";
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
  createPedagogicalEvidenceItem,
  deletePedagogicalEvidenceItem,
} from "@/app/actions/evidence-center";
import type {
  EvidenceItem,
  EvidenceType,
  EvidencePrivacyLevel,
  StudentPortfolio,
  ProgressAlert,
} from "@/lib/evidence/evidence-center-types";

interface StudentEvidenceCenterProps {
  studentId: string;
  courseId: string;
  studentName: string;
  courseName: string;
  initialPortfolio: StudentPortfolio;
  initialAlerts: ProgressAlert[];
  initialItems: EvidenceItem[];
}

export function StudentEvidenceCenter({
  studentId,
  courseId,
  studentName,
  courseName,
  initialPortfolio,
  initialAlerts,
  initialItems,
}: StudentEvidenceCenterProps) {
  const router = useRouter();
  const [items, setItems] = useState<EvidenceItem[]>(initialItems);
  const [portfolio, setPortfolio] = useState<StudentPortfolio>(initialPortfolio);
  const [alerts, setAlerts] = useState<ProgressAlert[]>(initialAlerts);
  const [filter, setFilter] = useState<string>("ALL");
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Form state
  const [title, setTitle] = useState("");
  const [evidenceType, setEvidenceType] = useState<EvidenceType>("FORMATIVE_OBSERVATION");
  const [narrative, setNarrative] = useState("");
  const [score, setScore] = useState<string>("");
  const [maxScore, setMaxScore] = useState<string>("");
  const [achievementLevel, setAchievementLevel] = useState<"INITIAL" | "DEVELOPING" | "ACHIEVED" | "EXCEEDED" | "">("");
  const [oaCodesText, setOaCodesText] = useState("");
  const [privacyLevel, setPrivacyLevel] = useState<EvidencePrivacyLevel>("STANDARD");

  const summary = portfolio.summary;

  // Filter items
  const filteredItems = items.filter((item) => {
    if (filter === "ALL") return true;
    if (filter === "ASSESSMENT") return item.evidence_type === "ASSESSMENT_RESULT";
    if (filter === "OBSERVATION") return item.evidence_type === "FORMATIVE_OBSERVATION";
    if (filter === "WORK") return item.evidence_type === "STUDENT_WORK";
    if (filter === "WITH_OA") return (item.curriculum_alignment?.oa_ids?.length || 0) > 0;
    return true;
  });

  async function handleCreateEvidence(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) {
      toast.error("El título es obligatorio.");
      return;
    }

    setSaving(true);
    try {
      const parsedScore = score ? parseFloat(score) : undefined;
      const parsedMax = maxScore ? parseFloat(maxScore) : undefined;
      const parsedOas = oaCodesText
        ? oaCodesText.split(",").map((s) => s.trim().toUpperCase()).filter(Boolean)
        : [];

      const res = await createPedagogicalEvidenceItem({
        studentId,
        courseId,
        title: title.trim(),
        evidenceType,
        narrative: narrative.trim() || undefined,
        score: parsedScore,
        maxScore: parsedMax,
        achievementLevel: achievementLevel || undefined,
        oaCodes: parsedOas,
        privacyLevel,
      });

      if (res.success && res.evidenceId) {
        toast.success("Evidencia pedagógica registrada con éxito.");

        // Optimistic update
        const newItem: EvidenceItem = {
          evidence_id: res.evidenceId,
          tenant_id: "local",
          student_id: studentId,
          course_id: courseId,
          teacher_id: "teacher",
          evidence_type: evidenceType,
          title: title.trim(),
          content: {
            score: parsedScore,
            max_score: parsedMax,
            achievement_level: achievementLevel || undefined,
            narrative: narrative.trim() || undefined,
            percentage: parsedScore && parsedMax && parsedMax > 0 ? Math.round((parsedScore / parsedMax) * 100) : undefined,
          },
          curriculum_alignment: {
            oa_ids: parsedOas,
            skill_ids: [],
            indicator_ids: [],
          },
          privacy_level: privacyLevel,
          visibility: { teacher: true, utp: true, family: false, student: false, leadership: false },
          attachments: [],
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        };

        const updated = [newItem, ...items];
        setItems(updated);
        setModalOpen(false);
        // Reset form
        setTitle("");
        setNarrative("");
        setScore("");
        setMaxScore("");
        setAchievementLevel("");
        setOaCodesText("");
        setPrivacyLevel("STANDARD");
        router.refresh();
      } else {
        toast.error(res.error || "No se pudo registrar la evidencia.");
      }
    } catch {
      toast.error("Error al registrar evidencia pedagógica.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteEvidence(evidenceId: string) {
    if (!evidenceId.startsWith("rec_") && !evidenceId.startsWith("sub_") && !evidenceId.startsWith("rep_")) {
      setDeletingId(evidenceId);
      try {
        const res = await deletePedagogicalEvidenceItem(evidenceId, courseId, studentId);
        if (res.success) {
          toast.success("Evidencia eliminada.");
          setItems(items.filter((i) => i.evidence_id !== evidenceId));
          router.refresh();
        } else {
          toast.error(res.error || "Error al eliminar evidencia.");
        }
      } catch {
        toast.error("Error de comunicación.");
      } finally {
        setDeletingId(null);
      }
    }
  }

  function getTrendBadge(trend: string) {
    switch (trend) {
      case "IMPROVING":
        return (
          <Badge className="bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800 gap-1 text-xs">
            <TrendingUp className="w-3.5 h-3.5" /> En Progreso / Favorable
          </Badge>
        );
      case "DECLINING":
        return (
          <Badge className="bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border-amber-200 dark:border-amber-800 gap-1 text-xs">
            <TrendingDown className="w-3.5 h-3.5" /> Requiere Apoyo
          </Badge>
        );
      case "STABLE":
        return (
          <Badge className="bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300 border-blue-200 dark:border-blue-800 gap-1 text-xs">
            <Minus className="w-3.5 h-3.5" /> Estable
          </Badge>
        );
      default:
        return (
          <Badge variant="outline" className="text-muted-foreground gap-1 text-xs">
            Datos insuficientes
          </Badge>
        );
    }
  }

  function getEvidenceTypeBadge(type: EvidenceType) {
    switch (type) {
      case "ASSESSMENT_RESULT":
        return <Badge variant="secondary" className="bg-emerald-50 text-emerald-700 border-emerald-200 text-[10px]">Evaluación</Badge>;
      case "FORMATIVE_OBSERVATION":
        return <Badge variant="secondary" className="bg-indigo-50 text-indigo-700 border-indigo-200 text-[10px]">Observación</Badge>;
      case "STUDENT_WORK":
        return <Badge variant="secondary" className="bg-blue-50 text-blue-700 border-blue-200 text-[10px]">Trabajo</Badge>;
      case "FEEDBACK_RECORD":
        return <Badge variant="secondary" className="bg-purple-50 text-purple-700 border-purple-200 text-[10px]">Retroalimentación</Badge>;
      case "BEHAVIORAL_NOTE":
        return <Badge variant="secondary" className="bg-amber-50 text-amber-700 border-amber-200 text-[10px]">Conductual</Badge>;
      case "ACHIEVEMENT":
        return <Badge variant="secondary" className="bg-yellow-50 text-yellow-700 border-yellow-200 text-[10px]">Logro</Badge>;
      default:
        return <Badge variant="outline" className="text-[10px]">{type}</Badge>;
    }
  }

  return (
    <Card className="border shadow-sm overflow-hidden" id="evidence-center-section">
      <CardHeader className="bg-muted/15 border-b pb-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <FolderArchive className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
              <CardTitle className="text-lg font-bold">
                Portafolio Longitudinal & Centro de Evidencias
              </CardTitle>
            </div>
            <CardDescription className="text-xs mt-1">
              Registro formativo integral de {studentName} en {courseName} • Evidencias pedagógicas
            </CardDescription>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              Uso pedagógico docente exclusivo. No expone portal ni vista de apoderado ni estudiante.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Dialog open={modalOpen} onOpenChange={setModalOpen}>
              <DialogTrigger render={
                <Button size="sm" className="h-8 gap-1.5 text-xs bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm">
                  <Plus className="w-3.5 h-3.5" />
                  <span>Registrar Evidencia</span>
                </Button>
              } />
              <DialogContent className="sm:max-w-lg">
                <form onSubmit={handleCreateEvidence}>
                  <DialogHeader>
                    <DialogTitle>Registrar Evidencia Pedagógica</DialogTitle>
                    <DialogDescription className="text-xs">
                      Añade una observación, trabajo o evidencia formativa vinculada a este estudiante.
                    </DialogDescription>
                  </DialogHeader>

                  <div className="space-y-3.5 py-4 text-xs">
                    <div className="space-y-1.5">
                      <Label htmlFor="evi-title" className="text-xs font-medium">Título de la Evidencia</Label>
                      <Input
                        id="evi-title"
                        placeholder="Ej: Observación de lectura guiada o Tarea de geometría"
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        required
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label htmlFor="evi-type" className="text-xs font-medium">Tipo de Evidencia</Label>
                        <select
                          id="evi-type"
                          className="w-full h-8 rounded-md border border-input bg-background px-2.5 text-xs"
                          value={evidenceType}
                          onChange={(e) => setEvidenceType(e.target.value as EvidenceType)}
                        >
                          <option value="FORMATIVE_OBSERVATION">Observación Formativa</option>
                          <option value="STUDENT_WORK">Trabajo / Entrega</option>
                          <option value="FEEDBACK_RECORD">Retroalimentación</option>
                          <option value="ACHIEVEMENT">Hito / Logro</option>
                          <option value="BEHAVIORAL_NOTE">Nota Conductual / Convivencia</option>
                        </select>
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="evi-privacy" className="text-xs font-medium">Nivel de Privacidad</Label>
                        <select
                          id="evi-privacy"
                          className="w-full h-8 rounded-md border border-input bg-background px-2.5 text-xs"
                          value={privacyLevel}
                          onChange={(e) => setPrivacyLevel(e.target.value as EvidencePrivacyLevel)}
                        >
                          <option value="STANDARD">Estándar (Pedagógico)</option>
                          <option value="SENSITIVE">Sensible (Docente/UTP)</option>
                          <option value="CONFIDENTIAL">Confidencial (Solo Docente)</option>
                        </select>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="evi-desc" className="text-xs font-medium">Observación / Descripción Detallada</Label>
                      <Textarea
                        id="evi-desc"
                        placeholder="Escribe la observación formativa, fortalezas observadas o aspectos por reforzar..."
                        value={narrative}
                        onChange={(e) => setNarrative(e.target.value)}
                        rows={3}
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label htmlFor="evi-score" className="text-xs font-medium">Puntaje / Nota (opcional)</Label>
                        <div className="flex items-center gap-1.5">
                          <Input
                            id="evi-score"
                            type="number"
                            step="0.1"
                            placeholder="Puntaje"
                            value={score}
                            onChange={(e) => setScore(e.target.value)}
                          />
                          <span className="text-muted-foreground">/</span>
                          <Input
                            id="evi-max"
                            type="number"
                            step="0.1"
                            placeholder="Máx"
                            value={maxScore}
                            onChange={(e) => setMaxScore(e.target.value)}
                          />
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="evi-achievement" className="text-xs font-medium">Nivel de Logro</Label>
                        <select
                          id="evi-achievement"
                          className="w-full h-8 rounded-md border border-input bg-background px-2.5 text-xs"
                          value={achievementLevel}
                          onChange={(e) => setAchievementLevel(e.target.value as typeof achievementLevel)}
                        >
                          <option value="">No aplica / Sin asignar</option>
                          <option value="INITIAL">Inicial</option>
                          <option value="DEVELOPING">En Desarrollo</option>
                          <option value="ACHIEVED">Logrado</option>
                          <option value="EXCEEDED">Destacado</option>
                        </select>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="evi-oas" className="text-xs font-medium">Objetivos de Aprendizaje (OAs vinculados)</Label>
                      <Input
                        id="evi-oas"
                        placeholder="Ej: OA 01, OA 05"
                        value={oaCodesText}
                        onChange={(e) => setOaCodesText(e.target.value)}
                      />
                    </div>
                  </div>

                  <DialogFooter>
                    <Button type="button" variant="outline" size="sm" onClick={() => setModalOpen(false)}>
                      Cancelar
                    </Button>
                    <Button type="submit" size="sm" disabled={saving}>
                      {saving ? "Guardando..." : "Guardar Evidencia"}
                    </Button>
                  </DialogFooter>
                </form>
              </DialogContent>
            </Dialog>
          </div>
        </div>
      </CardHeader>

      <CardContent className="pt-4 space-y-5">
        {/* KPI Longitudinal Summary Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/40 border border-slate-100 dark:border-slate-800">
          <div className="space-y-1">
            <span className="text-[11px] font-medium text-muted-foreground">Total Evidencias</span>
            <p className="text-xl font-bold text-foreground">{items.length}</p>
            <span className="text-[10px] text-muted-foreground">Registros recopilados</span>
          </div>

          <div className="space-y-1">
            <span className="text-[11px] font-medium text-muted-foreground">Rendimiento Promedio</span>
            <p className="text-xl font-bold text-foreground">
              {summary.average_score !== undefined ? `${summary.average_score}%` : "—"}
            </p>
            <span className="text-[10px] text-muted-foreground">Evaluaciones con puntaje</span>
          </div>

          <div className="space-y-1">
            <span className="text-[11px] font-medium text-muted-foreground">Trayectoria / Tendencia</span>
            <div className="pt-0.5">{getTrendBadge(summary.trend)}</div>
            <span className="text-[10px] text-muted-foreground">Evolución formativa</span>
          </div>

          <div className="space-y-1">
            <span className="text-[11px] font-medium text-muted-foreground">OAs con Evidencia</span>
            <p className="text-xl font-bold text-foreground">
              {summary.oa_coverage_count} <span className="text-xs font-normal text-muted-foreground">/ 6 base</span>
            </p>
            <span className="text-[10px] text-muted-foreground">
              {summary.oa_gap_count > 0 ? `${summary.oa_gap_count} OAs pendientes` : "Cobertura base lograda"}
            </span>
          </div>
        </div>

        {/* Formative Alerts Banner if any */}
        {alerts.length > 0 && (
          <div className="space-y-2 p-3 rounded-lg bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200/80 dark:border-amber-900/40">
            <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900 dark:text-amber-300">
              <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <span>Alertas Pedagógicas de Trayectoria</span>
            </div>
            <ul className="space-y-1 pl-5 list-disc text-xs text-amber-800 dark:text-amber-200">
              {alerts.map((a) => (
                <li key={a.alert_id}>
                  <strong>{a.title}</strong>: {a.description}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Filter Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b text-xs">
          <Button
            variant={filter === "ALL" ? "secondary" : "ghost"}
            size="sm"
            className="h-7 text-xs"
            onClick={() => setFilter("ALL")}
          >
            Todas ({items.length})
          </Button>
          <Button
            variant={filter === "ASSESSMENT" ? "secondary" : "ghost"}
            size="sm"
            className="h-7 text-xs text-emerald-700 dark:text-emerald-300"
            onClick={() => setFilter("ASSESSMENT")}
          >
            Evaluaciones ({items.filter((i) => i.evidence_type === "ASSESSMENT_RESULT").length})
          </Button>
          <Button
            variant={filter === "OBSERVATION" ? "secondary" : "ghost"}
            size="sm"
            className="h-7 text-xs text-indigo-700 dark:text-indigo-300"
            onClick={() => setFilter("OBSERVATION")}
          >
            Observaciones ({items.filter((i) => i.evidence_type === "FORMATIVE_OBSERVATION").length})
          </Button>
          <Button
            variant={filter === "WORK" ? "secondary" : "ghost"}
            size="sm"
            className="h-7 text-xs text-blue-700 dark:text-blue-300"
            onClick={() => setFilter("WORK")}
          >
            Trabajos ({items.filter((i) => i.evidence_type === "STUDENT_WORK").length})
          </Button>
          <Button
            variant={filter === "WITH_OA" ? "secondary" : "ghost"}
            size="sm"
            className="h-7 text-xs text-purple-700 dark:text-purple-300"
            onClick={() => setFilter("WITH_OA")}
          >
            Con OAs ({items.filter((i) => (i.curriculum_alignment?.oa_ids?.length || 0) > 0).length})
          </Button>
        </div>

        {/* Timeline of Evidence Items */}
        {filteredItems.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground text-xs space-y-2 border border-dashed rounded-lg">
            <BookOpen className="w-8 h-8 text-muted-foreground/30 mx-auto" />
            <p className="font-medium text-foreground text-sm">Sin evidencias registradas en esta categoría</p>
            <p className="max-w-md mx-auto">
              Utilice el botón superior para registrar observaciones formativas o incorpore evaluaciones al curso.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredItems.map((item) => {
              const isManualDeletable =
                !item.evidence_id.startsWith("rec_") &&
                !item.evidence_id.startsWith("sub_") &&
                !item.evidence_id.startsWith("rep_");

              return (
                <div
                  key={item.evidence_id}
                  className="p-3.5 rounded-lg border border-border/80 bg-background hover:bg-muted/10 transition-colors space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {getEvidenceTypeBadge(item.evidence_type)}
                        <h3 className="font-semibold text-sm text-foreground">{item.title}</h3>
                        {item.privacy_level !== "STANDARD" && (
                          <Badge variant="outline" className="text-[10px] gap-1 text-muted-foreground">
                            <Shield className="w-2.5 h-2.5" />
                            {item.privacy_level === "CONFIDENTIAL" ? "Confidencial" : "Sensible"}
                          </Badge>
                        )}
                      </div>

                      <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                        <Calendar className="w-3 h-3" />
                        <span>{new Date(item.created_at).toLocaleDateString("es-CL", { day: "numeric", month: "short", year: "numeric" })}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {item.content.percentage !== undefined && (
                        <span className="font-bold text-xs bg-slate-100 dark:bg-slate-800 text-foreground px-2 py-0.5 rounded-md border">
                          {item.content.percentage}%
                        </span>
                      )}

                      {item.content.achievement_level && (
                        <Badge variant="outline" className="text-[10px] text-indigo-700 dark:text-indigo-300 border-indigo-200">
                          {item.content.achievement_level}
                        </Badge>
                      )}

                      {isManualDeletable && (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 w-7 p-0 text-muted-foreground hover:text-destructive"
                          onClick={() => handleDeleteEvidence(item.evidence_id)}
                          disabled={deletingId === item.evidence_id}
                          aria-label="Eliminar evidencia"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      )}
                    </div>
                  </div>

                  {item.content.narrative && (
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      {item.content.narrative}
                    </p>
                  )}

                  {item.curriculum_alignment?.oa_ids && item.curriculum_alignment.oa_ids.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1 pt-1">
                      <span className="text-[10px] text-muted-foreground font-medium mr-1">OAs:</span>
                      {item.curriculum_alignment.oa_ids.map((code) => (
                        <Badge
                          key={code}
                          variant="secondary"
                          className="text-[10px] font-medium bg-purple-50 text-purple-700 dark:bg-purple-950/40 dark:text-purple-300 border-purple-200 dark:border-purple-800"
                        >
                          {code}
                        </Badge>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
