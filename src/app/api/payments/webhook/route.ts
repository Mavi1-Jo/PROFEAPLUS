import { NextResponse } from "next/server";
import { mpClient } from "@/lib/mercadopago";
import { PreApproval } from "mercadopago";
import { createServiceClient } from "@/lib/supabase/service";

/**
 * Webhook IPN de MercadoPago.
 * MercadoPago envía notificaciones POST con:
 *   ?type=preapproval&data.id=<preapproval_id>
 */
export async function POST(req: Request) {
  try {
    const url = new URL(req.url);
    const type = url.searchParams.get("type") || url.searchParams.get("topic");
    const dataId = url.searchParams.get("data.id") || url.searchParams.get("id");

    // También puede venir en el body
    let body: { type?: string; data?: { id?: string } } = {};
    try {
      body = await req.json();
    } catch {
      // body puede estar vacío en algunos casos
    }

    const notificationType = type || body.type;
    const preapprovalId = dataId || body.data?.id;

    if (!notificationType || !preapprovalId) {
      return NextResponse.json({ received: true });
    }

    // Solo procesamos notificaciones de suscripción
    if (notificationType !== "preapproval" && notificationType !== "subscription_preapproval") {
      console.log(`[MP Webhook] Tipo ignorado: ${notificationType}`);
      return NextResponse.json({ received: true });
    }

    // Consultar el estado actual de la suscripción
    const preapproval = new PreApproval(mpClient);
    const subscription = await preapproval.get({ id: preapprovalId });

    const externalRef = subscription.external_reference || "";
    const [userId, plan] = externalRef.split("__");

    if (!userId || !plan) {
      console.error(`[MP Webhook] external_reference inválido: ${externalRef}`);
      return NextResponse.json({ error: "Referencia inválida" }, { status: 400 });
    }

    const supabase = createServiceClient();

    switch (subscription.status) {
      case "authorized":
        // Suscripción activa → actualizar plan
        await supabase
          .from("profiles")
          .update({ plan })
          .eq("user_id", userId);
        console.log(`[MP Webhook] ✅ Usuario ${userId} actualizado a plan ${plan}`);
        break;

      case "cancelled":
      case "paused":
        // Suscripción cancelada o pausada → revertir a free
        await supabase
          .from("profiles")
          .update({ plan: "free" })
          .eq("user_id", userId);
        console.log(`[MP Webhook] ⚠️ Usuario ${userId} revertido a plan free (status: ${subscription.status})`);
        break;

      default:
        console.log(`[MP Webhook] Estado no manejado: ${subscription.status} para usuario ${userId}`);
    }

    return NextResponse.json({ received: true });
  } catch (error: unknown) {
    console.error("[MP Webhook] Error procesando notificación:", error);
    return NextResponse.json({ error: "Error interno" }, { status: 500 });
  }
}
