import { NextResponse } from "next/server";
import { mpClient } from "@/lib/mercadopago";
import { createClient } from "@/lib/supabase/server";
import { PLANS } from "@/lib/plans";
import { PreApproval } from "mercadopago";
import { isMercadoPagoConfiguredForStaging, assertMercadoPagoNotProduction } from "@/lib/mercadopago/config";

export async function POST(_req: Request) {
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

    // We do NOT modify local subscription table in STAGING yet, 
    // to avoid polluting production DB with sandbox data.
    console.info(`[MP Checkout STAGING] preapproval_id guardado en memoria: ${result.id} para usuario ${user.id}`);

    return NextResponse.json({ url: result.init_point });
  } catch (error: unknown) {
    console.error("Error al crear checkout MercadoPago STAGING:", error);
    return NextResponse.json({ error: "Error al iniciar el pago en STAGING." }, { status: 500 });
  }
}
