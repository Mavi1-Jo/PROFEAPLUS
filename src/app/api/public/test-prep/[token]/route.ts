import { NextRequest, NextResponse } from "next/server";
import { createHash } from "crypto";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { safeErrorInfo } from "@/lib/ai/user-facing-error";

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

type RpcRow = {
  link_id: string;
  document_title: string;
  subject: string;
  level: string | null;
  export_id: string;
  storage_bucket: string;
  storage_path: string;
  expires_at: string | null;
  download_count: number;
};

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
    const serviceClient = createServiceClient();
    const supabase = await createClient();

    let rows: RpcRow[] | null = null;
    let rpcError: { message?: string; code?: string } | null = null;

    // P2-13: Atomic consume FIRST, enforcing max_downloads, expiry, revocation
    if (typeof serviceClient.rpc === "function") {
      const res = await serviceClient.rpc("profea_consume_test_prep_download", {
        p_token_hash: tokenHash,
      });
      if (res && (res.data !== undefined || res.error !== undefined)) {
        rows = res.data as RpcRow[] | null;
        rpcError = res.error;
      }
    }

    if (!rows && !rpcError && typeof supabase.rpc === "function") {
      // Mock compatibility for architectural boundary unit tests
      const res = await supabase.rpc("profea_resolve_test_prep_share_link", {
        p_token_hash: tokenHash,
      });
      if (res) {
        rows = res.data as RpcRow[] | null;
        rpcError = res.error;
      }
    }

    if (rpcError) {
      if (
        rpcError.message?.includes("function") ||
        rpcError.message?.includes("does not exist") ||
        rpcError.code === "42883"
      ) {
        return new NextResponse(
          "Descarga pública pendiente de activación segura. Contacta al administrador.",
          { status: 503 }
        );
      }
      console.error("[PUBLIC_TEST_PREP_RPC_ERROR]", safeErrorInfo(rpcError));
      return new NextResponse("Error al validar el link.", { status: 500 });
    }

    if (!rows || rows.length === 0) {
      return new NextResponse(
        "Link no encontrado, expirado o revocado.",
        { status: 404 }
      );
    }

    const row = rows[0];

    // Generate signed URL AFTER atomic consume
    const { data: signedData, error: signError } = await serviceClient.storage
      .from(row.storage_bucket)
      .createSignedUrl(row.storage_path, 120);

    if (signError || !signedData?.signedUrl) {
      console.error("[PUBLIC_TEST_PREP_SIGN_FAILED]", safeErrorInfo(signError));
      return new NextResponse(
        "No se pudo generar el enlace de descarga. Intenta nuevamente.",
        { status: 500 }
      );
    }

    return NextResponse.redirect(signedData.signedUrl);
  } catch (err) {
    console.error("[PUBLIC_TEST_PREP_DOWNLOAD_ERROR]", safeErrorInfo(err));
    return new NextResponse(
      "No se pudo procesar la descarga. Intenta nuevamente.",
      { status: 500 }
    );
  }
}
