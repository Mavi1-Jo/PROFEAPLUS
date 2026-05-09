import { NextRequest, NextResponse } from "next/server";

export async function GET(
  _request: NextRequest,
  _context: { params: Promise<{ id: string }> }
) {
  return new NextResponse(
    "Esta ruta de exportación fue deprecada. Usa /api/exports/institutional-document/[id] para documentos institucionales.",
    { status: 410 }
  );
}
