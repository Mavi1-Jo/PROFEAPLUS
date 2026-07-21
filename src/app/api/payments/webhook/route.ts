import { NextResponse } from "next/server";
import { mpClient } from "@/lib/mercadopago";
import { PreApproval } from "mercadopago";
import { createServiceClient } from "@/lib/supabase/service";
import { verifyMercadoPagoWebhookSignature } from "@/lib/mercadopago-webhook";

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

    if (!subscription.id || subscription.id !== preapprovalId) {
      console.warn(`[MP Webhook] 🔒 SECURITY REJECT: Resource ID mismatch (solicitado: ${preapprovalId}, recibido: ${subscription.id})`);
      return NextResponse.json({ received: true });
    }

    const externalRef = subscription.external_reference || "";
    const [userId, plan] = externalRef.split("__");

    if (!userId || !plan) {
      console.error(`[MP Webhook] external_reference inválido: ${externalRef}`);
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
      console.error(`[MP Webhook] 🔒 SECURITY REJECT: No existe binding local para preapproval_id ${preapprovalId}`);
      return NextResponse.json({ error: "Suscripción local no encontrada" }, { status: 400 });
    }

    // 5. Ownership verification
    if (localSub.user_id !== userId) {
      console.error(`[MP Webhook] 🔒 SECURITY REJECT: user_id no coincide (local: ${localSub.user_id}, payload: ${userId})`);
      return NextResponse.json({ error: "Propiedad inválida" }, { status: 400 });
    }
    if (localSub.mp_external_reference !== externalRef) {
      console.error(`[MP Webhook] 🔒 SECURITY REJECT: external_reference no coincide`);
      return NextResponse.json({ error: "Referencia inválida" }, { status: 400 });
    }
    if (localSub.mp_plan !== plan) {
      console.error(`[MP Webhook] 🔒 SECURITY REJECT: plan no coincide`);
      return NextResponse.json({ error: "Plan inválido" }, { status: 400 });
    }

    // 6. Ejecutar RPC atómico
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
      console.error(`[MP Webhook] Error en RPC sync_mp_subscription_to_entitlements para ${userId}:`, syncError);
      return NextResponse.json({ error: "Error sincronizando pagos" }, { status: 500 });
    }

    if (syncResult?.stale) {
      console.info(`[MP Webhook] Evento ignorado (stale) para ${userId}`);
    } else if (syncResult?.idempotent) {
      console.info(`[MP Webhook] Evento idempotente para ${userId} (status: ${syncResult.final_status})`);
    } else {
      console.info(`[MP Webhook] ✅ Usuario ${userId} sincronizado atómicamente a estado ${syncResult?.final_status}`);
    }

    return NextResponse.json({ received: true });
  } catch (error: unknown) {
    console.error("[MP Webhook] Error procesando notificación:", error);
    return NextResponse.json({ error: "Error interno" }, { status: 500 });
  }
}
