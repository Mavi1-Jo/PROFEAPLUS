import { NextResponse } from "next/server";
import { mpClient } from "@/lib/mercadopago";
import { createClient } from "@/lib/supabase/server";
import { PreApproval } from "mercadopago";

export async function POST(req: Request) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    }

    const { preapprovalId } = await req.json();

    if (!preapprovalId) {
      return NextResponse.json({ error: "ID de suscripción requerido" }, { status: 400 });
    }

    const preapproval = new PreApproval(mpClient);

    await preapproval.update({
      id: preapprovalId,
      body: {
        status: "cancelled",
      },
    });

    // Revertir plan a free
    await supabase
      .from("profiles")
      .update({ plan: "free" })
      .eq("user_id", user.id);

    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    console.error("Error al cancelar suscripción:", error);
    return NextResponse.json({ error: "Error al cancelar." }, { status: 500 });
  }
}
