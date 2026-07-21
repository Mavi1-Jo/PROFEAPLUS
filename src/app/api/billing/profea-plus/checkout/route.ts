import { NextResponse } from "next/server";
import { mpClient } from "@/lib/mercadopago";
import { createClient } from "@/lib/supabase/server";
import { PLANS } from "@/lib/plans";
import { PreApproval } from "mercadopago";
import { isMercadoPagoConfiguredForStaging, assertMercadoPagoNotProduction } from "@/lib/mercadopago/config";

export async function POST() {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    }

    // Security guards
    if (!isMercadoPagoConfiguredForStaging()) {
      return NextResponse.json({
        error: "MercadoPago STAGING no está configurado todavía."
      }, { status: 400 });
    }

    assertMercadoPagoNotProduction();

    const planInfo = PLANS["profeaplus"];
    const preapproval = new PreApproval(mpClient);

    const appUrl = process.env.APP_URL;
    if (!appUrl) {
      console.error("[MP_CHECKOUT_STAGING] APP_URL no configurada.");
      return NextResponse.json({ error: "Error de configuración." }, { status: 500 });
    }

    const externalReference = `${user.id}__profeaplus__staging`;

    // OPTION B: Subscription without associated plan (for STAGING compatibility)
    // Later we can migrate to Option A (preapproval_plan) if supported by sandbox.
    const result = await preapproval.create({
      body: {
        reason: `Profe A+ STAGING — Acceso Mensual`,
        auto_recurring: {
          frequency: 1,
          frequency_type: "months",
          transaction_amount: planInfo.price * 1000, // Approx to CLP for STAGING testing if needed, or keep logic simple
          currency_id: "CLP",
        },
        back_url: `${appUrl}/app/billing?mp_status=returned`,
        external_reference: externalReference,
        payer_email: user.email,
        status: "pending"
      },
    });

    // We MUST modify local subscription table in STAGING before redirecting.
    // Bind checkout to user to avoid blind inserts in webhook.
    const { error: bindingError } = await supabase
      .from("subscriptions")
      .upsert({
        user_id: user.id,
        provider: "mercadopago",
        mp_preapproval_id: result.id,
        mp_external_reference: externalReference,
        mp_plan: "profeaplus",
        mp_status: "pending", // Initial state
        mp_last_event_at: result.date_created || new Date().toISOString(),
        current_period_end: result.next_payment_date || null,
        mp_metadata: {
          payer_email: user.email,
        }
      }, {
        onConflict: "mp_preapproval_id"
      });

    if (bindingError) {
      console.error(`[MP Checkout STAGING] Error persistiendo binding local para ${user.id}:`, bindingError);

      // Intentar cancelar el preapproval para evitar orfandad
      try {
        await preapproval.update({
          id: result.id!,
          body: { status: "cancelled" }
        });
        console.info(`[MP Checkout STAGING] Preapproval ${result.id} cancelado correctamente tras fallo de binding.`);
      } catch (cancelError) {
        console.error(`[MP Checkout STAGING] ORPHANED_MP_PREAPPROVAL: No se pudo cancelar el preapproval ${result.id}:`, cancelError);
      }

      return NextResponse.json({ error: "No se pudo iniciar el proceso de pago seguro." }, { status: 500 });
    }

    console.info(`[MP Checkout STAGING] Binding local exitoso para preapproval_id: ${result.id} (usuario ${user.id})`);

    return NextResponse.json({ url: result.init_point });
  } catch (error: unknown) {
    console.error("Error al crear checkout MercadoPago STAGING:", error);
    return NextResponse.json({ error: "Error al iniciar el pago en STAGING." }, { status: 500 });
  }
}
