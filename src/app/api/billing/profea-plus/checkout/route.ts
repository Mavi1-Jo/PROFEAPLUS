import { NextRequest, NextResponse } from "next/server";
import { getMercadoPagoClient } from "@/lib/mercadopago";
import { createClient } from "@/lib/supabase/server";
import { PLANS, CANONICAL_PRICING_POLICY } from "@/lib/plans";
import { PreApproval } from "mercadopago";
import { safeErrorInfo } from "@/lib/ai/user-facing-error";
import {
  isMercadoPagoConfiguredForStaging,
  assertMercadoPagoNotProduction,
} from "@/lib/mercadopago/config";

export async function POST(req?: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    }

    if (req) {
      try {
        const body = await req.json().catch(() => ({}));
        if (body?.planId) {
          const validPlans = ["profeaplus", "profea_plus"];
          if (!validPlans.includes(body.planId)) {
            return NextResponse.json({ error: "Plan no válido o descontinuado." }, { status: 400 });
          }
        }
        if (body?.recharge || body?.productCode) {
          return NextResponse.json({ error: "El producto de recarga ya no está disponible." }, { status: 400 });
        }
      } catch {
        // Safe fallback for empty body
      }
    }

    // Security & Environment guards
    if (!isMercadoPagoConfiguredForStaging()) {
      return NextResponse.json({
        error: "MercadoPago STAGING no está configurado todavía."
      }, { status: 400 });
    }

    assertMercadoPagoNotProduction();

    if (!PLANS["profeaplus"]) {
      return NextResponse.json({ error: "Plan no configurado." }, { status: 500 });
    }

    const priceConfig = CANONICAL_PRICING_POLICY.checkoutByMarket.CL;
    const client = getMercadoPagoClient();
    const preapproval = new PreApproval(client);

    const appUrl = process.env.APP_URL;
    if (!appUrl) {
      console.error("[MP_CHECKOUT_STAGING] APP_URL no configurada.");
      return NextResponse.json({ error: "Error de configuración." }, { status: 500 });
    }

    const externalReference = `${user.id}__profeaplus__staging`;

    const result = await preapproval.create({
      body: {
        reason: `Profe A+ STAGING — Acceso Mensual`,
        auto_recurring: {
          frequency: 1,
          frequency_type: "months",
          transaction_amount: priceConfig.monthlyAmount, // Canonical CLP 22000
          currency_id: priceConfig.currency,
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
      console.error("[MP Checkout STAGING] Error persistiendo binding local:", safeErrorInfo(bindingError));

      // Intentar cancelar el preapproval para evitar orfandad
      try {
        await preapproval.update({
          id: result.id!,
          body: { status: "cancelled" }
        });
        console.info("[MP Checkout STAGING] Preapproval cancelado correctamente tras fallo de binding.");
      } catch (cancelError) {
        console.error("[MP Checkout STAGING] ORPHANED_MP_PREAPPROVAL: No se pudo cancelar el preapproval:", safeErrorInfo(cancelError));
      }

      return NextResponse.json({ error: "No se pudo iniciar el proceso de pago seguro." }, { status: 500 });
    }

    console.info("[MP Checkout STAGING] Binding local exitoso.");

    return NextResponse.json({ url: result.init_point });
  } catch (error: unknown) {
    console.error("Error al crear checkout MercadoPago STAGING:", safeErrorInfo(error));
    return NextResponse.json({ error: "Error al iniciar el pago en STAGING." }, { status: 500 });
  }
}
