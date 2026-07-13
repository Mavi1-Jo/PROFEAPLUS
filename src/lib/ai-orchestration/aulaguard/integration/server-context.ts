import {
  AulaGuardServerOperationContext,
  AulaGuardRuntimePlanStatus,
  AulaGuardRuntimeUsageStatus,
  AulaGuardOperationSource
} from "./types";
import { AulaGuardOperationManifestEntry, getAulaGuardOperationManifestEntry } from "./operation-manifest";

export function buildAulaGuardServerContext(input: {
  requestId: string;
  idempotencyKey: string;
  userKey: string;
  tenantKey?: string;
  operationKey: string;
  
  resolvedPlanTier: string | null;
  resolvedPlanStatus: AulaGuardRuntimePlanStatus;
  
  resolvedUsageStatus: AulaGuardRuntimeUsageStatus;
  
  userText?: string;
  subject?: string;
  courseLevel?: string;
  teachingContext?: string;
  
  fileMetadata?: {
    fileCount: number;
    totalCharacters: number;
    totalPages: number;
    imageCount: number;
  };
  
  requestedOutputUnits?: number;
  estimatedCostUnits?: number;
  availableCapacityUnits?: number;
  
  usageSnapshot?: {
    activeReservations: number;
    requestsInBurstWindow: number;
    requestsInHourlyWindow: number;
    consumedUnitsToday: number;
    consumedUnitsThisMonth: number;
    tenantConsumedUnitsToday?: number;
    globalConsumedUnitsToday?: number;
  };
  
  controls?: {
    killSwitchActive: boolean;
    providerCircuitOpen: boolean;
    tenantBudgetLimitUnits?: number;
    globalBudgetLimitUnits?: number;
  };
  
  retryCount: number;
  nowMs: number;
}): AulaGuardServerOperationContext {
  
  const manifest = getAulaGuardOperationManifestEntry(input.operationKey);
  const source: AulaGuardOperationSource = manifest ? manifest.source : "free_text";
  const moduleKey = manifest ? manifest.moduleKey : undefined;
  
  return {
    requestId: input.requestId,
    idempotencyKey: input.idempotencyKey,
    userKey: input.userKey,
    tenantKey: input.tenantKey,
    
    operationKey: input.operationKey,
    moduleKey,
    
    planTier: input.resolvedPlanTier || undefined,
    planStatus: input.resolvedPlanStatus,
    
    source,
    
    userText: input.userText,
    subject: input.subject,
    courseLevel: input.courseLevel,
    teachingContext: input.teachingContext,
    
    fileMetadata: input.fileMetadata,
    
    requestedOutputUnits: input.requestedOutputUnits,
    estimatedCostUnits: input.estimatedCostUnits,
    availableCapacityUnits: input.availableCapacityUnits,
    
    usageStatus: input.resolvedUsageStatus,
    usageSnapshot: input.usageSnapshot,
    controls: input.controls,
    
    retryCount: input.retryCount,
    nowMs: input.nowMs,
  };
}
