"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Link2,
  Copy,
  Check,
  Loader2,
  ShieldCheck,
  XCircle,
  Clock,
  Info,
} from "lucide-react";
import { createTestPrepShareLink, revokeTestPrepShareLink } from "@/app/actions/test-prep";
import type {
  TestPrepDocumentStatus,
  TestPrepShareLinkSummary,
} from "@/app/actions/test-prep";

interface TestPrepSharePanelProps {
  documentId: string;
  status: TestPrepDocumentStatus;
  hasQuestions: boolean;
  hasReadyExport: boolean;
  shareLinks: TestPrepShareLinkSummary[];
}

function StatusBadge({ status }: { status: "active" | "expired" | "revoked" }) {
  if (status === "active") {
    return (
      <span className="inline-flex items-center gap-1 text-[10px] font-medium text-green-700 dark:text-green-400 bg-green-50 dark:bg-green-950/30 border border-green-200 dark:border-green-800 rounded-full px-1.5 py-0.5">
        <span className="w-1.5 h-1.5 rounded-full bg-green-500 inline-block" />
        Activo
      </span>
    );
  }
  if (status === "expired") {
    return (
      <span className="inline-flex items-center gap-1 text-[10px] font-medium text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-full px-1.5 py-0.5">
        <Clock className="w-2.5 h-2.5" />
        Expirado
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-[10px] font-medium text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800 rounded-full px-1.5 py-0.5">
      <XCircle className="w-2.5 h-2.5" />
      Revocado
    </span>
  );
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback for browsers without clipboard API
      const el = document.createElement("textarea");
      el.value = text;
      document.body.appendChild(el);
      el.select();
      document.execCommand("copy");
      document.body.removeChild(el);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }

  return (
    <button
      type="button"
      onClick={handleCopy}
      className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline shrink-0"
    >
      {copied ? (
        <>
          <Check className="w-3.5 h-3.5 text-green-500" />
          Copiado
        </>
      ) : (
        <>
          <Copy className="w-3.5 h-3.5" />
          Copiar
        </>
      )}
    </button>
  );
}

