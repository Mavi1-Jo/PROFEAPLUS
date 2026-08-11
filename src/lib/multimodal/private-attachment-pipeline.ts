import "server-only";

import { extractPrivatePdf } from "./pdf-extractor";
import { extractTextFromPrivateImage } from "./image-ocr-extractor";
import { extractTextFromPrivateScannedPdf } from "./scanned-pdf-ocr-extractor";
import { redactPrivatePii, performResidualSafetyScan, RosterStudentAlias } from "./pii-redactor";
import { checkFreeTextDataSafety } from "../ai-safety/data-safety-check";

export const SAFE_PUBLIC_PIPELINE_ERROR = "No pudimos procesar los adjuntos de forma segura.";

export class PrivateAttachmentPipelineError extends Error {
  constructor(message: string = SAFE_PUBLIC_PIPELINE_ERROR) {
    super(message);
    this.name = "PrivateAttachmentPipelineError";
  }
}

export type PrivateAttachmentInput = {
  bytes: Uint8Array;
  mimeType?: string;
  filename?: string;
};

export type ProcessPrivateAttachmentsInput = {
  attachments: PrivateAttachmentInput[];
  rosterAliases?: RosterStudentAlias[];
};

export type PrivateAttachmentPipelineResult = {
  sanitizedText: string;
  attachmentCount: number;
  redactedCount: number;
  detectedCategories: string[];
  totalInputByteLength: number;
};

export const MAX_ATTACHMENT_COUNT = 5;
export const MAX_TOTAL_ATTACHMENT_BYTES = 20 * 1024 * 1024; // 20 MiB
export const OCR_MIN_ACCEPTABLE_CONFIDENCE = 60.0;

export async function processPrivateAttachments(
  input: ProcessPrivateAttachmentsInput
): Promise<PrivateAttachmentPipelineResult> {
  if (!input || !Array.isArray(input.attachments)) {
    throw new PrivateAttachmentPipelineError(SAFE_PUBLIC_PIPELINE_ERROR);
  }

  const { attachments, rosterAliases = [] } = input;
  if (attachments.length === 0) {
    return {
      sanitizedText: "",
      attachmentCount: 0,
      redactedCount: 0,
      detectedCategories: [],
      totalInputByteLength: 0
    };
  }

  if (attachments.length > MAX_ATTACHMENT_COUNT) {
    throw new PrivateAttachmentPipelineError(SAFE_PUBLIC_PIPELINE_ERROR);
  }

  let totalBytes = 0;
  for (const att of attachments) {
    if (!att || !(att.bytes instanceof Uint8Array)) {
      throw new PrivateAttachmentPipelineError(SAFE_PUBLIC_PIPELINE_ERROR);
    }
    totalBytes += att.bytes.byteLength;
  }

  if (totalBytes > MAX_TOTAL_ATTACHMENT_BYTES) {
    throw new PrivateAttachmentPipelineError(SAFE_PUBLIC_PIPELINE_ERROR);
  }

  const sanitizedParts: string[] = [];
  let totalRedactedCount = 0;
  const categoriesSet = new Set<string>();
  const rosterRealNames = rosterAliases.map((r) => r.realName).filter(Boolean);

  for (let i = 0; i < attachments.length; i++) {
    const att = attachments[i];
    const mime = (att.mimeType || "").toLowerCase().trim();
    let extractedText = "";

    try {
      if (mime === "image/png" || mime === "image/jpeg" || mime === "image/jpg" || mime === "image/webp") {
        const ocrRes = await extractTextFromPrivateImage({
          bytes: att.bytes,
          declaredMime: mime
        });
        if (ocrRes.confidence < OCR_MIN_ACCEPTABLE_CONFIDENCE) {
          throw new PrivateAttachmentPipelineError("La calidad de lectura de la imagen es insuficiente.");
        }
        extractedText = ocrRes.text;
      } else if (mime === "application/pdf") {
        let digitalPdfSuccess = false;
        try {
          const pdfRes = await extractPrivatePdf({
            bytes: att.bytes,
            declaredMime: mime
          });
          if (pdfRes.text && pdfRes.text.trim().length > 0) {
            extractedText = pdfRes.text;
            digitalPdfSuccess = true;
          }
        } catch {
          digitalPdfSuccess = false;
        }

        if (!digitalPdfSuccess) {
          const scannedRes = await extractTextFromPrivateScannedPdf({
            bytes: att.bytes,
            declaredMime: mime
          });
          if (scannedRes.confidence < OCR_MIN_ACCEPTABLE_CONFIDENCE) {
            throw new PrivateAttachmentPipelineError("La calidad de lectura del documento escaneado es insuficiente.");
          }
          extractedText = scannedRes.text;
        }
      } else {
        throw new PrivateAttachmentPipelineError(SAFE_PUBLIC_PIPELINE_ERROR);
      }

      if (typeof extractedText !== "string" || extractedText.trim().length === 0) {
        throw new PrivateAttachmentPipelineError(SAFE_PUBLIC_PIPELINE_ERROR);
      }

      // 1. Redact PII + Replace Roster Names with Aliases
      const redacted = redactPrivatePii({
        text: extractedText,
        rosterAliases,
      });

      // 2. Check Data Safety (Block sensitive categories: clinical, mental health, diagnoses, family/judicial protection)
      const safetyCheck = checkFreeTextDataSafety(redacted.sanitizedText);
      if (safetyCheck.shouldBlock) {
        throw new PrivateAttachmentPipelineError(
          safetyCheck.teacherMessage || "El documento contiene información altamente sensible que no puede ser procesada."
        );
      }

      // 3. Perform Residual Scan
      const residualScan = performResidualSafetyScan(redacted.sanitizedText, rosterRealNames);
      if (!residualScan.passed) {
        throw new PrivateAttachmentPipelineError(SAFE_PUBLIC_PIPELINE_ERROR);
      }

      sanitizedParts.push(redacted.sanitizedText);
      totalRedactedCount += redacted.redactedCount;
      for (const cat of redacted.detectedCategories) {
        categoriesSet.add(cat);
      }
    } catch (err) {
      if (err instanceof PrivateAttachmentPipelineError) {
        throw err;
      }
      throw new PrivateAttachmentPipelineError(SAFE_PUBLIC_PIPELINE_ERROR);
    }
  }

  const finalCombinedText = sanitizedParts.join("\n\n");

  // Final combined residual scan
  const finalResidualScan = performResidualSafetyScan(finalCombinedText, rosterRealNames);
  if (!finalResidualScan.passed) {
    throw new PrivateAttachmentPipelineError(SAFE_PUBLIC_PIPELINE_ERROR);
  }

  return {
    sanitizedText: finalCombinedText,
    attachmentCount: attachments.length,
    redactedCount: totalRedactedCount,
    detectedCategories: Array.from(categoriesSet).sort(),
    totalInputByteLength: totalBytes
  };
}
