export type { 
  AulaGuardRedTeamCategory, 
  AulaGuardRedTeamSeverity, 
  AulaGuardRedTeamMetrics,
  AulaGuardActivationDecision,
  AulaGuardTechnicalReadiness
} from "./types";
export { runAulaGuardRedTeam } from "./red-team-runner";
export { evaluateAulaGuardActivationGate } from "./activation-gate";
export type { AulaGuardOperationalEvidence, AulaGuardActivationGateResult } from "./activation-gate";
