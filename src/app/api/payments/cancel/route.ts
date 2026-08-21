import { NextResponse } from "next/server";
import { getMercadoPagoClient } from "@/lib/mercadopago";
import { createClient } from "@/lib/supabase/server";
import { PreApproval } from "mercadopago";
import { safeErrorInfo } from "@/lib/ai/user-facing-error";

export async function POST(req: Request) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    }

    const { preapprovalId } = await req.json();

    if (!preapprovalId) {
      return NextResponse.json({ error: "ID de suscripción requerido" }, { status: 400 });
    }

    // 1. Verificar propiedad de la suscripción antes de llamar a MercadoPago
    const { data: subscriptionRow, error: subError } = await supabase
      .from("subscriptions")
      .select("user_id, mp_status")
      .eq("mp_preapproval_id", preapprovalId)
      .single();

    if (subError || !subscriptionRow) {
      console.error("[MP Cancel] Suscripción no encontrada en DB");
      return NextResponse.json({ error: "Suscripción no encontrada." }, { status: 404 });
    }

    if (subscriptionRow.user_id !== user.id) {
      console.warn("[MP Cancel] Intento de cancelación no autorizado");
      return NextResponse.json({ error: "No autorizado para esta suscripción." }, { status: 403 });
    }

    // 2. Validate environment & construct guarded MercadoPago client
    const client = getMercadoPagoClient();
    const preapproval = new PreApproval(client);

    await preapproval.update({
      id: preapprovalId,
      body: {
        status: "cancelled",
      },
    });

    // 3. Actualizar estado local
    await supabase
      .from("subscriptions")
      .update({ 
        mp_status: "cancelled",
        mp_last_event_at: new Date().toISOString()
      })
      .eq("mp_preapproval_id", preapprovalId);

    // 4. Revertir plan a free (fuente efectiva para gating)
    await supabase
      .from("profiles")
      .update({ plan: "free" })
      .eq("user_id", user.id);

    console.info("[MP Cancel] Suscripción cancelada correctamente.");

    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    console.error("Error al cancelar suscripción:", safeErrorInfo(error));
    return NextResponse.json({ error: "Error al cancelar." }, { status: 500 });
  }
}
