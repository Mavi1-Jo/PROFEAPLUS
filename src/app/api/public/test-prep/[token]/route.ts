import { NextRequest, NextResponse } from "next/server";
import { createHash } from "crypto";
import { createClient } from "@/lib/supabase/server";

// ARCHITECTURE NOTE (PROMPT 15.7A):
//
// Generating signed URLs for private Storage objects requires a Supabase
// client with a JWT that has permission to sign those objects (owner OR
// service role). In a public/unauthenticated context, neither is available
// without additional infrastructure.
//
// This endpoint is intentionally blocked (503) until one of these
// architectural decisions is made and authorized:
//
//   A) service_role allowed explicitly for this endpoint only (minimal scope)
//   B) pre-signed URL generated at link-creation time and stored in DB
//   C) dedicated Supabase Edge Function with service-role internally scoped
//
// The RPC profea_resolve_test_prep_share_link handles token validation
// (anon role, SECURITY DEFINER) once the migration is applied.
//
// See: supabase/migrations/20260524000001_test_prep_public_share_rpc.sql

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
  const { token } = await params;

  if (!token || token.length < 10) {
    return new NextResponse("Link no válido.", { status: 400 });
  }

  const tokenHash = hashToken(decodeURIComponent(token));

  // uses anon client — requires profea_resolve_test_prep_share_link RPC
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
        "Descarga pública pendiente de activación segura. La función segura no está activa todavía. Contacta al administrador.",
        { status: 503 }
      );
    }
    return new NextResponse("Link no encontrado.", { status: 404 });
  }

  const rows = data as RpcRow[] | null;
  if (!rows || rows.length === 0) {
    return new NextResponse(
      "Link no encontrado, expirado o revocado.",
      { status: 404 }
    );
  }

  // RPC validated the link. Signed URL generation is pending a secure
  // mechanism that does not require service_role in this public context.
  // Return 503 until the decision is made and implemented.
  return new NextResponse(
    "Descarga pública pendiente de activación segura. El mecanismo de firma de archivos requiere configuración adicional. Contacta al administrador.",
    { status: 503 }
  );
}
