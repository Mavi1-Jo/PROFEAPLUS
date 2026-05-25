import { NextRequest, NextResponse } from "next/server";
import { createHash } from "crypto";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";

// ARCHITECTURE NOTE (PROMPT 15.7B):
//
// service_role is used ONLY after RPC validation succeeds, and ONLY to
// generate a short-lived signed URL for a private Storage object.
//
// It is NOT used to resolve the token, bypass RLS, or access user data.
// The RPC (SECURITY DEFINER, granted to anon) handles token validation.

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function safeErrorInfo(error: unknown) {
  return {
    name: error instanceof Error ? error.name : "UnknownError",
    message: error instanceof Error ? error.message : String(error),
  };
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

    // Step 1: validate link via RPC (anon client, SECURITY DEFINER)
    const supabase = await createClient();
    const { data, error } = await supabase.rpc(
      "profea_resolve_test_prep_share_link",
      { p_token_hash: tokenHash }
    );

    if (error) {
      if (
        error.message.includes("function") ||
        error.message.includes("does not exist") ||
        error.code === "42883"
      ) {
        return new NextResponse(
          "Descarga pública pendiente de activación segura. Contacta al administrador.",
          { status: 503 }
        );
      }
      console.error("[PUBLIC_TEST_PREP_RPC_ERROR]", safeErrorInfo(error));
      return new NextResponse("Error al validar el link.", { status: 500 });
    }

    const rows = data as RpcRow[] | null;
    if (!rows || rows.length === 0) {
      return new NextResponse(
        "Link no encontrado, expirado o revocado.",
        { status: 404 }
      );
    }

    const row = rows[0];

    // Step 2: generate signed URL with service_role (only for Storage signing)
    const serviceClient = createServiceClient();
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

    // Step 3: record download (best-effort, non-blocking)
    supabase
      .rpc("profea_record_test_prep_share_download", { p_link_id: row.link_id })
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
