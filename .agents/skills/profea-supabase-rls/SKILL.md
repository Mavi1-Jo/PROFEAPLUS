---
name: profea-supabase-rls
description: Diseña y revisa migraciones Supabase, ownership y RLS para Profe A+. Usar en tablas, RPC, Storage, políticas, Server Actions o aislamiento cross-tenant.
---
# Supabase and RLS
1. Identifica esquema vigente y migraciones relacionadas.
2. Nunca edites una migración aplicada; crea una nueva.
3. Diseña owner_id/relación jerárquica y validación server-side.
4. Habilita RLS y privilegios mínimos.
5. Prueba owner permitido, otro usuario denegado, anónimo denegado y atomicidad si aplica.
6. No ejecutes comandos remotos ni Production.
7. Reporta SQL, políticas, pruebas y riesgos.
