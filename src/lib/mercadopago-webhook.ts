import crypto from "node:crypto";

export type MercadoPagoSignatureParts = {
  ts?: string;
  v1?: string;
};

/**
 * Parsea el header x-signature de MercadoPago.
 * Formato esperado: ts=<timestamp>,v1=<signature>
 */
export function parseMercadoPagoSignature(header: string | null): MercadoPagoSignatureParts {
  if (!header) return {};

  return header.split(",").reduce<MercadoPagoSignatureParts>((acc, part) => {
    const [rawKey, ...rawValue] = part.trim().split("=");
    const key = rawKey?.trim();
    const value = rawValue.join("=").trim();

    if (key === "ts") acc.ts = value;
    if (key === "v1") acc.v1 = value;

    return acc;
  }, {});
}

/**
 * Construye el template base para la firma según reglas de MercadoPago.
 * Template: id:<data.id_url>;request-id:<x-request-id_header>;ts:<ts_header>;
 */
export function buildMercadoPagoSignatureTemplate(input: {
  dataId?: string | null;
  requestId?: string | null;
  ts?: string | null;
}): string {
  const dataId = input.dataId ? String(input.dataId).trim().toLowerCase() : "";
  const requestId = input.requestId ? String(input.requestId).trim() : "";
  const ts = input.ts ? String(input.ts).trim() : "";

  if (!dataId || !requestId || !ts) {
    return "";
  }

  return `id:${dataId};request-id:${requestId};ts:${ts};`;
}

/**
 * Verifica la firma HMAC SHA256 de un webhook de MercadoPago.
 */
export function verifyMercadoPagoWebhookSignature(input: {
  signatureHeader: string | null;
  requestId: string | null;
  dataId: string | null;
  secret: string | undefined;
}): { ok: boolean; reason?: string } {
  if (!input.secret?.trim()) {
    return { ok: false, reason: "missing_secret" };
  }

  if (!input.signatureHeader?.trim()) {
    return { ok: false, reason: "missing_x_signature" };
  }

  if (!input.requestId?.trim()) {
    return { ok: false, reason: "missing_x_request_id" };
  }

  if (!input.dataId?.trim()) {
    return { ok: false, reason: "missing_data_id" };
  }

  const { ts, v1 } = parseMercadoPagoSignature(input.signatureHeader);

  if (!ts || !v1) {
    return { ok: false, reason: "missing_signature_parts" };
  }

  const template = buildMercadoPagoSignatureTemplate({
    dataId: input.dataId,
    requestId: input.requestId,
    ts,
  });

  if (!template) {
    return { ok: false, reason: "empty_template" };
  }

  const calculated = crypto
    .createHmac("sha256", input.secret.trim())
    .update(template)
    .digest("hex");

  try {
    const expectedBuffer = Buffer.from(v1, "hex");
    const calculatedBuffer = Buffer.from(calculated, "hex");

    if (expectedBuffer.length !== calculatedBuffer.length) {
      return { ok: false, reason: "signature_length_mismatch" };
    }

    const ok = crypto.timingSafeEqual(expectedBuffer, calculatedBuffer);
    return ok ? { ok: true } : { ok: false, reason: "signature_mismatch" };
  } catch {
    return { ok: false, reason: "invalid_signature_format" };
  }
}
