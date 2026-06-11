import { NextRequest, NextResponse } from "next/server";

export async function GET() {
  return new NextResponse(
    "Esta ruta de exportación fue deprecada. Usa /api/exports/institutional-document/[id] para documentos institucionales.",
    { status: 410 }
  );
}
