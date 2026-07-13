import type { AulaGuardEvidenceSink } from "./sink";
import type { AulaGuardOperationalEvent, AulaGuardEvidenceSinkStatus } from "./types";

export class NoopEvidenceSink implements AulaGuardEvidenceSink {
  readonly sinkName = "NoopEvidenceSink";

  async record(_event: AulaGuardOperationalEvent): Promise<AulaGuardEvidenceSinkStatus> {
    return "noop";
  }
}

export const noopEvidenceSink = new NoopEvidenceSink();
