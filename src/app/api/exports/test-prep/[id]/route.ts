import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { checkResourceLimit } from "@/lib/entitlement-service";

function safeErrorInfo(error: unknown) {
  return {
    name: error instanceof Error ? error.name : "UnknownError",
    message: error instanceof Error ? error.message : String(error),
  };
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    if (!id || !UUID_REGEX.test(id)) {
      return new NextResponse("Identificador de exportación no válido.", {
        status: 400,
        headers: { "Cache-Control": "no-store" },
      });
    }

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return new NextResponse(
        "Debes iniciar sesión para descargar este archivo.",
        {
          status: 401,
          headers: { "Cache-Control": "no-store" },
        }
      );
    }

    // Server-side export limit check for Free tier
    const limitCheck = await checkResourceLimit(user.id, "exports");
    if (!limitCheck.allowed) {
      return new NextResponse(
        limitCheck.message || "Alcanzaste el límite de exportaciones del plan Gratis.",
        {
          status: 403,
          headers: { "Cache-Control": "no-store" },
        }
      );
    }

    const { data: exportRow, error } = await supabase
      .from("test_prep_exports")
      .select("id, user_id, storage_bucket, storage_path, status, deleted_at")
      .eq("id", id)
      .eq("user_id", user.id)
      .is("deleted_at", null)
      .single();

    if (error || !exportRow) {
      return new NextResponse("Exportación no encontrada.", {
        status: 404,
        headers: { "Cache-Control": "no-store" },
      });
    }

    if (exportRow.status !== "ready") {
      return new NextResponse("Este archivo no está disponible todavía.", {
        status: 409,
        headers: { "Cache-Control": "no-store" },
      });
    }

    const { data: signedData, error: signError } = await supabase.storage
      .from(exportRow.storage_bucket as string)
      .createSignedUrl(exportRow.storage_path as string, 60);

    if (signError || !signedData?.signedUrl) {
      console.error("[TEST_PREP_DOWNLOAD_SIGN_FAILED]", safeErrorInfo(signError));
      return new NextResponse(
        "No se pudo generar el enlace de descarga. Intenta nuevamente.",
        {
          status: 500,
          headers: { "Cache-Control": "no-store" },
        }
      );
    }

    // Record export usage event server-side
    const serviceClient = createServiceClient();
    await serviceClient.from("ai_usage_events").insert({
      user_id: user.id,
      operation: "export_document",
      task_class: "test_prep",
      model_tier: "basic",
      requested_tier: "basic",
      applied_tier: "basic",
      task_weight: 1,
      was_degraded: false,
      was_blocked: false,
    });

    return NextResponse.redirect(signedData.signedUrl);
  } catch (err) {
    console.error("[TEST_PREP_DOWNLOAD_ERROR]", safeErrorInfo(err));
    return new NextResponse(
      "No se pudo procesar la descarga. Intenta nuevamente.",
      {
        status: 500,
        headers: { "Cache-Control": "no-store" },
      }
    );
  }
}
