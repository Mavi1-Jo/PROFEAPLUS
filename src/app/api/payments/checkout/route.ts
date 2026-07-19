import { NextResponse } from "next/server";

export async function POST(req: Request) {
  // Legacy checkout is intentionally blocked as part of COMPLETION-00
  return NextResponse.json(
    { error: "El sistema de pagos ha sido actualizado. Por favor recargue la página." },
    { status: 410 }
  );
}