export function TestPrepSharePanel({
  documentId,
  status,
  hasQuestions,
  hasReadyExport,
  shareLinks,
}: TestPrepSharePanelProps) {
  const router = useRouter();
  const [isPendingCreate, startCreate] = useTransition();
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [newShareUrl, setNewShareUrl] = useState<string | null>(null);
  const [newExpiresAt, setNewExpiresAt] = useState<string | null>(null);

  const canShare =
    hasQuestions &&
    hasReadyExport &&
    ["generated", "reviewed"].includes(status);

  function handleCreate() {
    setError(null);
    setNewShareUrl(null);
    startCreate(async () => {
      const result = await createTestPrepShareLink({ documentId });
      if (result.ok) {
        setNewShareUrl(result.data.shareUrl);
        setNewExpiresAt(result.data.expiresAt);
        router.refresh();
      } else {
        setError(result.error);
      }
    });
  }

  async function handleRevoke(linkId: string) {
    setRevokingId(linkId);
    const result = await revokeTestPrepShareLink(linkId);
    setRevokingId(null);
    if (!result.ok) {
      setError(result.error);
    } else {
      router.refresh();
    }
  }

  const activeLinks = shareLinks.filter((l) => l.share_status === "active");
  const inactiveLinks = shareLinks.filter((l) => l.share_status !== "active");

  return (
    <section className="space-y-3">
      <h2 className="text-sm font-semibold text-foreground flex items-center gap-1.5">
        <Link2 className="w-4 h-4" />
        Compartir con estudiantes
        {activeLinks.length > 0 && (
          <span className="text-muted-foreground font-normal">
            ({activeLinks.length} activo{activeLinks.length !== 1 ? "s" : ""})
          </span>
        )}
      </h2>

      {!canShare ? (
        <div className="border rounded-xl bg-muted/20 p-5 text-center space-y-2">
          <Link2 className="w-8 h-8 text-muted-foreground/30 mx-auto" />
          <p className="text-sm font-medium text-foreground">
            {!hasQuestions
              ? "Genera las preguntas primero"
              : !hasReadyExport
                ? "Genera un DOCX primero"
                : "Material no disponible para compartir"}
          </p>
          <p className="text-xs text-muted-foreground max-w-xs mx-auto">
            {!hasQuestions
              ? "Primero genera las preguntas finales para crear un link de descarga."
              : !hasReadyExport
                ? "Primero genera un DOCX. Luego podrás crear un link seguro de descarga."
                : "Este material no puede compartirse en su estado actual."}
          </p>
        </div>
      ) : (
        <div className="border rounded-xl bg-card overflow-hidden">
          {/* Create link */}
          <div className="p-4 space-y-3">
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4 h-4 text-primary" />
              </div>
              <div>
                <p className="text-sm font-medium text-foreground">
                  Link de descarga seguro
                </p>
                <p className="text-xs text-muted-foreground mt-0.5 max-w-lg">
                  Crea un link para que tus estudiantes descarguen el material.
                  No muestra tus datos internos y puede revocarse en cualquier
                  momento.
                </p>
              </div>
            </div>

            <div className="rounded-lg border border-primary/20 bg-primary/5 px-3 py-2 flex items-center gap-2">
              <Info className="w-3.5 h-3.5 text-primary shrink-0" />
              <p className="text-[11px] text-muted-foreground">
                Link público para el estudiante. El link expira en 14 días automáticamente.
              </p>
            </div>

            {error && <p className="text-xs text-destructive">{error}</p>}

            {newShareUrl && !isPendingCreate && (
              <div className="rounded-lg border bg-green-50 dark:bg-green-950/20 border-green-200 dark:border-green-800 p-3 space-y-2">
                <p className="text-xs font-medium text-green-800 dark:text-green-300">
                  ✓ Link creado — cópialo ahora, no volverá a mostrarse completo
                </p>
                <div className="flex items-center gap-2 min-w-0">
                  <code className="text-[11px] text-green-700 dark:text-green-400 bg-green-100 dark:bg-green-900/30 rounded px-2 py-1 flex-1 truncate">
                    {newShareUrl}
                  </code>
                  <CopyButton text={newShareUrl} />
                </div>
                {newExpiresAt && (
                  <p className="text-[11px] text-muted-foreground">
                    Expira:{" "}
                    {new Date(newExpiresAt).toLocaleDateString("es-CL", {
                      day: "numeric",
                      month: "long",
                      year: "numeric",
                    })}
                  </p>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={handleCreate}
              disabled={isPendingCreate}
              className="inline-flex items-center gap-2 text-sm font-medium px-4 py-2 rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isPendingCreate ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Creando link…
                </>
              ) : (
                <>
                  <Link2 className="w-4 h-4" />
                  Crear link para estudiantes
                </>
              )}
            </button>
          </div>

          {/* Active links */}
          {activeLinks.length > 0 && (
            <div className="border-t">
              <div className="px-4 py-2 bg-muted/20">
                <p className="text-xs font-medium text-foreground">
                  Links activos
                </p>
              </div>
              <div className="divide-y">
                {activeLinks.map((link) => (
                  <div
                    key={link.id}
                    className="px-4 py-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2">
                        <StatusBadge status={link.share_status} />
                        <span className="text-[11px] text-muted-foreground">
                          {new Date(link.created_at).toLocaleDateString(
                            "es-CL",
                            { day: "numeric", month: "short", year: "numeric" }
                          )}
                        </span>
                      </div>
                      <p className="text-[11px] text-muted-foreground">
                        {link.download_count} descarga
                        {link.download_count !== 1 ? "s" : ""}
                        {link.expires_at && (
                          <>
                            {" · expira "}
                            {new Date(link.expires_at).toLocaleDateString(
                              "es-CL",
                              { day: "numeric", month: "short" }
                            )}
                          </>
                        )}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRevoke(link.id)}
                      disabled={revokingId === link.id}
                      className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-destructive transition-colors shrink-0 disabled:opacity-50"
                    >
                      {revokingId === link.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <XCircle className="w-3.5 h-3.5" />
                      )}
                      Revocar
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Inactive links */}
          {inactiveLinks.length > 0 && (
            <div className="border-t">
              <div className="px-4 py-2 bg-muted/10">
                <p className="text-xs font-medium text-muted-foreground">
                  Links inactivos
                </p>
              </div>
              <div className="divide-y">
                {inactiveLinks.slice(0, 3).map((link) => (
                  <div
                    key={link.id}
                    className="px-4 py-2.5 flex items-center gap-2"
                  >
                    <StatusBadge status={link.share_status} />
                    <span className="text-[11px] text-muted-foreground">
                      {new Date(link.created_at).toLocaleDateString("es-CL", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}
                      {" · "}
                      {link.download_count} descarga
                      {link.download_count !== 1 ? "s" : ""}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
