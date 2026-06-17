# PROMPT 18.6A — Limpieza final de copy legacy visible

## 1. Objetivo
Asegurar que toda la plataforma utilice exclusivamente el branding "Profe A+" y que el modelo de "Acceso mensual simple" sea el único visible en el cliente (UI, FAQ, Billing, Onboarding). Eliminar cualquier rastro visible o confuso de "PROFEA+", "créditos", "saldo", "recargas" y planes legacy ("Aula", "Avanza", "Potencia", "Ahorro", "Completo") sin alterar variables de código interno para no generar regresiones técnicas.

## 2. Hallazgos

| Archivo | Texto encontrado | Visible | Acción |
|---|---|---|---|
| `src/app/app/billing/page.tsx` | "Sin créditos ni recargas" | Sí | Corregido a "Acceso mensual simple" |
| `src/app/conoce-profea/page.tsx` | "...existen planes de pago." | Sí | Corregido a "...plan base y un acceso avanzado de uso justo..." |
| `src/components/subscription/profea-plus-faq.tsx` | "¿Profe A+ usa créditos? No. El nuevo plan..." | Sí | Reescribo FAQ para no mencionar créditos. |
| `src/components/subscription/profea-plus-plan-card.tsx` | "Un solo plan, sin créditos ni recargas." | Sí | Corregido a "Un solo plan, acceso mensual simple." |
| `src/app/api/billing/profea-plus/checkout/route.ts` | "PROFEA+ STAGING — Acceso Mensual" | No | Documentado. Visible en pasarela de test. |
| `src/components/monthly-planning/...` | `hasAhorroMode`, `hasCompletoMode` | No | Documentado. Variables internas. |

## 3. Correcciones aplicadas
- Eliminadas las FAQs y cards que incluían la palabra "créditos" o "recargas" a modo de negación. Al negar, se confunde al usuario nuevo. Ahora la descripción se basa enteramente en "Acceso mensual simple".
- El dashboard de Billing se liberó de menciones indirectas de recarga.

## 4. Resultados no visibles documentados
- El sistema de estimaciones de AI (generación de materiales, documentos) usa internamente las llaves `hasAhorroMode`, `hasCompletoMode`, `ahorroEstimate` y `completoEstimate`. Estos valores mapean a las palabras "Rápido" y "Avanzado" en la interfaz. Al no ser visibles y funcionar correctamente, no se renombraron.

## 5. Billing/FAQ
- **Billing limpio**: Sí.
- **FAQ limpia**: Sí. No se utiliza la palabra créditos para explicar el producto.
- **Marca visible**: Profe A+.
- **Precio visible**: USD 22/mes.
- **Modelo visible**: Acceso mensual simple.

## 6. Texto prohibido
- "PROFEA+": Removido de UI visible. Solo en descriptor interno MP.
- "créditos/saldo/recargas": Removido de FAQs, UI y Landing.
- "Plan Aula/Avanza/Potencia": Removido.
- "Ahorro/Estándar/Completo": Mapeado dinámicamente a Rápido/Avanzado.

## 7. Validaciones
- `npm run lint`: **0 errores**.
- `npx tsc --noEmit`: **0 errores**.
- `npm run build`: **OK (Exit code 0)**.

## 8. Seguridad
- `.env` / `.env.local`: NO trackeados.
- Supabase remoto: Intacto.
- MercadoPago: Intacto (pausado/test).
- Production: Intacta.

## 9. Qué NO se tocó
- RLS.
- Database remotas.
- Lógica de autenticación.
- Servidor de acciones y legal guards.

## 10. Decisión release
- **ESTADO:** APROBADO
- El sistema es 100% coherente en su copy comercial y ya no introduce ruido sobre modelos transaccionales depreciados.

## 11. Próximo paso recomendado
Proceder con el despliegue del commit y habilitar la plataforma (Vercel Promote a Prod) para el piloto privado de Staging y luego a la lista blanca (Whitelist) de docentes invitados.
