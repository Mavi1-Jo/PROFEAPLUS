import { createHash } from "crypto";

export function shouldSampleAulaGuardPilot(input: {
  requestFingerprint: string;
  samplePermille: number;
}): boolean {
  if (input.samplePermille <= 0) return false;
  if (input.samplePermille >= 1000) return true;

  const hash = createHash("sha256").update(input.requestFingerprint).digest("hex");
  const value = parseInt(hash.slice(0, 4), 16);
  // value is between 0 and 65535. Map to 0-999.
  const bucket = value % 1000;
  
  return bucket < input.samplePermille;
}
