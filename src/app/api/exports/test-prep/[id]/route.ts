import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { safeErrorInfo } from "@/lib/ai/user-facing-error";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  let reservationId: string | null = null;
  const serviceClient = createServiceClient();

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

    // P2-14: Atomic quota reservation (Free tier limit = 5 / month)
    if (typeof serviceClient.rpc === "function") {
      const { data: reservationData, error: reserveErr } = await serviceClient.rpc(
        "profea_reserve_export_quota",
        {
          p_user_id: user.id,
          p_resource_type: "test_prep",
        }
      );

      // Un fallo de la reserva no es un límite alcanzado.
      if (reserveErr) {
        console.error("[EXPORT_QUOTA_RESERVE_FAILED]", safeErrorInfo(reserveErr));
        return new NextResponse("No se pudo generar el archivo. Intenta nuevamente.", {
          status: 500,
          headers: { "Cache-Control": "no-store" },
        });
      }

      if (!reservationData?.allowed) {
        return new NextResponse(
          reservationData?.message || "Alcanzaste el límite de exportaciones del plan Gratis.",
          {
            status: 403,
            headers: { "Cache-Control": "no-store" },
          }
        );
      }
      reservationId = reservationData.reservation_id;
    }

    const { data: signedData, error: signError } = await supabase.storage
      .from(exportRow.storage_bucket as string)
      .createSignedUrl(exportRow.storage_path as string, 60);

    if (signError || !signedData?.signedUrl) {
      if (reservationId && typeof serviceClient.rpc === "function") {
        await serviceClient.rpc("profea_release_export_quota", {
          p_reservation_id: reservationId,
        });
      }
      console.error("[TEST_PREP_DOWNLOAD_SIGN_FAILED]", safeErrorInfo(signError));
      return new NextResponse(
        "No se pudo generar el enlace de descarga. Intenta nuevamente.",
        {
          status: 500,
          headers: { "Cache-Control": "no-store" },
        }
      );
    }

    // Complete reservation
    if (reservationId && typeof serviceClient.rpc === "function") {
      await serviceClient.rpc("profea_complete_export_quota", {
        p_reservation_id: reservationId,
      });
    }

    return NextResponse.redirect(signedData.signedUrl);
  } catch (err) {
    if (reservationId && typeof serviceClient.rpc === "function") {
      try {
        await serviceClient.rpc("profea_release_export_quota", {
          p_reservation_id: reservationId,
        });
      } catch (relErr) {
        console.error("[TEST_PREP_RELEASE_FAILED]", safeErrorInfo(relErr));
      }
    }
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
