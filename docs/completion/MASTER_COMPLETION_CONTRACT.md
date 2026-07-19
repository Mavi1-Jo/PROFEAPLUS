# MASTER COMPLETION CONTRACT

## 0.1 Fuente de verdad inicial

Estado canónico esperado antes de comenzar:
Proyecto: Profe A+
Rama esperada: release/pilot-candidate-18-7
HEAD esperado: 5fb79586c131006c0558831aaec23214a414548c
Commit de código AulaGuard certificado: 3424e0e0e8aeacebc5a2606ce2f6f0257290b10e

## 0.2 Objetivo global de todas las COMPLETION

Dejar Profe A+ completamente funcional, coherente, seguro, testeado y auditable, corrigiendo todos los hallazgos de la auditoría de cumplimiento.

No agregar funciones nuevas que no sean necesarias para:
- completar una funcionalidad ya prometida;
- eliminar una falsedad funcional;
- corregir privacidad o seguridad;
- unificar arquitectura;
- completar pagos;
- completar pruebas;
- corregir UX engañosa;
- preparar el release final.

## 0.3 Principios obligatorios del producto

Profe A+ es un SaaS educativo para docentes.

La IA:
- apoya al profesor;
- no reemplaza su criterio;
- genera borradores;
- nunca toma decisiones pedagógicas irreversibles;
- exige revisión docente antes de guardar o publicar resultados sensibles.

La interfaz debe:
- ser simple;
- usar lenguaje docente;
- evitar jerga técnica;
- evitar nombres de proveedores;
- evitar números de prompts;
- evitar mensajes falsos de éxito;
- evitar mostrar funciones que no existen.

Nombre visible correcto:
Profe A+

No mostrar al usuario:
PROFEA+
Profea+
PROFEA A+
PROFEA PLUS
PROFEA
PROMPT 15.5
números internos de prompts
Gemini
GEMINI_API_KEY
Vercel
Supabase
LangGraph
AulaGuard
créditos
saldo
recargas
costo por operación
comprar créditos
Plan Aula
Plan Avanza
Plan Potencia
Pro
Premium
Legacy
Ahorro
Estándar
Completo

Modos visibles permitidos:
Rápido
Recomendado
Avanzado

Modelo comercial vigente:
Free
Profe A+ — USD 22/mes

No vender créditos ni recargas.

## 0.4 Reglas técnicas obligatorias

- No modificar Production.
- No desplegar a Production.
- No ejecutar migraciones remotas.
- No modificar Supabase remoto.
- No modificar datos reales.
- No ejecutar webhooks reales.
- No crear pagos reales.
- No mostrar ni copiar secretos.
- No modificar `.env` reales.
- No hacer push.
- No crear pull request.
- No hacer merge.
- No hacer rebase.
- No hacer cherry-pick.
- No usar `git reset --hard`.
- No usar `git clean -fd`.
- No borrar trabajo previo del usuario.
- No ocultar fallos con mocks.
- No reemplazar errores por falsos éxitos.
- No dejar `TODO`, stubs o placeholders en funciones visibles.
- No marcar un punto como aprobado solo porque compila.
- No ampliar AulaGuard.
- No activar enforcement de AulaGuard.
- No activar persistencia privada de AulaGuard.
- No reconstruir módulos completos si basta una corrección puntual.
- No cambiar contratos públicos sin documentar y actualizar todos sus consumidores.

## 0.5 Regla sobre archivos sin valor

El usuario solicita eliminar basura del proyecto, pero solo se puede borrar un archivo cuando se demuestra que cumple **todas** estas condiciones:
1. No está importado.
2. No está referenciado por código, tests, scripts, documentación, configuración o CI.
3. No es una migración.
4. No es evidencia necesaria de auditoría o seguridad.
5. No es documentación canónica vigente.
6. No es necesario para reproducir un release.
7. Es: un duplicado exacto; un archivo generado accidentalmente; una caché; un log local; un artefacto temporal; un archivo vacío; una copia claramente obsoleta cuyo contenido ya existe íntegramente en otra fuente canónica.
8. Su eliminación no cambia comportamiento, build, tests ni trazabilidad.

Nunca borrar en bloque carpetas como:
docs/
tests/
scripts/
supabase/migrations/
src/

Antes de borrar cada archivo, registrar: ruta, tipo, tamaño, hash, razón, búsqueda de referencias, riesgo.

## 0.6 Regla de persistencia

Toda pantalla que indique "guardado", "creado", "actualizado", "eliminado", "publicado" o "archivado" debe demostrar una operación real y verificable.

Está prohibido:
```ts
return [];
return { success: true };
return;
```
cuando la UI presenta la función como operativa.

Si una funcionalidad todavía no puede persistir correctamente:
- debe fallar de manera explícita;
- la UI no debe decir que se guardó;
- debe mostrar una explicación docente y no técnica;
- no debe perder silenciosamente el contenido;
- debe permitir copiar o conservar el borrador local cuando sea razonable.

## 0.7 Regla de IA y privacidad

Antes de enviar contenido a un proveedor IA:
legal guard → ownership → extracción controlada → eliminación de metadata → detección de PII → alias seguro → Data Safety Check → payload mínimo → gateway central → proveedor → resultado como borrador → revisión docente

Nombres, RUT, emails, teléfonos, direcciones, firmas, diagnósticos y datos familiares no deben enviarse sin protección.
Los adjuntos visuales no pueden considerarse seguros solo porque el texto escrito fue sanitizado.

## 0.8 Regla de pagos

Debe existir un único flujo comercial ejecutable:
Free → checkout Profe A+ STAGING → suscripción → entitlement Profe A+

Los endpoints legacy, planes antiguos y recargas no deben seguir ejecutándose.

## 0.9 Regla de evidencia

Cada afirmación del reporte final debe incluir:
- archivo;
- línea o símbolo;
- comando ejecutado;
- resultado;
- evidencia antes/después cuando corresponda.

No declarar “APROBADO” sin evidencia.
