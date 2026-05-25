import { Metadata } from "next";
import { createHash } from "crypto";
import { createClient } from "@/lib/supabase/server";
import { FileText, AlertCircle, Download } from "lucide-react";

export const metadata: Metadata = {
  title: "Material compartido | Profe A+",
};

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

type LinkInfo = {
  link_id: string;
  document_title: string;
  subject: string;
  level: string | null;
  export_id: string;
  expires_at: string | null;
  download_count: number;
};

async function resolveLink(
  tokenHash: string
): Promise<
  | { ok: false; reason: "not_found" | "rpc_unavailable" }
  | { ok: true; info: LinkInfo }
> {
  // uses server Supabase client (anon role when no session cookie)
  // requires RPC profea_resolve_test_prep_share_link to be applied in DB
  const supabase = await createClient();

  const { data, error } = await supabase.rpc(
    "profea_resolve_test_prep_share_link",
    { p_token_hash: tokenHash }
  );

  if (error) {
    // function not found = migration not yet applied
    if (
      error.message.includes("function") ||
      error.message.includes("does not exist") ||
      error.code === "42883"
    ) {
      return { ok: false, reason: "rpc_unavailable" };
    }
    return { ok: false, reason: "not_found" };
  }

  const rows = data as LinkInfo[] | null;
  if (!rows || rows.length === 0) {
    return { ok: false, reason: "not_found" };
  }

  return { ok: true, info: rows[0] };
}

function ErrorView({
  reason,
}: {
  reason: "not_found" | "rpc_unavailable";
}) {
  const msg =
    reason === "rpc_unavailable"
      ? {
          title: "Link no disponible",
          desc: "La función segura de descarga pública aún requiere activación. Contacta al docente.",
        }
      : {
          title: "Link no encontrado",
          desc: "Este link no existe, ha expirado o fue revocado. Solicita uno nuevo al docente.",
        };

  return (
    <div className="min-h-screen flex items-center justify-center bg-background px-4">
      <div className="max-w-sm w-full text-center space-y-4">
        <div className="w-12 h-12 rounded-full bg-destructive/10 flex items-center justify-center mx-auto">
          <AlertCircle className="w-6 h-6 text-destructive" />
        </div>
        <div className="space-y-1">
          <h1 className="text-base font-semibold text-foreground">
            {msg.title}
          </h1>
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
  const result = await resolveLink(tokenHash);

  if (!result.ok) {
    return <ErrorView reason={result.reason} />;
  }

  const { info } = result;

  return (
    <div className="min-h-screen flex items-center justify-center bg-background px-4">
      <div className="max-w-sm w-full space-y-6">
        <div className="text-center space-y-1">
          <p className="text-xs text-muted-foreground uppercase tracking-wide">
            Material compartido por docente
          </p>
          <h1 className="text-lg font-bold text-foreground">
            {info.document_title}
          </h1>
          <p className="text-sm text-muted-foreground">
            {info.subject}
            {info.level ? ` · ${info.level}` : ""}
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

          {/* download is pending until signed URL mechanism is defined without service role */}
          <a
            href={`/api/public/test-prep/${encodeURIComponent(token)}`}
            className="w-full inline-flex items-center justify-center gap-2 text-sm font-medium px-4 py-2.5 rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 transition-colors"
          >
            <Download className="w-4 h-4" />
            Descargar material
          </a>

          {info.expires_at && (
            <p className="text-center text-xs text-muted-foreground">
              Link válido hasta{" "}
              {new Date(info.expires_at).toLocaleDateString("es-CL", {
                day: "numeric",
                month: "long",
                year: "numeric",
              })}
            </p>
          )}
        </div>

        <p className="text-center text-xs text-muted-foreground/60">
          Profe A+ · Material generado para uso educativo
        </p>
      </div>
    </div>
  );
}
