# CURSOR_RULES — Reglas estrictas del agente (v1)

Estas reglas existen para que el agente (Cursor) construya el proyecto por fases sin romper DB, contratos ni UX.
El agente debe obedecerlas siempre.

---

## 1) Modo de trabajo
1. Trabajar SIEMPRE por fases definidas en `docs/RUNBOOK.md`.
2. Ejecutar SOLO una fase a la vez.
3. No avanzar a la siguiente fase si no se cumplen los gates (lint/typecheck/build y DB ok).
4. Si una fase falla, corregir y repetir hasta pasar.

---

## 2) Cambios permitidos vs prohibidos
### Permitido
- Crear archivos nuevos.
- Agregar código incremental.
- Agregar migraciones nuevas (nunca editar migraciones antiguas aplicadas).
- Mejorar UX sin cambiar estructura principal (menú 4 secciones).

### Prohibido
- Refactor masivo no solicitado.
- Cambiar nombres de columnas existentes en DB.
- Cambiar rutas públicas sin redirecciones.
- Meter features fuera de la fase.
- Inventar credenciales o valores secretos.
- Exponer `SUPABASE_SERVICE_ROLE_KEY` al cliente.

---

## 3) Reglas de base de datos (DB)
1. Todo cambio de DB se hace con migración.
2. No renombrar columnas en MVP.
3. Si hay que cambiar algo:
   - agregar columna nueva
   - backfill
   - dejar la vieja (deprecada) hasta fase de limpieza futura
4. RLS obligatorio:
   - todas las tablas con datos de usuario deben tener políticas
   - no debe existir “fuga” entre usuarios

---

## 4) Reglas de seguridad y secretos
1. `.env.local` nunca se commitea.
2. `.env.example` sí se commitea, con placeholders.
3. Supabase service role solo server-side.
4. Stripe secret y webhook secret solo server-side.
5. Validar firma de webhooks Stripe.

---

## 5) Reglas de calidad (gates)
Después de cada fase, ejecutar:
- `pnpm lint`
- `pnpm typecheck`
- `pnpm build`

Si algo falla: corregir hasta que pase.

---

## 6) Reglas UX del producto
1. Menú máximo 4 secciones:
   - Informes
   - Evaluar
   - Comunicaciones
   - Cursos/Alumnos
2. Cada tarea debe ser wizard 2–4 pasos.
3. Textos simples, tono docente, nada técnico.
4. Mostrar estados claros: cargando / listo / error.
5. Siempre permitir editar antes de guardar/enviar.

---

## 7) Documentación y trazabilidad
1. Al finalizar cada fase:
   - actualizar `docs/CHANGELOG.md` (qué se hizo, comandos ejecutados, estado)
2. Mantener consistencia con `contracts/*`.
3. Si se cambia un contrato, debe ser intencional y documentado en `docs/DECISIONS.md`.

---

## 8) Regla final
Si una decisión no está clara:
- elegir la opción más simple que cumpla la fase
- documentar en `docs/DECISIONS.md`
