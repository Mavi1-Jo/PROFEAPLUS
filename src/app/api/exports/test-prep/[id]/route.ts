import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

function safeErrorInfo(error: unknown) {
  return {
    name: error instanceof Error ? error.name : "UnknownError",
    message: error instanceof Error ? error.message : String(error),
  };
}

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return new NextResponse(
        "Debes iniciar sesión para descargar este archivo.",
        { status: 401 }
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
      return new NextResponse("Exportación no encontrada.", { status: 404 });
    }

    if (exportRow.status !== "ready") {
      return new NextResponse("Este archivo no está disponible todavía.", {
        status: 409,
      });
    }

    const { data: signedData, error: signError } = await supabase.storage
      .from(exportRow.storage_bucket as string)
      .createSignedUrl(exportRow.storage_path as string, 60);

    if (signError || !signedData?.signedUrl) {
      console.error("[TEST_PREP_DOWNLOAD_SIGN_FAILED]", safeErrorInfo(signError));
      return new NextResponse(
        "No se pudo generar el enlace de descarga. Intenta nuevamente.",
        { status: 500 }
      );
    }

    return NextResponse.redirect(signedData.signedUrl);
  } catch (err) {
    console.error("[TEST_PREP_DOWNLOAD_ERROR]", safeErrorInfo(err));
    return new NextResponse(
      "No se pudo procesar la descarga. Intenta nuevamente.",
      { status: 500 }
    );
  }
}
