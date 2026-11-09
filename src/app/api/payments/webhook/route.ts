import { NextResponse } from "next/server";
import { getMercadoPagoClient } from "@/lib/mercadopago";
import { PreApproval, Payment, Invoice } from "mercadopago";
import { createServiceClient } from "@/lib/supabase/service";
import { verifyMercadoPagoWebhookSignature } from "@/lib/mercadopago-webhook";
import { CANONICAL_MP_PLAN_AMOUNT, CANONICAL_MP_PLAN_CURRENCY } from "@/lib/plans";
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
    let body: { type?: string; topic?: string; data?: { id?: string } } = {};
    try {
      body = await req.json();
    } catch {
      // body puede estar vacío
    }

    const notificationType = type || body.type || body.topic;
    const resourceId = dataId || body.data?.id;

    if (!notificationType || !resourceId) {
      return NextResponse.json({ received: true });
    }

    const client = getMercadoPagoClient();
    const supabase = createServiceClient();

    // =========================================================================
    // CASO A: subscription_authorized_payment (Autorización / Cobro recurrente)
    // =========================================================================
    if (notificationType === "subscription_authorized_payment") {
      const invoiceClient = new Invoice(client);
      const invoice = await invoiceClient.get({ id: resourceId });

      if (!invoice.id || invoice.id !== resourceId) {
        console.warn("[MP Webhook] 🔒 SECURITY REJECT: Resource ID mismatch on invoice");
        return NextResponse.json({ received: true });
      }

      if (!invoice.preapproval_id) {
        console.warn("[MP Webhook] 🔒 SECURITY REJECT: Invoice missing preapproval_id");
        return NextResponse.json({ received: true });
      }

      // Validar pago anidado
      const nestedPayment = invoice.payment;
      if (!nestedPayment || !nestedPayment.id) {
        console.info("[MP Webhook] Invoice no contiene pago anidado; sin efecto de entitlement.");
        return NextResponse.json({ received: true });
      }

      if (nestedPayment.status !== "approved") {
        console.info(`[MP Webhook] Pago recurrente no aprobado (${nestedPayment.status}); sin efecto de entitlement.`);
        return NextResponse.json({ received: true });
      }

      // Validaciones financieras canónicas
      const amount = invoice.transaction_amount;
      const currency = invoice.currency_id;

      if (amount !== undefined && amount !== null && amount !== CANONICAL_MP_PLAN_AMOUNT) {
        console.error("[MP Webhook] 🔒 SECURITY REJECT: Monto de pago no coincide con canon (22000 CLP)");
        return NextResponse.json({ error: "Monto inválido" }, { status: 400 });
      }

      if (currency !== undefined && currency !== null && currency !== "CLP") {
        console.error("[MP Webhook] 🔒 SECURITY REJECT: Moneda no coincide con canon (CLP)");
        return NextResponse.json({ error: "Moneda inválida" }, { status: 400 });
      }

      // Binding local de la suscripción
      const { data: localSub, error: findError } = await supabase
        .from("subscriptions")
        .select("id, user_id, mp_external_reference, mp_plan")
        .eq("provider", "mercadopago")
        .eq("mp_preapproval_id", invoice.preapproval_id)
        .single();

      if (findError || !localSub) {
        console.error("[MP Webhook] 🔒 SECURITY REJECT: No existe binding local para preapproval");
        return NextResponse.json({ error: "Suscripción local no encontrada" }, { status: 400 });
      }

      // Ejecutar RPC atómico con ledger de eventos de pago idempotente
      const { data: applyResult, error: applyError } = await supabase
        .rpc("apply_verified_mp_payment_entitlement", {
          p_mp_preapproval_id: invoice.preapproval_id,
          p_provider_payment_id: String(nestedPayment.id),
          p_provider_authorized_payment_id: String(invoice.id),
          p_transaction_amount: amount ?? CANONICAL_MP_PLAN_AMOUNT,
          p_currency_id: currency ?? CANONICAL_MP_PLAN_CURRENCY,
          p_provider_status: nestedPayment.status,
          p_provider_paid_at: invoice.debit_date || invoice.last_modified || invoice.date_created || new Date().toISOString(),
          p_current_period_end: null,
          p_metadata: {
            topic: notificationType,
            authorized_payment_id: invoice.id,
            payment_id: nestedPayment.id,
            status_detail: nestedPayment.status_detail,
          },
        });

      if (applyError) {
        console.error("[MP Webhook] Error en RPC apply_verified_mp_payment_entitlement:", safeErrorInfo(applyError));
        return NextResponse.json({ error: "Error sincronizando pagos" }, { status: 500 });
      }

      if (applyResult?.duplicate) {
        console.info("[MP Webhook] Evento de pago duplicado procesado idempotentemente");
      } else {
        console.info("[MP Webhook] Pago recurrente verificado y aplicado atómicamente");
      }

      return NextResponse.json({ received: true });
    }

    // =========================================================================
    // CASO B: payment (Transacción directa o concurrente de cobro)
    // =========================================================================
    if (notificationType === "payment") {
      const paymentClient = new Payment(client);
      const payment = await paymentClient.get({ id: resourceId });

      if (!payment.id || String(payment.id) !== String(resourceId)) {
        console.warn("[MP Webhook] 🔒 SECURITY REJECT: Resource ID mismatch on payment");
        return NextResponse.json({ received: true });
      }

      if (payment.status !== "approved") {
        console.info(`[MP Webhook] Pago directo no aprobado (${payment.status}); sin efecto de entitlement.`);
        return NextResponse.json({ received: true });
      }

      const amount = payment.transaction_amount;
      const currency = payment.currency_id;

      if (amount !== undefined && amount !== null && amount !== CANONICAL_MP_PLAN_AMOUNT) {
        console.error("[MP Webhook] 🔒 SECURITY REJECT: Monto no coincide con canon (22000 CLP)");
        return NextResponse.json({ error: "Monto inválido" }, { status: 400 });
      }

      if (currency !== undefined && currency !== null && currency !== "CLP") {
        console.error("[MP Webhook] 🔒 SECURITY REJECT: Moneda no coincide con canon (CLP)");
        return NextResponse.json({ error: "Moneda inválida" }, { status: 400 });
      }

      // Binding seguro a suscripción local vía external_reference
      const externalRef = payment.external_reference;
      if (!externalRef) {
        console.warn("[MP Webhook] Pago sin external_reference; no se puede enlazar a suscripción.");
        return NextResponse.json({ received: true });
      }

      const { data: localSub, error: findError } = await supabase
        .from("subscriptions")
        .select("id, user_id, mp_preapproval_id, mp_external_reference, mp_plan")
        .eq("provider", "mercadopago")
        .eq("mp_external_reference", externalRef)
        .single();

      if (findError || !localSub || !localSub.mp_preapproval_id) {
        console.warn("[MP Webhook] No existe suscripción local unívoca para pago; sin efecto de entitlement.");
        return NextResponse.json({ received: true });
      }

      const { data: applyResult, error: applyError } = await supabase
        .rpc("apply_verified_mp_payment_entitlement", {
          p_mp_preapproval_id: localSub.mp_preapproval_id,
          p_provider_payment_id: String(payment.id),
          p_provider_authorized_payment_id: null,
          p_transaction_amount: amount ?? CANONICAL_MP_PLAN_AMOUNT,
          p_currency_id: currency ?? CANONICAL_MP_PLAN_CURRENCY,
          p_provider_status: payment.status,
          p_provider_paid_at: payment.date_approved || payment.date_created || new Date().toISOString(),
          p_current_period_end: null,
          p_metadata: {
            topic: notificationType,
            payment_id: payment.id,
            status_detail: payment.status_detail,
          },
        });

      if (applyError) {
        console.error("[MP Webhook] Error en RPC apply_verified_mp_payment_entitlement:", safeErrorInfo(applyError));
        return NextResponse.json({ error: "Error sincronizando pagos" }, { status: 500 });
      }

      if (applyResult?.duplicate) {
        console.info("[MP Webhook] Evento de pago duplicado procesado idempotentemente");
      } else {
        console.info("[MP Webhook] Pago verificado y aplicado atómicamente");
      }

      return NextResponse.json({ received: true });
    }

    // =========================================================================
    // CASO C: subscription_preapproval / preapproval (Lifecycle de suscripción)
    // =========================================================================
    if (notificationType === "preapproval" || notificationType === "subscription_preapproval") {
      const preapproval = new PreApproval(client);
      const subscription = await preapproval.get({ id: resourceId });

      if (!subscription.id || subscription.id !== resourceId) {
        console.warn("[MP Webhook] 🔒 SECURITY REJECT: Resource ID mismatch");
        return NextResponse.json({ received: true });
      }

      const externalRef = subscription.external_reference || "";
      const [userId, plan] = externalRef.split("__");

      if (!userId || !plan) {
        console.error("[MP Webhook] external_reference inválido");
        return NextResponse.json({ error: "Referencia inválida" }, { status: 400 });
      }

      const { data: localSub, error: findError } = await supabase
        .from("subscriptions")
        .select("id, mp_external_reference, user_id, mp_plan, mp_status, mp_last_event_at")
        .eq("provider", "mercadopago")
        .eq("mp_preapproval_id", resourceId)
        .single();

      if (findError || !localSub) {
        console.error("[MP Webhook] 🔒 SECURITY REJECT: No existe binding local para preapproval");
        return NextResponse.json({ error: "Suscripción local no encontrada" }, { status: 400 });
      }

      // Ownership verification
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

      // Lifecycle update:
      // PREAPPROVAL AUTHORIZATION IS NOT PAYMENT SUCCESS!
      // Authorized state updates subscription lifecycle but NEVER directly grants paid entitlement.
      if (subscription.status === "authorized") {
        const eventTimestamp = subscription.last_modified || subscription.date_created || new Date().toISOString();

        // P2-16 Stale event & reactivation guards:
        // 1. A cancelled subscription cannot be reactivated by a preapproval authorized event
        if (localSub.mp_status === "cancelled") {
          console.warn("[MP Webhook] Evento authorized ignorado: suscripción cancelada no puede reactivarse por evento de preapproval.");
          return NextResponse.json({ received: true });
        }

        // 2. An event with older timestamp cannot regress lifecycle state
        if (localSub.mp_last_event_at && new Date(eventTimestamp) < new Date(localSub.mp_last_event_at)) {
          console.warn("[MP Webhook] Evento authorized descartado: timestamp anterior al último evento registrado.");
          return NextResponse.json({ received: true });
        }

        await supabase
          .from("subscriptions")
          .update({
            mp_status: "authorized",
            mp_last_event_at: eventTimestamp,
            updated_at: new Date().toISOString(),
          })
          .eq("id", localSub.id);

        console.info("[MP Webhook] Suscripción autorizada (lifecycle actualizado; entitlement requiere pago verificado).");
        return NextResponse.json({ received: true });
      }

      // Revocación / Pausa en caso de cancelación o pausa
      if (subscription.status === "paused" || subscription.status === "cancelled") {
        const { error: syncError } = await supabase
          .rpc("sync_mp_subscription_to_entitlements", {
            p_user_id: userId,
            p_mp_preapproval_id: resourceId,
            p_mp_external_reference: externalRef,
            p_mp_status: subscription.status,
            p_mp_plan: plan,
            p_provider_updated_at: subscription.last_modified || subscription.date_created || new Date().toISOString(),
            p_current_period_end: null,
            p_metadata: {
              last_event_type: notificationType,
              payer_email: subscription.payer_email,
            },
          });

        if (syncError) {
          console.error("[MP Webhook] Error en RPC sync_mp_subscription_to_entitlements:", safeErrorInfo(syncError));
          return NextResponse.json({ error: "Error sincronizando pagos" }, { status: 500 });
        }

        console.info(`[MP Webhook] Estado ${subscription.status} sincronizado en entitlement.`);
        return NextResponse.json({ received: true });
      }

      console.warn(`[MP Webhook] Estado de preapproval no manejado: ${subscription.status}`);
      return NextResponse.json({ received: true });
    }

    console.log(`[MP Webhook] Tipo ignorado: ${notificationType}`);
    return NextResponse.json({ received: true });
  } catch (error: unknown) {
    console.error("[MP Webhook] Error procesando notificación:", safeErrorInfo(error));
    return NextResponse.json({ error: "Error interno" }, { status: 500 });
  }
}
