import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { generateDocxBuffer, sanitizeFilename } from "@/lib/export/document-export";

function safeErrorInfo(error: unknown) {
  return {
    name: error instanceof Error ? error.name : "UnknownError",
    message: error instanceof Error ? error.message : String(error),
  };
}

const DOC_TYPE_LABELS: Record<string, string> = {
  informe_semestral: "Informe Semestral",
  informe_conductual: "Informe Conductual",
  informe_progreso: "Informe de Progreso",
  informe_personalidad: "Informe de Personalidad",
  otro: "Informe General",
};

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return new NextResponse(
        "Debes iniciar sesión para descargar este archivo.",
        { status: 401 }
      );
    }

    const { data: doc, error } = await supabase
      .from("documents")
      .select(
        "id, user_id, doc_type, output_text, created_at, courses(name)"
      )
      .eq("id", id)
      .eq("user_id", user.id)
      .single();

    if (error || !doc) {
      return new NextResponse("No se encontró el documento solicitado.", {
        status: 404,
      });
    }

    if (!doc.output_text?.trim()) {
      return new NextResponse(
        "El documento no tiene contenido exportable.",
        { status: 400 }
      );
    }

    const docLabel = DOC_TYPE_LABELS[doc.doc_type] ?? "Informe";
    const coursesRaw = doc.courses as unknown as { name: string } | null;
    const courseName = coursesRaw?.name ?? "";
    const subtitle = courseName || null;

    const buffer = await generateDocxBuffer({
      title: docLabel,
      subtitle,
      content: doc.output_text,
      documentType: docLabel,
      createdAt: doc.created_at,
    });

    const fileBase = sanitizeFilename(
      `${docLabel}${courseName ? `_${courseName}` : ""}_PROFEA`
    );

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "Content-Disposition": `attachment; filename="${fileBase}.docx"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("[DOCX_EXPORT_ERROR]", safeErrorInfo(err));
    return new NextResponse(
      "No se pudo generar el archivo. Intenta nuevamente.",
      { status: 500 }
    );
  }
}
