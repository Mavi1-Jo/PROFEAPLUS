"use server";

import { requireCurrentLegalAcceptance } from "@/lib/legal/server-legal-guard";

const SAFE_ATTACHMENT_ERROR = "El flujo multimodal moderno utiliza adjuntos efímeros (EPHEMERAL) sin persistencia.";

export class AttachmentActionError extends Error {
  constructor(message: string = SAFE_ATTACHMENT_ERROR) {
    super(message);
    this.name = "AttachmentActionError";
  }
}

export async function createAttachmentUploadSession(_input: unknown): Promise<{
  attachmentId: string;
  signedUrl: string;
  token: string;
  path: string;
  expiresAt: string;
  maxSizeBytes: number;
  allowedMimeTypes: string[];
}> {
  await requireCurrentLegalAcceptance();
  throw new AttachmentActionError(SAFE_ATTACHMENT_ERROR);
}

export async function finalizeAttachmentUpload(_input: { attachmentId: string }) {
  await requireCurrentLegalAcceptance();
  throw new AttachmentActionError(SAFE_ATTACHMENT_ERROR);
}

export async function deletePrivateAttachment(_input: { attachmentId: string }) {
  await requireCurrentLegalAcceptance();
  return { success: true };
}
