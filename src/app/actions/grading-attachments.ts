"use server";

import { createClient } from "@/lib/supabase/server";
import { requireCurrentLegalAcceptance } from "@/lib/legal/server-legal-guard";
import { z } from "zod";
import crypto from "crypto";

const ALLOWED_MIME_TYPES = ["image/png", "image/jpeg", "application/pdf"];
const MAX_ATTACHMENT_SIZE_BYTES = 10 * 1024 * 1024; // 10 MiB
const SAFE_ATTACHMENT_ERROR = "No se pudo procesar la sesión del adjunto de forma segura.";

class AttachmentActionError extends Error {
  constructor(message: string = SAFE_ATTACHMENT_ERROR) {
    super(message);
    this.name = "AttachmentActionError";
  }
}

const createSessionSchema = z.object({
  courseId: z.string().uuid("Curso inválido"),
  studentId: z.string().uuid().optional().nullable(),
  evaluationId: z.string().uuid().optional().nullable(),
  declaredMimeType: z.string().min(1),
  sizeBytes: z.number().positive().max(MAX_ATTACHMENT_SIZE_BYTES, "Archivo excede 10 MB"),
});

export async function createAttachmentUploadSession(input: unknown): Promise<{
  attachmentId: string;
  signedUrl: string;
  token: string;
  path: string;
  expiresAt: string;
  maxSizeBytes: number;
  allowedMimeTypes: string[];
}> {
  await requireCurrentLegalAcceptance();
  throw new AttachmentActionError("El flujo multimodal moderno utiliza adjuntos efímeros (EPHEMERAL) sin persistencia.");
}

export async function finalizeAttachmentUpload(input: { attachmentId: string }) {
  await requireCurrentLegalAcceptance();
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    throw new AttachmentActionError("No autorizado.");
  }

  if (!input || !input.attachmentId) {
    throw new AttachmentActionError(SAFE_ATTACHMENT_ERROR);
  }

  const { data: attRow, error: fetchErr } = await supabase
    .from("private_grading_attachments")
    .select("*")
    .eq("id", input.attachmentId)
    .eq("user_id", user.id)
    .eq("status", "pending_upload")
    .maybeSingle();

  if (fetchErr || !attRow) {
    throw new AttachmentActionError(SAFE_ATTACHMENT_ERROR);
  }

  if (new Date(attRow.expires_at).getTime() < Date.now()) {
    await supabase
      .from("private_grading_attachments")
      .update({ status: "expired" })
      .eq("id", attRow.id);
    throw new AttachmentActionError(SAFE_ATTACHMENT_ERROR);
  }

  const { data: fileBlob, error: downloadErr } = await supabase.storage
    .from("grading-private-attachments")
    .download(attRow.storage_path);

  if (downloadErr || !fileBlob) {
    await supabase
      .from("private_grading_attachments")
      .update({ status: "failed" })
      .eq("id", attRow.id);
    throw new AttachmentActionError(SAFE_ATTACHMENT_ERROR);
  }

  const arrayBuffer = await fileBlob.arrayBuffer();
  const bytes = new Uint8Array(arrayBuffer);

  if (bytes.length === 0 || bytes.length > MAX_ATTACHMENT_SIZE_BYTES) {
    await supabase.storage.from("grading-private-attachments").remove([attRow.storage_path]);
    await supabase
      .from("private_grading_attachments")
      .update({ status: "failed" })
      .eq("id", attRow.id);
    throw new AttachmentActionError("Tamaño de archivo inválido.");
  }

  const isPng = bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
  const isJpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const isPdf =
    bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46;

  let effectiveMime = attRow.declared_mime_type;
  if (isPng) effectiveMime = "image/png";
  else if (isJpeg) effectiveMime = "image/jpeg";
  else if (isPdf) effectiveMime = "application/pdf";
  else {
    await supabase.storage.from("grading-private-attachments").remove([attRow.storage_path]);
    await supabase
      .from("private_grading_attachments")
      .update({ status: "failed" })
      .eq("id", attRow.id);
    throw new AttachmentActionError("Los bytes del archivo no coinciden con un formato permitido.");
  }

  const sha256 = crypto.createHash("sha256").update(bytes).digest("hex");

  const { error: updateErr } = await supabase
    .from("private_grading_attachments")
    .update({
      status: "uploaded",
      declared_mime_type: effectiveMime,
      size_bytes: bytes.length,
      sha256,
      updated_at: new Date().toISOString(),
    })
    .eq("id", attRow.id);

  if (updateErr) {
    throw new AttachmentActionError(SAFE_ATTACHMENT_ERROR);
  }

  return {
    success: true,
    attachmentId: attRow.id,
  };
}

export async function deletePrivateAttachment(input: { attachmentId: string }) {
  await requireCurrentLegalAcceptance();
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    throw new AttachmentActionError("No autorizado.");
  }

  if (!input || !input.attachmentId) {
    throw new AttachmentActionError(SAFE_ATTACHMENT_ERROR);
  }

  const { data: attRow } = await supabase
    .from("private_grading_attachments")
    .select("id, storage_path")
    .eq("id", input.attachmentId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (attRow) {
    await supabase.storage.from("grading-private-attachments").remove([attRow.storage_path]);
    await supabase.from("private_grading_attachments").delete().eq("id", attRow.id);
  }

  return { success: true };
}
