import { createHash, timingSafeEqual } from "node:crypto";

/**
 * Compara dos strings en tiempo constante.
 *
 * Se comparan los digests SHA-256 de ambos valores: tienen siempre 32 bytes,
 * así que `timingSafeEqual` nunca lanza por longitud distinta y la duración
 * de la comparación no revela ni el contenido ni el largo del secreto.
 * Usar para secretos, tokens y firmas (por ejemplo CRON_SECRET).
 */
export function timingSafeStringEqual(a: string, b: string): boolean {
  const hashA = createHash("sha256").update(a, "utf8").digest();
  const hashB = createHash("sha256").update(b, "utf8").digest();
  return timingSafeEqual(hashA, hashB);
}
