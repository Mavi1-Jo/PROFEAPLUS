import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { generateDocxBuffer, sanitizeFilename } from "@/lib/export/document-export";
import { buildReportPdfBuffer } from "@/lib/report-pdf";
import { checkResourceLimit } from "@/lib/entitlement-service";

import { safeErrorInfo } from "@/lib/ai/user-facing-error";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const REPORT_TYPE_LABELS: Record<string, string> = {
  informe_semestral: "Informe Semestral",
  informe_conductual: "Informe Conductual",
  informe_progreso: "Informe de Progreso",
  informe_personalidad: "Informe de Personalidad",
  otro: "Informe Pedagógico",
};

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    if (!id || !UUID_REGEX.test(id)) {
      return new NextResponse("Identificador de informe no válido.", {
        status: 400,
        headers: { "Cache-Control": "no-store" },
      });
    }

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return new NextResponse(
        "Debes iniciar sesión para descargar este archivo.",
        {
          status: 401,
          headers: { "Cache-Control": "no-store" },
        }
      );
    }

    // Check server-side export limit for Free tier
    const limitCheck = await checkResourceLimit(user.id, "exports");
    if (!limitCheck.allowed) {
      return new NextResponse(
        limitCheck.message || "Alcanzaste el límite de exportaciones del plan Gratis.",
        {
          status: 403,
          headers: { "Cache-Control": "no-store" },
        }
      );
    }

    const { data: report, error } = await supabase
      .from("pedagogical_reports")
      .select("id, user_id, title, report_type, ai_draft_content, teacher_edited_content, status, created_at")
      .eq("id", id)
      .eq("user_id", user.id)
      .single();

    if (error || !report) {
      return new NextResponse("No se encontró el informe solicitado.", {
        status: 404,
        headers: { "Cache-Control": "no-store" },
      });
    }

    if (report.status !== "approved") {
      return new NextResponse("El informe debe ser aprobado por el docente antes de ser exportado.", {
        status: 403,
        headers: { "Cache-Control": "no-store" },
      });
    }

    const content = report.teacher_edited_content || report.ai_draft_content;
    if (!content?.trim()) {
      return new NextResponse("El informe no tiene contenido exportable.", {
        status: 400,
        headers: { "Cache-Control": "no-store" },
      });
    }

    const searchParams = request.nextUrl.searchParams;
    const format = (searchParams.get("format") || "docx").toLowerCase();

    const typeLabel = REPORT_TYPE_LABELS[report.report_type] ?? "Informe Pedagógico";
    const fileBase = sanitizeFilename(`${report.title || "Informe"}_ProfeA_Plus`);

    let bodyBuffer: Buffer;
    let contentType: string;
    let extension: string;

    if (format === "pdf") {
      bodyBuffer = await buildReportPdfBuffer({
        title: report.title || "Informe Pedagógico",
        reportType: report.report_type,
        content,
        createdAt: report.created_at,
      });
      contentType = "application/pdf";
      extension = "pdf";
    } else {
      bodyBuffer = await generateDocxBuffer({
        title: report.title || "Informe Pedagógico",
        subtitle: typeLabel,
        content,
        documentType: typeLabel,
        createdAt: report.created_at,
      });
      contentType = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
      extension = "docx";
    }

    // Record export usage event server-side
    const serviceClient = createServiceClient();
    await serviceClient.from("ai_usage_events").insert({
      user_id: user.id,
      operation: "export_document",
      task_class: "report",
      model_tier: "basic",
      requested_tier: "basic",
      applied_tier: "basic",
      task_weight: 1,
      was_degraded: false,
      was_blocked: false,
    });

    return new NextResponse(new Uint8Array(bodyBuffer), {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Content-Disposition": `attachment; filename="${fileBase}.${extension}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("[REPORT_EXPORT_ERROR]", safeErrorInfo(err));
    return new NextResponse(
      "No se pudo generar el archivo. Intenta nuevamente.",
      {
        status: 500,
        headers: { "Cache-Control": "no-store" },
      }
    );
  }
}
