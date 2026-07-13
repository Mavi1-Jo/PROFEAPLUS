import { AulaGuardServerOperationContext } from "./types";
import { evaluateAulaGuardPreflight } from "./aulaguard-preflight";
import { runAiGateway, AiGatewayRequest, AiGatewayResponse } from "../../../ai/provider-gateway";
import { buildAulaGuardServerContext } from "./server-context";

export async function runGuardedAiOperation<TResult>(input: {
  serverContext: AulaGuardServerOperationContext;
  execute: () => Promise<TResult>;
}): Promise<TResult> {
  // 1. Ejecuta AulaGuard preflight (en mode observe_only por defecto)
  const preflight = evaluateAulaGuardPreflight(input.serverContext);

  // 2. En observe_only, no bloquea ni rechaza.
  // En el futuro, si preflight.providerExecutionAllowedByCurrentMode es falso, lanzaríamos un error aquí.
  
  // 3. Llama execute exactamente una vez
  return await input.execute();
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
    execute: () => runAiGateway(request)
  });
}
