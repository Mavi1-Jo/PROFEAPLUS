# Profe A+ — contexto estable para Antigravity v5.1.2

Este archivo contiene **contratos estables**, no estado vivo de una Stage, HEAD o NEXT_ACTION. Para estado actual consulta `.profea-closure/` y Git.

## Producto vigente
Profe A+ es un SaaS EdTech para docentes, Chile primero y escalable a LATAM. La IA apoya al profesor y produce borradores editables; el profesor revisa/aprueba antes de persistencia pedagógica sensible. No diagnóstico clínico, sanción automática, nota final automática ni comunicación a apoderados sin revisión.

## Comercial
- Gratis / Free.
- Único plan pagado visible: Profe A+ — USD 22/mes.
- No créditos/saldos/recargas/costo por operación visibles.
- Modos: Rápido, Recomendado, Avanzado.
- `runWithProfeaUsage` es la ruta canónica moderna de uso; legacy credits solo compatibilidad no visible/no reactivable.
- MercadoPago oficial, limitado a local/staging hasta autorización. Production bloqueada.

## Privacidad/seguridad
Owner-only, RLS, minimización de datos, legal acceptance server-side donde corresponda. Adjuntos multimodales C06 usan modelo **EPHEMERAL**: no persistir originales ni exigir attachmentId/Storage en el flujo moderno; extracción/OCR/sanitización local antes de Usage/Provider; fail-closed ante autorización, residual PII o confianza insuficiente.

## AulaGuard
Observe_only/shadow/simulate. `activationAllowed=false`, enforcement deshabilitado.

## Cierre
Ruta fija de 12 Stages, no Prompt/Stage 13. No continuar antiguas cadenas de metaverificadores C06. Un fallo/replan/resume permanece en la misma Stage. Decision Loops v5.1.2 son micro-controladores y nunca alteran Closure Engine.

## Control Plane v5.1.2
Aprobación humana de Goal Contract ligada a SHA256; Control Plane y Oracle Infrastructure congelados; único writer = Executor; gates oficiales por controller receipts; reviews con packet/hash; security review high/critical; anti-loop y fail-closed.

## Autoridad documental explícita
`docs/PROJECT_MASTER.md`, README y reportes históricos pueden contener planes/proveedores/planes comerciales antiguos: no gobiernan si contradicen MASTER_DECISIONS, este contexto o la decisión más reciente del owner.

## Stage-aware Project Map
Usa `.agents/config/profea-stage-policy.json`, `.agents/config/profea-requirements.json`, `docs/agent-governance/PROFEA_MODULE_MAP.md` y Skills bajo demanda. No cargues toda la documentación histórica para una tarea focal.
