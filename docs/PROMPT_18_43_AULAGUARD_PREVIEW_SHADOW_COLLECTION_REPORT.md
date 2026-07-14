# PROMPT 18.43 — Store server-only y activación de colección shadow exclusivamente en Preview

## 1. Objetivo
Activar el store privado de evidencia AulaGuard únicamente en la rama Preview. **[BLOQUEADO]**

## 2. Estado base
- Rama: release/pilot-candidate-18-7
- Commit inicial verificado: e90c4eda39fe3d85d08ba4d681154fa93d48d6c8
- Working tree: limpio.

## 3. Identificación del proyecto
- Proyecto staging limpio enlazado: `profeaplus-staging-clean-20260714` (ref `jbwbmd...tjcq`).

## 4. Bloqueo Técnico Encontrado
La arquitectura actual de AulaGuard en el repositorio no permite activar la recolección de evidencia shadow **únicamente mediante configuración segura** (variables de entorno de Vercel). 

Al auditar el código fuente, se descubrió que los flags que controlan la activación se encuentran **hardcodeados en el código fuente**, y no existe vinculación con `process.env`:

- En `src/lib/ai-orchestration/aulaguard/operational-evidence/private-persistence-constants.ts`: 
  `export const AULAGUARD_PRIVATE_PERSISTENCE_ENABLED = false;`
- En `src/lib/ai-orchestration/aulaguard/operational-evidence/private-persistence-resolver.ts`:
  `const isDeployed = false; // hardcoded para 18.41`

Dado que las instrucciones prohíben estrictamente modificar el código fuente (`src/**`), no es posible activar la persistencia sin romper la regla: *Si la arquitectura existente no permite activarlo únicamente mediante configuración segura: detenerse, no modificar código, no improvisar una solución, reportar el bloqueo*.

## 5. Cambios aplicados
- Ninguno. La ejecución fue detenida exitosamente tras el preflight y la auditoría de configuración.
- El proyecto Supabase remoto (Staging limpio y Production) se mantuvo intacto.
- Las variables de entorno en Vercel (Production y Preview) se mantuvieron intactas.

## 6. Riesgos residuales
- Ninguno. El sistema sigue completamente inalterado y en su estado seguro (observación sin persistencia).

## 7. Próximo paso
- PROMPT 18.43B — Refactorizar constantes hardcodeadas de AulaGuard hacia variables de entorno seguras, permitiendo la inyección de configuración sin tocar el código productivo directamente.
