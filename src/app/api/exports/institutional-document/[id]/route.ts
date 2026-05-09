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
  utp_report: "Informe UTP",
  course_report: "Informe de Curso",
  student_report: "Informe Individual",
  meeting_minutes: "Acta de Reunion",
  support_plan: "Plan de Apoyo",
  alerts_followup: "Seguimiento Alertas",
  weekly_institutional_summary: "Resumen Institucional",
  evaluation_report: "Informe Evaluacion",
  internal_communication: "Comunicacion Interna",
  custom: "Documento",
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
      .from("institutional_documents")
      .select(
        "id, user_id, title, document_type, content_md, status, created_at"
      )
      .eq("id", id)
      .eq("user_id", user.id)
      .single();

    if (error || !doc) {
      return new NextResponse("No se encontró el documento solicitado.", {
        status: 404,
      });
    }

    if (doc.status !== "approved") {
      return new NextResponse(
        "Debes aprobar este documento antes de exportarlo.",
        { status: 403 }
      );
    }

    if (!doc.content_md?.trim()) {
      return new NextResponse(
        "El documento no tiene contenido exportable.",
        { status: 400 }
      );
    }

    const typeLabel = DOC_TYPE_LABELS[doc.document_type] ?? "Documento";

    const buffer = await generateDocxBuffer({
      title: doc.title,
      subtitle: typeLabel,
      content: doc.content_md,
      documentType: typeLabel,
      createdAt: doc.created_at,
    });

    const fileBase = sanitizeFilename(`${doc.title}_PROFEA`);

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
