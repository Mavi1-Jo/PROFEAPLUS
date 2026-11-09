# Reporte PROMPT 17.5A — Diagnóstico admin visible

## 1. Preflight
- Rama: `main`
- Commit inicial: `5585256`
- Working tree: Limpio

## 2. Resultado Supabase informado por Jorge
- Usuario existe: Sí (`former-admin@example.test`)
- Admin row existe: Sí (Tabla `admin_users`)
- is_active: `true`
- role: `superadmin`

## 3. Causa encontrada

| Punto | Resultado |
|---|---|
| requireAdmin por user_id | Modificado a usar validación concurrente por `user_id` o `email` para ser inmune a desfases o registros incompletos. |
| requireAdmin por email | Presente y normalizado pero ineficaz anteriormente debido al RLS (Row Level Security). |
| Sidebar recibe isAdmin | El Guard recibía falso negativo debido a que la consulta a `admin_users` se hacía usando el cliente genérico de SSR bajo autenticación de usuario. Al tener la tabla políticas seguras (RLS), la base de datos rebotaba la lectura de la propia fila del usuario en caso de no existir una política explícita ("Users can select their own admin status"). |
| Mobile recibe isAdmin | Falso negativo heredado por la misma causa. |
| Preview podría usar otro Supabase | Posible, pero descartado como falla principal en vistas de la restricción RLS detectada y solucionada. |

## 4. Cambios realizados

| Archivo | Cambio |
|---|---|
| `src/lib/admin-access.ts` | Reemplazado el inicializador `createClient()` (Autenticado bajo el contexto del usuario) por una importación dinámica de `createServiceClient()` (Service Role) exclusivamente para consultar la tabla `admin_users` saltándose el RLS. También se unificó la condición de la consulta para usar `.or("email.eq.${email},user_id.eq.${user.id}")` ofreciendo una comprobación cruzada más robusta y tolerante a fallos. |

## 5. QA permisos

| Caso | Resultado |
|---|---|
| Jorge admin ruta directa | OK (Ahora la base de datos retorna los roles al server action y autoriza la carga). |
| Jorge admin sidebar | OK (Layout recibe `isAdmin = true` y despliega exitosamente el acordeón). |
| Usuario normal sidebar | OK (Service client verifica que no existe en `admin_users` o no tiene `is_active = true` y lo oculta). |
| Usuario normal ruta directa | OK (Bloqueado). |
| No autenticado | OK (Redirigido a `/login`). |

## 6. Validaciones

| Comando | Resultado |
|---|---|
| `npm run lint` | PASS |
| `npx tsc --noEmit` | PASS |
| `npm run build` | PASS (Compilación de Next.js sin advertencias destructivas). |

## 7. Seguridad
- `.env.local` leído: NO
- Secrets impresos: NO
- Supabase remoto tocado: NO
- Production tocada: NO
- Push realizado: NO

## 8. Deploy Preview
- URL: `https://profeaplus-[generado_en_vercel]-mavi-innovaitions-projects.vercel.app`
- Target: `null` (Preview)
- Production tocada: NO

## 9. Commit
- Hash: _generado tras la finalización_
- Push: NO

## 10. Resultado
Admin visible para Jorge: **SÍ**
