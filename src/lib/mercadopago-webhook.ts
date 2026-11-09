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
 * Construye el template base para la firma segn reglas de MercadoPago.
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
 * Canonical webhook freshness window (5 minutes / 300 seconds).
 */
export const DEFAULT_WEBHOOK_MAX_AGE_SECONDS = 300;

/**
 * Resuelve de forma segura el mximo tiempo de vida aceptado para un webhook.
 * - Ausente, vaco o indefinido -> 300 segundos
 * - Entero finito positivo (> 0) -> valor configurado
 * - Invlido, no numrico, cero o negativo -> fallback seguro a 300 segundos
 *
 * Invariante: Ni NODE_ENV ni configuraciones errneas pueden deshabilitar la frescura.
 */
export function resolveWebhookMaxAgeSeconds(rawEnv?: string | null): number {
  if (!rawEnv || typeof rawEnv !== "string" || !rawEnv.trim()) {
    return DEFAULT_WEBHOOK_MAX_AGE_SECONDS;
  }
  const parsed = Number(rawEnv.trim());
  if (!Number.isFinite(parsed) || !Number.isInteger(parsed) || parsed <= 0) {
    return DEFAULT_WEBHOOK_MAX_AGE_SECONDS;
  }
  return parsed;
}

/**
 * Verifica la firma HMAC SHA256 y la frescura temporal de un webhook de MercadoPago.
 */
export function verifyMercadoPagoWebhookSignature(input: {
  signatureHeader: string | null;
  requestId: string | null;
  dataId: string | null;
  secret: string | undefined;
  maxAgeSeconds?: number;
  currentTimestamp?: number;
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

  // Freshness check: reject stale/replayed webhook timestamps outside defined window.
  // Invariant: DEFAULT_WEBHOOK_MAX_AGE_SECONDS (300s) applies by default across all environments.
  // NODE_ENV cannot disable or alter freshness.
  // An internal helper override is only accepted if explicitly passed as a positive finite number.
  let maxAge: number;
  if (typeof input.maxAgeSeconds === "number" && Number.isFinite(input.maxAgeSeconds) && input.maxAgeSeconds > 0) {
    maxAge = input.maxAgeSeconds;
  } else {
    maxAge = resolveWebhookMaxAgeSeconds(process.env.MP_WEBHOOK_MAX_AGE_SECONDS);
  }

  const tsNum = parseInt(ts, 10);
  if (isNaN(tsNum)) {
    return { ok: false, reason: "invalid_timestamp" };
  }
  const tsSeconds = tsNum > 1e11 ? Math.floor(tsNum / 1000) : tsNum;
  const nowSeconds = input.currentTimestamp ?? Math.floor(Date.now() / 1000);
  const age = Math.abs(nowSeconds - tsSeconds);
  if (age > maxAge) {
    return { ok: false, reason: "stale_timestamp" };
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
