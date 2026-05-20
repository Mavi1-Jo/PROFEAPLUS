"use server";

import { createClient } from "@/lib/supabase/server";
import { mpClient } from "@/lib/mercadopago";
import { Preference } from "mercadopago";
import { randomUUID } from "crypto";
import {
  buildCreditRechargeMetadata,
  CREDIT_RECHARGE_CATALOG,
  isCreditRechargeProductCode,
} from "@/lib/ai-credit-recharges";

// Creates a MercadoPago Preference (one-time payment) for an AI Credits recharge.
// The resulting URL must be opened in the browser to complete the payment.
// This action does NOT apply credits — that happens in the webhook after MP confirms.
//
// Usage: PROMPT 7 (billing page UI) will call this action and redirect to the URL.

export async function createCreditRechargeCheckout(
  productCode: string
): Promise<{ url: string }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    throw new Error("No autorizado");
  }

  if (!isCreditRechargeProductCode(productCode)) {
    throw new Error("Producto de recarga inválido");
  }

  const appUrl = process.env.APP_URL;
  if (!appUrl) {
    throw new Error("Error de configuración del servidor");
  }

  const product = CREDIT_RECHARGE_CATALOG[productCode];
  const metadata = buildCreditRechargeMetadata({ userId: user.id, productCode });
  // external_reference pattern: ai_credit_recharge:<userId>:<productCode>:<uuid>
  const externalReference = `ai_credit_recharge:${user.id}:${productCode}:${randomUUID()}`;

  const preference = new Preference(mpClient);
  const result = await preference.create({
    body: {
      items: [
        {
          id: productCode,
          title: product.displayName,
          description: `Recarga de Créditos IA — válida ${product.expiresAfterDays} días`,
          quantity: 1,
          unit_price: product.priceCLP,
          currency_id: "CLP",
        },
      ],
      metadata,
      external_reference: externalReference,
      back_urls: {
        success: `${appUrl}/app/billing?mp_status=approved`,
        failure: `${appUrl}/app/billing?mp_status=failed`,
        pending: `${appUrl}/app/billing?mp_status=pending`,
      },
      auto_return: "approved",
    },
  });

  if (!result.init_point) {
    throw new Error("No se pudo generar el enlace de pago");
  }

  console.info(
    `[ai-credits-recharge] checkout created: productCode=${productCode} userId=${user.id}`
  );

  return { url: result.init_point };
}
