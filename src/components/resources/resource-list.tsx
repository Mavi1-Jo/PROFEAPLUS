"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Archive, Trash2, Library, Sparkles, Clock, ExternalLink, PlayCircle } from "lucide-react";
import Link from "next/link";
import { archiveTeachingResource, deleteTeachingResource } from "@/app/actions/resources";
import type { TeachingResource } from "@/app/actions/resources";
import { useAuth } from "@/hooks/use-auth";
import { AuthRequiredDialog } from "@/components/auth/auth-required-dialog";
import { isAuthError } from "@/lib/auth-errors";
import { QualityCheckInlineButton } from "@/components/quality-checks/quality-check-inline-button";

const TYPE_LABELS: Record<string, string> = {
  activity: "Actividad",
  worksheet: "Guía de trabajo",
  reading: "Lectura",
  video: "Video",
  link: "Enlace",
  strategy: "Estrategia",
  guide: "Guía docente",
  other: "Otro",
};

const TYPE_COLORS: Record<string, string> = {
  activity: "bg-blue-100 text-blue-700",
  worksheet: "bg-amber-100 text-amber-700",
  reading: "bg-green-100 text-green-700",
  video: "bg-red-100 text-red-700",
  link: "bg-cyan-100 text-cyan-700",
  strategy: "bg-purple-100 text-purple-700",
  guide: "bg-indigo-100 text-indigo-700",
  other: "bg-gray-100 text-gray-600",
};

interface ResourceListProps {
  resources: TeachingResource[];
}

export function ResourceList({ resources }: ResourceListProps) {
  const router = useRouter();
  const { isAuthenticated, isLoading } = useAuth();
  const [authDialogOpen, setAuthDialogOpen] = useState(false);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  function requireAuth(): boolean {
    if (isLoading) {
      toast.info("Verificando sesión. Intenta nuevamente en un momento.");
      return false;
    }
    if (!isAuthenticated) {
      setAuthDialogOpen(true);
      return false;
    }
    return true;
  }

  async function handleArchive(id: string) {
    if (!requireAuth()) return;
    setLoadingId(id);
    try {
      await archiveTeachingResource(id);
      toast.success("Recurso archivado");
      router.refresh();
    } catch (err) {
      if (isAuthError(err)) { setAuthDialogOpen(true); return; }
      toast.error(err instanceof Error ? err.message : "Error al archivar");
    } finally {
      setLoadingId(null);
    }
  }

  async function handleDelete(id: string, title: string) {
    if (!requireAuth()) return;
    if (!confirm(`¿Eliminar el recurso "${title}"?`)) return;
    setLoadingId(id);
    try {
      await deleteTeachingResource(id);
      toast.success("Recurso eliminado");
      router.refresh();
    } catch (err) {
      if (isAuthError(err)) { setAuthDialogOpen(true); return; }
      toast.error(err instanceof Error ? err.message : "Error al eliminar");
    } finally {
      setLoadingId(null);
    }
  }

  if (resources.length === 0) {
    return (
      <div className="text-center py-12 space-y-3">
        <Library className="w-10 h-10 text-muted-foreground/40 mx-auto" />
        <p className="text-sm font-medium text-foreground">Aún no tienes recursos en la biblioteca</p>
        <p className="text-xs text-muted-foreground max-w-sm mx-auto">
          Agrega un recurso manualmente o genera uno con IA según el objetivo y nivel de tu clase.
        </p>
        <Link
          href="/app/demo-piloto"
          className="inline-flex items-center gap-1.5 text-xs text-primary hover:underline"
        >
          <PlayCircle className="w-3.5 h-3.5" />
          Ver ejemplo en el demo piloto
        </Link>
      </div>
    );
  }

  return (
    <>
      <AuthRequiredDialog
        open={authDialogOpen}
        onOpenChange={setAuthDialogOpen}
        featureName="gestionar biblioteca de recursos"
      />
      <div className="space-y-3">
        {resources.map((resource) => {
          const expanded = expandedId === resource.id;
          const course = resource.courses as { name: string } | null;
          return (
            <div key={resource.id} className="border rounded-lg p-4 bg-card space-y-2">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2 min-w-0">
                  <Library className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold leading-snug">{resource.title}</p>
                    {resource.description && (
                      <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">{resource.description}</p>
                    )}
                  </div>
                </div>
                <div className="flex gap-1 shrink-0">
                  <QualityCheckInlineButton sourceType="resource" sourceId={resource.id} label="Revisar" />
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-7 px-2 text-xs gap-1 text-muted-foreground"
                    disabled={loadingId === resource.id}
                    onClick={() => handleArchive(resource.id)}
                    title="Archivar"
                  >
                    <Archive className="w-3 h-3" />
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-7 px-2 text-xs gap-1 text-red-500 hover:text-red-600 hover:bg-red-50"
                    disabled={loadingId === resource.id}
                    onClick={() => handleDelete(resource.id, resource.title)}
                    title="Eliminar"
                  >
                    <Trash2 className="w-3 h-3" />
                  </Button>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5 text-xs">
                <span className={`px-2 py-0.5 rounded-full font-medium ${TYPE_COLORS[resource.resource_type] ?? "bg-gray-100 text-gray-600"}`}>
                  {TYPE_LABELS[resource.resource_type] ?? resource.resource_type}
                </span>
                {resource.source_type === "ai" && (
                  <span className="px-2 py-0.5 rounded-full bg-purple-100 text-purple-700 font-medium flex items-center gap-1">
                    <Sparkles className="w-3 h-3" /> IA
                  </span>
                )}
                {resource.subject && (
                  <span className="px-2 py-0.5 rounded bg-muted text-muted-foreground">{resource.subject}</span>
                )}
                {resource.level && (
                  <span className="px-2 py-0.5 rounded bg-muted text-muted-foreground">{resource.level}</span>
                )}
                {resource.learning_objective && (
                  <span className="px-2 py-0.5 rounded bg-muted text-muted-foreground">{resource.learning_objective}</span>
                )}
                {resource.tags.map((tag) => (
                  <span key={tag} className="px-2 py-0.5 rounded bg-muted text-muted-foreground">#{tag}</span>
                ))}
              </div>

              {resource.content_text && (
                <div>
                  <button
                    type="button"
                    onClick={() => setExpandedId(expanded ? null : resource.id)}
                    className="text-xs text-primary underline"
                  >
                    {expanded ? "Ocultar contenido" : "Ver contenido"}
                  </button>
                  {expanded && (
                    <div className="mt-2 p-3 bg-muted/50 rounded-md text-xs text-muted-foreground whitespace-pre-wrap">
                      {resource.content_text}
                    </div>
                  )}
                </div>
              )}

              {resource.url && (
                <a
                  href={resource.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs text-primary underline flex items-center gap-1"
                >
                  <ExternalLink className="w-3 h-3" />
                  {resource.url.length > 50 ? resource.url.slice(0, 50) + "..." : resource.url}
                </a>
              )}

              <p className="text-[11px] text-muted-foreground flex items-center gap-1">
                <Clock className="w-3 h-3" />
                {new Date(resource.created_at).toLocaleDateString("es-CL")}
                {course && <> · {course.name}</>}
              </p>
            </div>
          );
        })}
      </div>
    </>
  );
}
