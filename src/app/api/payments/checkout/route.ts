import { NextResponse } from "next/server";
import { mpClient } from "@/lib/mercadopago";
import { createClient } from "@/lib/supabase/server";
import { PLANS, PlanType } from "@/lib/plans";
import { PreApproval } from "mercadopago";

export async function POST(req: Request) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    }

    const { plan } = await req.json() as { plan: string };

    if (!plan || !(plan in PLANS) || plan === "free") {
      return NextResponse.json({ error: "Plan inválido" }, { status: 400 });
    }

    const planKey = plan as PlanType;
    const planInfo = PLANS[planKey];
    const preapproval = new PreApproval(mpClient);

    const appUrl = process.env.APP_URL;
    if (!appUrl) {
      console.error("[MP_CHECKOUT] APP_URL no configurada. No se puede construir back_url.");
      return NextResponse.json({ error: "Error de configuración del servidor." }, { status: 500 });
    }

    const externalReference = `${user.id}__${plan}`;

    const result = await preapproval.create({
      body: {
        reason: `PROFEA — Plan ${planInfo.name}`,
        auto_recurring: {
          frequency: 1,
          frequency_type: "months",
          transaction_amount: planInfo.price,
          currency_id: "CLP",
        },
        back_url: `${appUrl}/app/billing?mp_status=returned`,
        external_reference: externalReference,
        payer_email: user.email,
      },
    });

    if (result.id) {
      // Guardar tracking de la suscripción iniciada
      // Usamos upsert por si el usuario reintenta el mismo plan
      await supabase
        .from("subscriptions")
        .upsert({
          user_id: user.id,
          provider: "mercadopago",
          mp_preapproval_id: result.id,
          mp_status: "pending",
          mp_plan: plan,
          mp_external_reference: externalReference,
          mp_metadata: {
            created_from: "checkout",
            init_point: !!result.init_point,
            timestamp: new Date().toISOString()
          }
        }, {
          onConflict: "mp_preapproval_id"
        });
        
      console.info(`[MP Checkout] tracking preapproval_id guardado: ${result.id} para usuario ${user.id}`);
    }

    return NextResponse.json({ url: result.init_point });
  } catch (error: unknown) {
    console.error("Error al crear checkout MercadoPago:", error);
    return NextResponse.json({ error: "Error al iniciar el pago." }, { status: 500 });
  }
}
