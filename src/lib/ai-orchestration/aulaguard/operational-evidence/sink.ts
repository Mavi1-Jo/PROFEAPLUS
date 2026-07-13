import type { AulaGuardOperationalEvent, AulaGuardEvidenceSinkStatus } from "./types";

export interface AulaGuardEvidenceSink {
  readonly sinkName: string;
  record(event: AulaGuardOperationalEvent): Promise<AulaGuardEvidenceSinkStatus>;
}
