import type { AulaGuardEvidenceSink } from "./sink";
import type { AulaGuardOperationalEvent, AulaGuardEvidenceSinkStatus } from "./types";

export class InMemoryEvidenceSink implements AulaGuardEvidenceSink {
  readonly sinkName = "InMemoryEvidenceSink";
  private events: AulaGuardOperationalEvent[] = [];
  private forceError = false;

  async record(event: AulaGuardOperationalEvent): Promise<AulaGuardEvidenceSinkStatus> {
    if (this.forceError) {
      return "failed_safe";
    }
    // store copy
    this.events.push(JSON.parse(JSON.stringify(event)));
    return "recorded";
  }

  getEvents(): AulaGuardOperationalEvent[] {
    return this.events.map(e => JSON.parse(JSON.stringify(e)));
  }

  clear(): void {
    this.events = [];
  }

  setForceError(value: boolean): void {
    this.forceError = value;
  }
}
