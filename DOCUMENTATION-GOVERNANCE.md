# PROFE A+ — GOBERNANZA DE DOCUMENTACIÓN E HISTÓRICO

## 1. Objetivo

El repositorio contiene documentación creada durante distintas etapas de desarrollo, auditoría y remediación.

Parte de esa documentación describe estados que fueron correctos en su fecha pero ya no representan el producto actual.

Esta política busca:
- conservar evidencia útil;
- impedir que documentación antigua se interprete como instrucción vigente;
- evitar reescribir la historia;
- definir una fuente de verdad clara.

## 2. Regla principal

**No eliminar documentación histórica sólo porque quedó obsoleta.**

Puede ser necesaria para:
- entender decisiones;
- investigar regresiones;
- reconstruir auditorías;
- explicar por qué existe un guard;
- comparar arquitecturas antiguas y actuales.

El problema no es que exista documentación antigua.

El problema es tratarla como documentación canónica actual.

## 3. Precedencia

Cuando dos documentos discrepen:

1. evidencia física actual de repo/runtime/DB/tests;
2. instrucción explícita vigente del propietario;
3. `HANDOFF.md`;
4. `AUDIT-CLOSURE.md`;
5. `RUNBOOK.md`;
6. `ENVIRONMENT.md`;
7. documentación más reciente marcada como vigente;
8. documentación histórica.

## 4. Ambigüedades históricas conocidas

La auditoría detectó aproximadamente 27 documentos históricos con referencias antiguas.

### Créditos, wallet y topups

Documentos antiguos pueden describir:
- visible credits;
- recharge balance;
- wallet;
- top-ups;
- costo visible por operación.

No representan el contrato visible vigente.

Contrato actual:
- planes: `Gratis` y `Profe A+`;
- modos AI: `Rápido`, `Recomendado`, `Avanzado`.

### Supabase histórico

Una referencia a:

`pajh...`

no debe interpretarse como el Staging actual.

Staging canónico certificado:

`profeaplus-staging-clean-20260714`

Ref:

`jbwb***jcq`

### Production

Frases antiguas como:
- “Production ready”;
- “100% certified”;
- “ready to deploy”;

deben interpretarse según su fecha y contexto.

La certificación actual **NO autoriza Production deployment**.

### AI legacy

Documentos que describan arquitectura Gemini/direct-provider pueden ser anteriores a AIORCH V4 / Vercel AI Gateway.

No desplazan la arquitectura físicamente presente en el RC actual.

### Migraciones

Conteos antiguos como 44/44, 78/80 u otros son snapshots históricos.

Estado certificado actual de Staging:

`80/80 EXACT_MATCH`

## 5. Cómo marcar un documento histórico cuando vuelva a tocarse

Cuando un documento antiguo se modifique por una razón legítima, añadir arriba:

> **HISTORICAL RECORD — NON-CANONICAL**
> Este documento conserva evidencia de una etapa anterior.
> Para el estado actual consultar `/HANDOFF.md` y `/AUDIT-CLOSURE.md`.

No es obligatorio modificar todos los documentos sólo para añadir esta cabecera si no existe necesidad práctica.

## 6. Qué NO hacer

No:
- borrar informes antiguos para que “todo se vea limpio”;
- cambiar resultados PASS/FAIL antiguos;
- alterar fechas históricas;
- reescribir decisiones antiguas como si nunca hubieran ocurrido;
- sustituir evidencia de auditoría por resúmenes retrospectivos;
- guardar secretos en documentación.

## 7. Archivo futuro

Si el volumen histórico dificulta la navegación, puede usarse una estructura:

```text
docs/
  current/
  archive/
    audits/
    remediation/
    legacy-product/
```

Pero el movimiento debe:
- preservar Git history;
- hacerse en un commit documental separado;
- no mezclarse con cambios de Product;
- ser autorizado por el responsable del repositorio.

## 8. Fuente de verdad mínima para onboarding

Un desarrollador nuevo debería poder leer inicialmente sólo:

1. `/HANDOFF.md`
2. `/ENVIRONMENT.md`
3. `/RUNBOOK.md`
4. `/AUDIT-CLOSURE.md`
5. `/DOCUMENTATION-GOVERNANCE.md`

Después puede consultar `docs/` para contexto.

## 9. Cambios posteriores al RC

Este paquete describe el estado certificado en:

`d9bce9add745b0de9ce60aeca79b17c37a3ff8dd`

Después de nuevos commits:
- el estado físico puede superar este documento;
- actualizar estos archivos si el cambio afecta operaciones o arquitectura;
- no mantener afirmaciones de certificación antigua como si cubrieran automáticamente código nuevo.

## 10. Regla práctica

Si un documento histórico y el código actual discrepan:

**no “arreglar” el código para que coincida con el documento antiguo.**

Primero establecer la intención vigente y obtener evidencia.
