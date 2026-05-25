import { Metadata } from "next";
import { createHash } from "crypto";
import { createServiceClient } from "@/lib/supabase/service";
import { Download, FileText, AlertCircle } from "lucide-react";

export const metadata: Metadata = {
  title: "Material compartido | Profe A+",
};

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

type ShareLinkRow = {
  id: string;
  revoked_at: string | null;
  expires_at: string | null;
  export_id: string | null;
  document_id: string;
  allowed_formats: string[];
};

type ExportRow = {
  id: string;
  status: string;
  storage_bucket: string;
  storage_path: string;
  deleted_at: string | null;
};

type DocumentRow = {
  id: string;
  title: string;
  subject: string;
  level: string | null;
  status: string;
};

async function resolveShareLink(tokenHash: string): Promise<
  | { ok: false; reason: string }
  | {
      ok: true;
      linkId: string;
      document: DocumentRow;
      exportRow: ExportRow;
    }
> {
  // service role needed: public route has no user auth, RLS blocks anon reads
  const supabase = createServiceClient();

  const { data: link, error: linkError } = await supabase
    .from("test_prep_share_links")
    .select(
      "id, revoked_at, expires_at, export_id, document_id, allowed_formats"
    )
    .eq("token_hash", tokenHash)
    .maybeSingle();

  if (linkError || !link) return { ok: false, reason: "not_found" };

  const sl = link as ShareLinkRow;

  if (sl.revoked_at) return { ok: false, reason: "revoked" };
  if (sl.expires_at && new Date(sl.expires_at) < new Date())
    return { ok: false, reason: "expired" };
  if (!sl.export_id) return { ok: false, reason: "no_export" };

  const [expRes, docRes] = await Promise.all([
    supabase
      .from("test_prep_exports")
      .select("id, status, storage_bucket, storage_path, deleted_at")
      .eq("id", sl.export_id)
      .maybeSingle(),
    supabase
      .from("test_prep_documents")
      .select("id, title, subject, level, status")
      .eq("id", sl.document_id)
      .maybeSingle(),
  ]);

  const exp = expRes.data as ExportRow | null;
  const doc = docRes.data as DocumentRow | null;

  if (!exp || exp.deleted_at || exp.status !== "ready")
    return { ok: false, reason: "export_unavailable" };

  if (!doc || !["generated", "reviewed"].includes(doc.status))
    return { ok: false, reason: "document_unavailable" };

  return { ok: true, linkId: sl.id, document: doc, exportRow: exp };
}

function ErrorView({ reason }: { reason: string }) {
  const messages: Record<string, { title: string; desc: string }> = {
    not_found: {
      title: "Link no encontrado",
      desc: "Este link no existe o ha sido eliminado.",
    },
    revoked: {
      title: "Link revocado",
      desc: "El docente ha desactivado este link de descarga.",
    },
    expired: {
      title: "Link expirado",
      desc: "Este link de descarga ya no está vigente. Solicita uno nuevo al docente.",
    },
    export_unavailable: {
      title: "Archivo no disponible",
      desc: "El archivo asociado a este link ya no está disponible.",
    },
    document_unavailable: {
      title: "Material no disponible",
      desc: "Este material no está disponible en este momento.",
    },
    no_export: {
      title: "Sin archivo",
      desc: "Este link no tiene un archivo asociado.",
    },
  };

  const msg = messages[reason] ?? messages.not_found;

  return (
    <div className="min-h-screen flex items-center justify-center bg-background px-4">
      <div className="max-w-sm w-full text-center space-y-4">
        <div className="w-12 h-12 rounded-full bg-destructive/10 flex items-center justify-center mx-auto">
          <AlertCircle className="w-6 h-6 text-destructive" />
        </div>
        <div className="space-y-1">
          <h1 className="text-base font-semibold text-foreground">{msg.title}</h1>
          <p className="text-sm text-muted-foreground">{msg.desc}</p>
        </div>
        <p className="text-xs text-muted-foreground/60">Profe A+</p>
      </div>
    </div>
  );
}

export default async function SharedMaterialPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;

  if (!token || token.length < 10) {
    return <ErrorView reason="not_found" />;
  }

  const tokenHash = hashToken(decodeURIComponent(token));
  const result = await resolveShareLink(tokenHash);

  if (!result.ok) {
    return <ErrorView reason={result.reason} />;
  }

  const { document: doc } = result;

  return (
    <div className="min-h-screen flex items-center justify-center bg-background px-4">
      <div className="max-w-sm w-full space-y-6">
        <div className="text-center space-y-1">
          <p className="text-xs text-muted-foreground uppercase tracking-wide">
            Material compartido por docente
          </p>
          <h1 className="text-lg font-bold text-foreground">{doc.title}</h1>
          <p className="text-sm text-muted-foreground">
            {doc.subject}
            {doc.level ? ` · ${doc.level}` : ""}
          </p>
        </div>

        <div className="border rounded-xl bg-card p-5 space-y-4">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
              <FileText className="w-5 h-5 text-primary" />
            </div>
            <div>
              <p className="text-sm font-medium text-foreground">
                Material de preparación de prueba
              </p>
              <p className="text-xs text-muted-foreground mt-0.5">
                Formato DOCX · editable en Word o LibreOffice
              </p>
            </div>
          </div>

          <a
            href={`/api/public/test-prep/${encodeURIComponent(token)}`}
            className="w-full inline-flex items-center justify-center gap-2 text-sm font-medium px-4 py-2.5 rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 transition-colors"
          >
            <Download className="w-4 h-4" />
            Descargar material
          </a>
        </div>

        <p className="text-center text-xs text-muted-foreground/60">
          Profe A+ · Material generado para uso educativo
        </p>
      </div>
    </div>
  );
}
