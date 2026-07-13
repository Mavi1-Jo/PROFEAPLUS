import { AulaGuardServerOperationContext } from "./types";
import { evaluateAulaGuardPreflight } from "./aulaguard-preflight";
import { runAiGateway, AiGatewayRequest, AiGatewayResponse } from "../../../ai/provider-gateway";
import { buildAulaGuardServerContext } from "./server-context";
import { AulaGuardEvidenceSink } from "../operational-evidence/sink";
import { noopEvidenceSink } from "../operational-evidence/noop-sink";
import { buildAulaGuardOperationalEvent } from "../operational-evidence/event-builder";
import type { AulaGuardEvidenceResultClass, AulaGuardEvidenceSinkStatus } from "../operational-evidence/types";
import { resolveAulaGuardServerDeploymentStage } from "../operational-evidence/pilot-environment";
import { resolveAulaGuardPilotSink } from "../operational-evidence/pilot-sink-resolver";
import { createRequestFingerprint } from "../operational-evidence/fingerprint";

export async function runGuardedAiOperation<TResult>(input: {
  serverContext: AulaGuardServerOperationContext;
  evidenceSink?: AulaGuardEvidenceSink;
  execute: () => Promise<TResult>;
}): Promise<TResult> {
  // 1. Ejecuta AulaGuard preflight (en mode observe_only por defecto)
  const preflight = evaluateAulaGuardPreflight(input.serverContext);
  
  let sink = input.evidenceSink;
  if (!sink) {
    const deploymentStage = resolveAulaGuardServerDeploymentStage();
    const requestFingerprint = createRequestFingerprint(input.serverContext.requestId);
    const resolved = resolveAulaGuardPilotSink({ deploymentStage, requestFingerprint });
    sink = resolved.sink;
  }
  
  const nowMs = Date.now();

  let sinkStatus: AulaGuardEvidenceSinkStatus = "noop";
  let executorCallsObserved = 0;

  try {
    const preflightEvent = buildAulaGuardOperationalEvent({
      phase: "preflight_evaluated",
      serverContext: input.serverContext,
      preflight,
      resultClass: "unknown",
      executorCallsObserved: 0,
      duplicateExecutionSuspected: false,
      sinkStatus: "noop",
      latencyMs: undefined,
      nowMs
    });
    sinkStatus = await sink.record(preflightEvent).catch(() => "failed_safe" as const);
  } catch (e) {
    sinkStatus = "failed_safe";
  }

  // 2. En observe_only, no bloquea ni rechaza.
  // En el futuro, si preflight.providerExecutionAllowedByCurrentMode es falso, lanzaríamos un error aquí.
  
  // 3. Llama execute exactamente una vez
  let result: TResult;
  let resultClass: AulaGuardEvidenceResultClass = "unknown";
  try {
    executorCallsObserved++;
    result = await input.execute();
    resultClass = "success";
  } catch (e) {
    resultClass = "application_error";
    
    try {
      const failedEvent = buildAulaGuardOperationalEvent({
        phase: "execution_failed",
        serverContext: input.serverContext,
        preflight,
        resultClass,
        executorCallsObserved,
        duplicateExecutionSuspected: false,
        sinkStatus,
        latencyMs: Date.now() - nowMs,
        nowMs: Date.now()
      });
      await sink.record(failedEvent).catch(() => {});
    } catch (sinkErr) {
      // ignore sink error
    }

    throw e;
  }

  try {
    const completedEvent = buildAulaGuardOperationalEvent({
      phase: "execution_completed",
      serverContext: input.serverContext,
      preflight,
      resultClass,
      executorCallsObserved,
      duplicateExecutionSuspected: false,
      sinkStatus,
      latencyMs: Date.now() - nowMs,
      nowMs: Date.now()
    });
    await sink.record(completedEvent).catch(() => {});
  } catch (sinkErr) {
    // ignore sink error
  }

  return result;
}

// Adapter para mantener compatibilidad de firma con el legacy AiGateway
// de modo que podamos migrar las acciones cambiando solo el import y agregando un poco de context.
// Wait, to avoid refactoring 16 files drastically, we can do a best-effort build of context from AiGatewayRequest!
// Let's implement an adapter here that takes `AiGatewayRequest` and builds a server context.
export async function runGuardedAiGateway(request: AiGatewayRequest & { 
  // Opcionalmente podemos requerir context extra
  _aulaGuardContext?: Partial<AulaGuardServerOperationContext> 
}): Promise<AiGatewayResponse> {
  const nowMs = Date.now();
  
  // Build a fallback context if the caller didn't provide full context
  const serverContext = buildAulaGuardServerContext({
    requestId: request._aulaGuardContext?.requestId || `req_${nowMs}_${Math.random().toString(36).substring(2,9)}`,
    idempotencyKey: request._aulaGuardContext?.idempotencyKey || `idemp_${nowMs}`,
    userKey: request.userId || request._aulaGuardContext?.userKey || "unknown_user",
    operationKey: request.operation,
    
    // Si no tenemos plan context en la capa gateway, lo marcamos como unavailable
    resolvedPlanTier: request._aulaGuardContext?.planTier || null,
    resolvedPlanStatus: request._aulaGuardContext?.planStatus || "missing",
    resolvedUsageStatus: request._aulaGuardContext?.usageStatus || "unavailable",
    
    userText: request.prompt,
    
    nowMs,
    retryCount: 0
  });

  return await runGuardedAiOperation({
    serverContext,
    evidenceSink: noopEvidenceSink, // By default we use noop in 18.39 unless there is a safe persistence available
    execute: () => runAiGateway(request)
  });
}
