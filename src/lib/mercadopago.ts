import { MercadoPagoConfig } from "mercadopago";
import { assertMercadoPagoRuntimeSafe } from "./mercadopago/config";

/**
 * Guarded lazy factory for MercadoPago SDK client.
 * Validates environment, token-class, and governance constraints before constructing client.
 */
export function getMercadoPagoClient(
  envMap: Record<string, string | undefined> = process.env as Record<string, string | undefined>
): MercadoPagoConfig {
  const safeResult = assertMercadoPagoRuntimeSafe(envMap);
  return new MercadoPagoConfig({
    accessToken: safeResult.accessToken,
  });
}
