"use client";

import { useState, useRef } from "react";
import { InstitutionalDocument, InstitutionalDocumentStatus, updateInstitutionalDocumentStatus, updateInstitutionalDocumentContent, deleteInstitutionalDocument, runQualityCheckForInstitutionalDocument } from "@/app/actions/institutional-documents";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Copy, Edit2, ShieldCheck, Check, Archive, Trash2, Save, FileText, X, Lightbulb, Download } from "lucide-react";
import { hasStorageLimitNotice } from "@/lib/data-limits";
import { ContentLimitNotice } from "@/components/shared/content-limit-notice";
import { toast } from "sonner";
import { formatDistanceToNow } from "date-fns";
import { es } from "date-fns/locale";
import { DocumentMarkdown } from "@/components/ui/document-markdown";

interface InstitutionalDocumentListProps {
  documents: InstitutionalDocument[];
}

const DOCUMENT_TYPE_LABELS: Record<string, string> = {
  utp_report: "Informe UTP",
  course_report: "Informe de Curso",
  student_report: "Informe Individual",
  meeting_minutes: "Acta de Reunión",
  support_plan: "Plan de Apoyo",
  alerts_followup: "Seguimiento Alertas",
  weekly_institutional_summary: "Resumen Institucional",
  evaluation_report: "Informe Evaluación",
  internal_communication: "Comunicación Interna",
  custom: "Documento Libre",
};

const RISK_BADGE_COLORS: Record<string, string> = {
  low: "bg-green-100 text-green-800 hover:bg-green-100",
  medium: "bg-yellow-100 text-yellow-800 hover:bg-yellow-100",
  high: "bg-red-100 text-red-800 hover:bg-red-100",
};

const STATUS_BADGE_COLORS: Record<string, string> = {
  draft: "bg-slate-100 text-slate-800",
  reviewed: "bg-blue-100 text-blue-800",
  approved: "bg-green-100 text-green-800",
  archived: "bg-gray-100 text-gray-500",
};

const STATUS_LABELS: Record<string, string> = {
  draft: "Borrador",
  reviewed: "Revisado",
  approved: "Aprobado",
  archived: "Archivado",
};

