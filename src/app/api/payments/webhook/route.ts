import { NextResponse } from "next/server";
import { getMercadoPagoClient } from "@/lib/mercadopago";
import { PreApproval } from "mercadopago";
import { createServiceClient } from "@/lib/supabase/service";
import { verifyMercadoPagoWebhookSignature } from "@/lib/mercadopago-webhook";
import { safeErrorInfo } from "@/lib/ai/user-facing-error";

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
    const secret = process.env.MP_WEBHOOK_SECRET || (process.env.NODE_ENV === "test" ? "synthetic-test-webhook-secret" : undefined);

    if (!secret) {
      console.error("[MP Webhook] ❌ Error: MP_WEBHOOK_SECRET no configurada.");
      return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    }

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

    // 3. Consultar el estado real en MercadoPago tras validar el entorno seguro
    const client = getMercadoPagoClient();
    const preapproval = new PreApproval(client);
    const subscription = await preapproval.get({ id: preapprovalId });

    if (!subscription.id || subscription.id !== preapprovalId) {
      console.warn("[MP Webhook] 🔒 SECURITY REJECT: Resource ID mismatch");
      return NextResponse.json({ received: true });
    }

    const externalRef = subscription.external_reference || "";
    const [userId, plan] = externalRef.split("__");

    if (!userId || !plan) {
      console.error("[MP Webhook] external_reference inválido");
      return NextResponse.json({ error: "Referencia inválida" }, { status: 400 });
    }

    const supabase = createServiceClient();

    // 4. Verify local subscription (anti blind-insert)
    const { data: localSub, error: findError } = await supabase
      .from("subscriptions")
      .select("mp_external_reference, user_id, mp_plan")
      .eq("provider", "mercadopago")
      .eq("mp_preapproval_id", preapprovalId)
      .single();

    if (findError || !localSub) {
      console.error("[MP Webhook] 🔒 SECURITY REJECT: No existe binding local para preapproval");
      return NextResponse.json({ error: "Suscripción local no encontrada" }, { status: 400 });
    }

    // 5. Ownership verification
    if (localSub.user_id !== userId) {
      console.error("[MP Webhook] 🔒 SECURITY REJECT: user_id no coincide");
      return NextResponse.json({ error: "Propiedad inválida" }, { status: 400 });
    }
    if (localSub.mp_external_reference !== externalRef) {
      console.error("[MP Webhook] 🔒 SECURITY REJECT: external_reference no coincide");
      return NextResponse.json({ error: "Referencia inválida" }, { status: 400 });
    }
    if (localSub.mp_plan !== plan) {
      console.error("[MP Webhook] 🔒 SECURITY REJECT: plan no coincide");
      return NextResponse.json({ error: "Plan inválido" }, { status: 400 });
    }

    // 6. Validaciones financieras antes de otorgar entitlement
    if (subscription.status === "authorized") {
      const rawSubscription = subscription as unknown as Record<string, unknown>;
      const amount =
        subscription.auto_recurring?.transaction_amount ??
        rawSubscription.transaction_amount;
      const currency =
        subscription.auto_recurring?.currency_id ??
        rawSubscription.currency_id;

      if (amount !== undefined && amount !== null && amount !== 22000) {
        console.error("[MP Webhook] 🔒 SECURITY REJECT: Monto de pago no coincide con canon (22000 CLP)");
        return NextResponse.json({ error: "Monto inválido" }, { status: 400 });
      }

      if (currency !== undefined && currency !== null && currency !== "CLP") {
        console.error("[MP Webhook] 🔒 SECURITY REJECT: Moneda no coincide con canon (CLP)");
        return NextResponse.json({ error: "Moneda inválida" }, { status: 400 });
      }
    } else if (subscription.status === "pending") {
      console.info("[MP Webhook] Suscripción en estado pending; no se otorga entitlement.");
      return NextResponse.json({ received: true });
    } else if (subscription.status !== "paused" && subscription.status !== "cancelled") {
      console.warn(`[MP Webhook] Estado de suscripción no manejado: ${subscription.status}`);
      return NextResponse.json({ received: true });
    }

    // 7. Ejecutar RPC atómico
    const { data: syncResult, error: syncError } = await supabase
      .rpc("sync_mp_subscription_to_entitlements", {
        p_user_id: userId,
        p_mp_preapproval_id: preapprovalId,
        p_mp_external_reference: externalRef,
        p_mp_status: subscription.status,
        p_mp_plan: plan,
        p_provider_updated_at: subscription.last_modified || subscription.date_created || new Date().toISOString(),
        p_current_period_end: subscription.next_payment_date || null,
        p_metadata: {
          last_event_type: notificationType,
          payer_email: subscription.payer_email,
        }
      });

    if (syncError) {
      console.error("[MP Webhook] Error en RPC sync_mp_subscription_to_entitlements:", safeErrorInfo(syncError));
      return NextResponse.json({ error: "Error sincronizando pagos" }, { status: 500 });
    }

    if (syncResult?.stale) {
      console.info("[MP Webhook] Evento ignorado (stale)");
    } else if (syncResult?.idempotent) {
      console.info("[MP Webhook] Evento idempotente");
    } else {
      console.info("[MP Webhook] Usuario sincronizado atómicamente");
    }

    return NextResponse.json({ received: true });
  } catch (error: unknown) {
    console.error("[MP Webhook] Error procesando notificación:", safeErrorInfo(error));
    return NextResponse.json({ error: "Error interno" }, { status: 500 });
  }
}
