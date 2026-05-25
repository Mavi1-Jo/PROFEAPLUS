import { NextRequest, NextResponse } from "next/server";
import { createHash } from "crypto";
import { createServiceClient } from "@/lib/supabase/service";

// service role is used here intentionally:
// - the download route has no user session (public, unauthenticated)
// - the storage bucket is private (cannot be made public)
// - this is the only viable alternative to bypassing RLS for token validation
//   and signed URL generation

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function safeErrorInfo(error: unknown) {
  return {
    name: error instanceof Error ? error.name : "UnknownError",
    message: error instanceof Error ? error.message : String(error),
  };
}

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await params;

    if (!token || token.length < 10) {
      return new NextResponse("Link no válido.", { status: 400 });
    }

    const tokenHash = hashToken(decodeURIComponent(token));

    // service role: validates link and gets export details without user auth
    const supabase = createServiceClient();

    const { data: link, error: linkError } = await supabase
      .from("test_prep_share_links")
      .select(
        "id, revoked_at, expires_at, export_id, document_id, download_count"
      )
      .eq("token_hash", tokenHash)
      .maybeSingle();

    if (linkError || !link) {
      return new NextResponse("Link no encontrado.", { status: 404 });
    }

    if (link.revoked_at) {
      return new NextResponse("Este link ha sido revocado.", { status: 410 });
    }

    if (link.expires_at && new Date(link.expires_at as string) < new Date()) {
      return new NextResponse("Este link ha expirado.", { status: 410 });
    }

    if (!link.export_id) {
      return new NextResponse("No hay archivo asociado a este link.", {
        status: 404,
      });
    }

    const { data: exp, error: expError } = await supabase
      .from("test_prep_exports")
      .select("id, status, storage_bucket, storage_path, deleted_at")
      .eq("id", link.export_id as string)
      .maybeSingle();

    if (
      expError ||
      !exp ||
      exp.deleted_at ||
      exp.status !== "ready"
    ) {
      return new NextResponse("El archivo no está disponible.", {
        status: 404,
      });
    }

    const { data: signedData, error: signError } = await supabase.storage
      .from(exp.storage_bucket as string)
      .createSignedUrl(exp.storage_path as string, 120);

    if (signError || !signedData?.signedUrl) {
      console.error("[PUBLIC_TEST_PREP_DOWNLOAD_SIGN_FAILED]", safeErrorInfo(signError));
      return new NextResponse(
        "No se pudo generar el enlace de descarga. Intenta nuevamente.",
        { status: 500 }
      );
    }

    // update download_count and last_accessed_at (non-blocking, best-effort)
    supabase
      .from("test_prep_share_links")
      .update({
        download_count: ((link.download_count as number) ?? 0) + 1,
        last_accessed_at: new Date().toISOString(),
      })
      .eq("id", link.id as string)
      .then(() => {});

    return NextResponse.redirect(signedData.signedUrl);
  } catch (err) {
    console.error("[PUBLIC_TEST_PREP_DOWNLOAD_ERROR]", safeErrorInfo(err));
    return new NextResponse(
      "No se pudo procesar la descarga. Intenta nuevamente.",
      { status: 500 }
    );
  }
}
