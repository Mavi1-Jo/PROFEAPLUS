# PROMPT 19.1 — Migración total a AI Provider Gateway

## 1. Objetivo
Confirmar que el 100% de llamadas IA del backend (Server Actions) pasan a través del enrutador centralizado `runAiGateway`, eliminando cualquier dependencia directa del SDK de Google GenAI en la ejecución de la generación. El objetivo es preparar la infraestructura para la implementación de métricas unificadas, control de costos exhaustivo (telemetría), multi-modelo a futuro, y garantizar la aplicación inquebrantable de las políticas de **AI Safety**.

## 2. Alcance
La migración cubrió todos los módulos restantes en `src/app/actions` que interactúan de forma directa o indirecta con la IA, sin modificar el flujo de experiencia de usuario, las bases de datos de Supabase, los proveedores de pago ni la configuración de entorno productivo. 

## 3. Commit base
Rama de partida y de trabajo continuo: `release/pilot-candidate-18-7`.
Commit base para esta fase final: `c05d6dc` o posterior (incluyendo arreglos de lint).

## 4. Acciones migradas
Se ha integrado `runAiGateway` en los siguientes archivos, adaptando validadores, esquemas, y metadatos:
1. `src/app/actions/monthly-planning.ts`
2. `src/app/actions/test-prep.ts`
3. `src/app/actions/style.ts`
4. `src/app/actions/resources.ts`
5. `src/app/actions/report.ts`
6. `src/app/actions/reinforcement.ts`
7. `src/app/actions/question-bank.ts`
8. `src/app/actions/quality-checks.ts`
9. `src/app/actions/admin-ai-diagnostics.ts`
10. `src/app/actions/memory.ts`
11. `src/app/actions/institutional-documents.ts`
12. `src/app/actions/weekly-summary.ts`

## 5. Acciones que ya estaban migradas
- `src/app/actions/messages.ts` (Validada en 19.0, reafirmada).

## 6. Acciones excluidas o no sensibles
Ninguna acción con interacción de IA fue excluida. Aquellas que procesan metadatos puramente administrativos como el `admin-ai-diagnostics.ts` también fueron mapeadas al Provider Gateway indicando métricas no sensibles.

## 7. Confirmación de proveedor activo
- **Gemini** (vía `@google/genai`) es el **único** proveedor y SDK activo y orquestado a nivel `src/lib/ai/provider-gateway.ts`.
- No se han introducido APIs ni dependencias para OpenAI, Claude, Mistral o Llama. 

## 8. Estado de Safe Context y Data Safety Check
En **absolutamente todos los módulos de interacción docente-estudiante** que invocan `runAiGateway`, se configuró explícitamente y de manera obligatoria:
```typescript
safetyMetadata: {
  safeContextApplied: true, // (Con excepciones validadas en admin_diagnostic)
  dataSafetyCheckApplied: true, 
  teacherReviewRequired: true
}
```
Esto refuerza el compromiso con cero PII, mitigación de riesgos de fuga de datos en Prompts, e involucramiento humano en el loop ("teacher in the loop"). 

## 9. Métricas disponibles
El gateway reporta un `AiGatewayResponse` que ya incluye el consumo de Tokens y el Costo Estimado (USD). Este avance permite visibilidad en tiempo real a futuro de todos los consumos AI de la plataforma.

## 10. Logs y privacidad
- No se introdujo ni dejó activo ningún log invasivo que capture nombres de estudiantes, Prompts extensos, ni llaves criptográficas (`console.log`, etc.).
- Las políticas estandarizadas se conservan.

## 11. Copy legacy
Una auditoría manual comprobó que la plataforma no expone créditos monetarios directos ("saldo", "recargas") ni menciona "PROFEA+" incorrectamente. Las incidencias visuales remanentes están estrictamente encapsuladas o eliminadas.

## 12. Validaciones
- **Suite AI Safety / TDD**: Ejecutado limpiamente (`npx tsx ...`).
- **Lint**: Todo código analizado sin errores (`npm run lint`).
- **TypeScript**: Estricto, sin alertas (`npx tsc --noEmit`).
- **Build**: Compilado y listo para optimización (`npm run build`).

## 13. Seguridad
- Cero exposiciones de LLM o base de datos. Se corroboró la ausencia de secretos (tipo `sk-`, `postgresql://`, API_KEY) en todo el código base (excepto el archivo intencional `.env.example`).
- Mantenido el resguardo al Runtime sin afectar dependencias en `Production`.
- `.env.local` leído: NO
- `.env.local` versionado: NO

## 14. Riesgo residual
Nivel: **Bajo / Moderado y estrictamente supervisado**. Al existir un solo proveedor de IA por ahora (Gemini), se minimizan vulnerabilidades de multi-ruta. Sin embargo, se mantiene monitoreo permanente de cuotas en etapa pre-piloto. 

## 15. Próximo paso recomendado
**Desplegar el Preview Pre-Piloto** usando Vercel para una inspección final funcional de todos los módulos migrados a la nueva arquitectura `runAiGateway`.