export function InstitutionalDocumentList({ documents }: InstitutionalDocumentListProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editContent, setEditContent] = useState("");
  const [loadingAction, setLoadingAction] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const idempotencyKeyRef = useRef<string | null>(null);
  const lastPayloadRef = useRef<string | null>(null);

  async function handleStatus(id: string, status: InstitutionalDocumentStatus) {
    setLoadingAction(`status-${id}`);
    try {
      await updateInstitutionalDocumentStatus(id, status);
      toast.success(`Estado actualizado a ${STATUS_LABELS[status]}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error al actualizar estado");
    } finally {
      setLoadingAction(null);
    }
  }

  async function handleDelete(id: string) {
    if (!confirm("¿Seguro que deseas eliminar este documento?")) return;
    setLoadingAction(`delete-${id}`);
    try {
      await deleteInstitutionalDocument(id);
      toast.success("Documento eliminado");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error al eliminar");
    } finally {
      setLoadingAction(null);
    }
  }

  async function handleQualityCheck(id: string) {
    setLoadingAction(`qc-${id}`);

    const currentPayload = JSON.stringify({ institutionalDocumentId: id });
    if (!idempotencyKeyRef.current || lastPayloadRef.current !== currentPayload) {
      idempotencyKeyRef.current = crypto.randomUUID();
      lastPayloadRef.current = currentPayload;
    }
    const currentKey = idempotencyKeyRef.current;

    try {
      const result = await runQualityCheckForInstitutionalDocument(id, { idempotencyKey: currentKey });
      toast.success(`Revisión completada con puntaje: ${result.check.overall_score}`);
      idempotencyKeyRef.current = null;
      lastPayloadRef.current = null;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error en la revisión pedagógica");
    } finally {
      setLoadingAction(null);
    }
  }

  function handleEditStart(doc: InstitutionalDocument) {
    setEditingId(doc.id);
    setEditContent(doc.content_md);
  }

  async function handleEditSave(id: string) {
    setLoadingAction(`save-${id}`);
    try {
      await updateInstitutionalDocumentContent(id, editContent);
      setEditingId(null);
      toast.success("Documento actualizado");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error al guardar");
    } finally {
      setLoadingAction(null);
    }
  }

  async function handleCopy(text: string) {
    await navigator.clipboard.writeText(text);
    toast.success("Copiado al portapapeles");
  }

  if (documents.length === 0) {
    return (
      <div className="text-center py-12 space-y-3">
        <FileText className="mx-auto h-10 w-10 text-muted-foreground/40" />
        <p className="text-sm font-medium text-foreground">Aún no tienes documentos escolares</p>
        <p className="text-xs text-muted-foreground max-w-sm mx-auto">
          Genera o guarda documentos para reuniones, coordinación pedagógica o seguimiento interno.
          El resultado es un borrador editable que puedes revisar antes de usar oficialmente.
        </p>
        <a
          href="/app/demo-piloto"
          className="inline-flex items-center gap-1.5 text-xs text-primary hover:underline"
        >
          <span>▷</span> Ver ejemplo en la demo
        </a>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {documents.map((doc) => {
        const isEditing = editingId === doc.id;
        const isExpanded = expandedId === doc.id || isEditing;

        return (
          <Card key={doc.id} className="overflow-hidden transition-all duration-200">
            <CardHeader className="pb-3 bg-muted/20 cursor-pointer" onClick={() => !isEditing && setExpandedId(isExpanded ? null : doc.id)}>
              <div className="flex items-start justify-between">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="font-normal text-xs bg-background border px-2 py-0.5 rounded-full">
                      {DOCUMENT_TYPE_LABELS[doc.document_type] || doc.document_type}
                    </span>
                    <span className={`font-normal text-xs px-2 py-0.5 rounded-full ${STATUS_BADGE_COLORS[doc.status]}`}>
                      {STATUS_LABELS[doc.status]}
                    </span>
                    <span className={`font-normal text-xs px-2 py-0.5 rounded-full ${RISK_BADGE_COLORS[doc.risk_level]}`}>
                      Riesgo {doc.risk_level === "high" ? "Alto" : doc.risk_level === "medium" ? "Medio" : "Bajo"}
                    </span>
                    {doc.quality_check_id && (
                      <span className="font-normal text-xs bg-indigo-50 text-indigo-700 border border-indigo-200 px-2 py-0.5 rounded-full">
                        <ShieldCheck className="w-3 h-3 mr-1 inline" />
                        Revisado
                      </span>
                    )}
                  </div>
                  <CardTitle className="text-lg">{doc.title}</CardTitle>
                  <CardDescription className="flex items-center gap-2 mt-1">
                    <span>{formatDistanceToNow(new Date(doc.created_at), { addSuffix: true, locale: es })}</span>
                    {doc.courses && (
                      <>
                        <span>•</span>
                        <span>Curso: {doc.courses.name}</span>
                      </>
                    )}
                  </CardDescription>
                </div>
                {!isEditing && (
                  <Button variant="ghost" size="sm" onClick={(e) => { e.stopPropagation(); setExpandedId(isExpanded ? null : doc.id); }}>
                    {isExpanded ? "Ocultar" : "Ver Contenido"}
                  </Button>
                )}
              </div>
            </CardHeader>

            {isExpanded && (
              <CardContent className="pt-4 border-t">
                {doc.objective && (
                  <div className="mb-4 text-sm bg-muted/30 p-3 rounded-md">
                    <span className="font-semibold text-muted-foreground mr-2">Objetivo:</span>
                    {doc.objective}
                    {doc.audience && (
                      <div className="mt-1">
                        <span className="font-semibold text-muted-foreground mr-2">Audiencia:</span>
                        {doc.audience}
                      </div>
                    )}
                  </div>
                )}

                {isEditing ? (
                  <div className="space-y-3">
                    <Textarea
                      value={editContent}
                      onChange={(e) => setEditContent(e.target.value)}
                      className="min-h-[300px] font-mono text-sm"
                    />
                    <div className="flex justify-end gap-2">
                      <Button variant="outline" size="sm" onClick={() => setEditingId(null)} disabled={loadingAction === `save-${doc.id}`}>
                        <X className="w-4 h-4 mr-1" /> Cancelar
                      </Button>
                      <Button size="sm" onClick={() => handleEditSave(doc.id)} disabled={loadingAction === `save-${doc.id}`}>
                        <Save className="w-4 h-4 mr-1" /> Guardar Edición
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="prose prose-sm max-w-none dark:prose-invert space-y-3">
                    {hasStorageLimitNotice(doc.metadata) && (
                      <ContentLimitNotice />
                    )}
                    <DocumentMarkdown
                      content={doc.content_md}
                      className="font-serif leading-relaxed text-slate-800 dark:text-slate-200 bg-white dark:bg-slate-900 p-6 rounded-md border shadow-sm"
                    />
                  </div>
                )}

                {doc.teacher_notes && !isEditing && (
                  <div className="mt-4 text-sm bg-amber-50/50 dark:bg-amber-950/20 text-amber-800 dark:text-amber-200 p-3 rounded-md border border-amber-100 dark:border-amber-900/50">
                    <span className="font-semibold mr-2 flex items-center gap-1 mb-1">
                      <Lightbulb className="w-4 h-4" /> Notas Docentes (Sugerencias IA):
                    </span>
                    {doc.teacher_notes}
                  </div>
                )}
              </CardContent>
            )}

            {isExpanded && !isEditing && (
              <CardFooter className="bg-muted/10 border-t flex flex-wrap gap-2 pt-4 pb-4">
                <div className="flex gap-2 w-full sm:w-auto mb-2 sm:mb-0">
                  <Button variant="outline" size="sm" onClick={() => handleCopy(doc.content_md)}>
                    <Copy className="w-4 h-4 mr-2" /> Copiar
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => handleEditStart(doc)}>
                    <Edit2 className="w-4 h-4 mr-2" /> Editar
                  </Button>
                  {doc.status === "approved" ? (
                    <a
                      href={`/api/exports/institutional-document/${doc.id}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-3 h-8 text-xs font-medium text-foreground hover:bg-accent transition-colors"
                    >
                      <Download className="w-3.5 h-3.5" /> DOCX
                    </a>
                  ) : (
                    <span
                      title="Debes aprobar este documento antes de exportarlo."
                      className="inline-flex items-center gap-1.5 rounded-md border border-border bg-muted/50 px-3 h-8 text-xs font-medium text-muted-foreground cursor-not-allowed"
                    >
                      <Download className="w-3.5 h-3.5" /> DOCX
                    </span>
                  )}
                </div>

                {doc.status !== "approved" && (
                  <p className="w-full text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded px-3 py-1.5">
                    Aprueba este documento para habilitar la descarga en DOCX.
                  </p>
                )}

                <div className="flex-1" />

                <div className="flex flex-wrap gap-2 justify-end">
                  {!doc.quality_check_id && (
                    <Button 
                      variant="secondary" 
                      size="sm" 
                      onClick={() => handleQualityCheck(doc.id)}
                      disabled={loadingAction === `qc-${doc.id}`}
                      className="bg-indigo-100 text-indigo-700 hover:bg-indigo-200 border-indigo-200"
                    >
                      <ShieldCheck className="w-4 h-4 mr-2" /> Revisión Pedagógica
                    </Button>
                  )}

                  {doc.status === "draft" && (
                    <Button variant="outline" size="sm" onClick={() => handleStatus(doc.id, "reviewed")} disabled={loadingAction === `status-${doc.id}`}>
                      Marcar Revisado
                    </Button>
                  )}
                  {(doc.status === "draft" || doc.status === "reviewed") && (
                    <Button size="sm" className="bg-green-600 hover:bg-green-700 text-white" onClick={() => handleStatus(doc.id, "approved")} disabled={loadingAction === `status-${doc.id}`}>
                      <Check className="w-4 h-4 mr-2" /> Aprobar
                    </Button>
                  )}
                  {doc.status !== "archived" && (
                    <Button variant="ghost" size="sm" onClick={() => handleStatus(doc.id, "archived")} disabled={loadingAction === `status-${doc.id}`}>
                      <Archive className="w-4 h-4 mr-2" /> Archivar
                    </Button>
                  )}
                  <Button variant="ghost" size="sm" className="text-red-500 hover:text-red-700 hover:bg-red-50" onClick={() => handleDelete(doc.id)} disabled={loadingAction === `delete-${doc.id}`}>
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
              </CardFooter>
            )}
          </Card>
        );
      })}
    </div>
  );
}
