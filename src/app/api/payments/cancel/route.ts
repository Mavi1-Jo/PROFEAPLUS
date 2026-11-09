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
      .select("user_id, mp_status, mp_plan, mp_external_reference")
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

    // Idempotent early return if already cancelled locally
    if (subscriptionRow.mp_status === "cancelled") {
      return NextResponse.json({ success: true, result: { alreadyCancelled: true } });
    }

    // 3. Execute remote MercadoPago cancellation FIRST (with convergence handling if already cancelled remotely)
    let mpResponse: { last_modified?: string | number; next_payment_date?: string | number; status?: string } | undefined;
    try {
      mpResponse = await preapproval.update({
        id: preapprovalId,
        body: {
          status: "cancelled",
        },
      });
    } catch (mpError: unknown) {
      // Remote call failed. If remote preapproval is ALREADY cancelled (e.g. earlier retry where local write failed),
      // verify remote state and proceed to converge local state.
      try {
        const currentRemote = await preapproval.get({ id: preapprovalId });
        if (currentRemote && currentRemote.status === "cancelled") {
          console.info("[MP Cancel] Preapproval ya estaba cancelado remotamente; convergiendo estado local.");
          mpResponse = currentRemote;
        } else {
          throw mpError;
        }
      } catch {
        throw mpError;
      }
    }

    // 4. Execute single local atomic RPC to synchronize subscription, profile, and entitlement
    const { data: syncResult, error: syncError } = await supabase.rpc(
      "sync_mp_subscription_to_entitlements",
      {
        p_user_id: user.id,
        p_mp_preapproval_id: preapprovalId,
        p_mp_external_reference: subscriptionRow.mp_external_reference,
        p_mp_status: "cancelled",
        p_mp_plan: subscriptionRow.mp_plan || "profeaplus",
        p_provider_updated_at: mpResponse?.last_modified ? new Date(mpResponse.last_modified).toISOString() : new Date().toISOString(),
        p_current_period_end: mpResponse?.next_payment_date ? new Date(mpResponse.next_payment_date).toISOString() : null,
        p_metadata: {
          cancelled_by: user.id,
          cancelled_at: new Date().toISOString(),
        },
      }
    );

    if (syncError) {
      console.error("[MP Cancel] Error en RPC sync_mp_subscription_to_entitlements:", safeErrorInfo(syncError));
      return NextResponse.json({ error: "Error sincronizando cancelación local" }, { status: 500 });
    }

    console.info("[MP Cancel] Suscripción cancelada y sincronizada atómicamente.");

    return NextResponse.json({ success: true, result: syncResult });
  } catch (error: unknown) {
    console.error("Error al cancelar suscripción:", safeErrorInfo(error));
    return NextResponse.json({ error: "Error al cancelar." }, { status: 500 });
  }
}
