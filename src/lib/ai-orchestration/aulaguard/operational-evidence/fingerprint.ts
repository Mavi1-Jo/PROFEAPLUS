import { createHash } from "crypto";

export function createRequestFingerprint(requestId: string): string {
  if (!requestId) return "empty_req_id";
  return createHash("sha256").update(`REQ_${requestId}`).digest("hex").slice(0, 16);
}

export function createTenantFingerprint(tenantKey: string | null | undefined): string | null {
  if (!tenantKey) return null;
  return createHash("sha256").update(`TENANT_${tenantKey}`).digest("hex").slice(0, 16);
}
