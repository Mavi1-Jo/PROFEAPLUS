import { NextResponse } from "next/server";
import { mpClient } from "@/lib/mercadopago";
import { Payment, PreApproval } from "mercadopago";
import { createServiceClient } from "@/lib/supabase/service";
import { verifyMercadoPagoWebhookSignature } from "@/lib/mercadopago-webhook";
import { CreditError } from "@/lib/credits";
import {
  isCreditRechargeMetadata,
  extractRechargeMetadata,
  applyApprovedCreditRechargePayment,
} from "@/lib/ai-credit-recharges";

/**
 * Webhook IPN de MercadoPago.
 */
export async function POST(req: Request) {
  try {
    const signatureHeader = req.headers.get("x-signature");
    const requestId = req.headers.get("x-request-id");
    
    const url = new URL(req.url);
    const type = url.searchParams.get("type") || url.searchParams.get("topic");
    const dataId = url.searchParams.get("data.id") || url.searchParams.get("id");

    // 1. Verificar firma HMAC
    const secret = process.env.MP_WEBHOOK_SECRET;
    const isProduction = process.env.NODE_ENV === "production";

    if (!secret && isProduction) {
      console.error("[MP Webhook] ❌ Error: MP_WEBHOOK_SECRET no configurada en producción.");
      return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    }

    if (secret) {
      const verification = verifyMercadoPagoWebhookSignature({
        signatureHeader,
        requestId,
        dataId,
        secret,
      });

      if (!verification.ok) {
        console.warn(`[MP Webhook] ⚠️ Firma inválida: ${verification.reason}`);
        return NextResponse.json({ error: "Firma inválida" }, { status: 401 });
      }
      console.info("[MP Webhook] ✅ Firma HMAC verificada.");
    } else {
      console.warn("[MP Webhook] ⚠️ Saltando verificación HMAC (MP_WEBHOOK_SECRET no configurada en desarrollo).");
    }

    // 2. Extraer IDs de notificación
    let body: { type?: string; data?: { id?: string } } = {};
    try {
      body = await req.json();
    } catch {
      // body puede estar vacío
    }

    const notificationType = type || body.type;
    const preapprovalId = dataId || body.data?.id;

    if (!notificationType || !preapprovalId) {
      return NextResponse.json({ received: true });
    }

    // Handle one-time payment events (AI Credits recharges via Preference API)
    if (notificationType === "payment") {
      console.log("[ai-credits-recharge] ignored legacy recharge payment (COMPLETION-00)");
      return NextResponse.json({ received: true });
    }

    // Solo procesamos notificaciones de suscripción
    if (notificationType !== "preapproval" && notificationType !== "subscription_preapproval") {
      console.log(`[MP Webhook] Tipo ignorado: ${notificationType}`);
      return NextResponse.json({ received: true });
    }

    // 3. Consultar el estado real en MercadoPago (No confiar solo en el body)
    const preapproval = new PreApproval(mpClient);
    const subscription = await preapproval.get({ id: preapprovalId });

    const externalRef = subscription.external_reference || "";
    const [userId, plan] = externalRef.split("__");

    if (!userId || !plan) {
      console.error(`[MP Webhook] external_reference inválido: ${externalRef}`);
      return NextResponse.json({ error: "Referencia inválida" }, { status: 400 });
    }

    const supabase = createServiceClient();

    // 4. Upsert en tabla subscriptions para tracking
    await supabase
      .from("subscriptions")
      .upsert({
        user_id: userId,
        provider: "mercadopago",
        mp_preapproval_id: preapprovalId,
        mp_status: subscription.status,
        mp_plan: plan,
        mp_external_reference: externalRef,
        mp_last_event_at: new Date().toISOString(),
        mp_metadata: {
          last_event_type: notificationType,
          payer_email: subscription.payer_email,
        }
      }, {
        onConflict: "mp_preapproval_id"
      });

    // 5. Sincronizar profiles.plan (fuente efectiva para gating)
    switch (subscription.status) {
      case "authorized":
        await supabase
          .from("profiles")
          .update({ plan })
          .eq("user_id", userId);
        console.log(`[MP Webhook] ✅ Usuario ${userId} actualizado a plan ${plan}`);
        break;

      case "cancelled":
      case "paused":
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
