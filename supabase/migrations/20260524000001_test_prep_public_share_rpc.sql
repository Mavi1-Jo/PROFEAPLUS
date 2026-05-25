-- PROMPT 15.7A — Migración local propuesta (NO APLICAR a STAGING sin autorización)
--
-- Propósito: permitir a rutas públicas (sin usuario autenticado) resolver un
-- share link de test prep por token_hash, sin necesitar service_role.
--
-- Pendiente antes de aplicar:
--   1. Autorización del equipo técnico.
--   2. Definir mecanismo para generar signed URL de Storage sin service_role
--      (pre-firma en creación, Edge Function dedicada, o service_role explícito mínimo).
--   3. Aplicar en STAGING con: supabase db push --linked (solo con autorización).

-- ─── 1. Resolver link por token_hash ─────────────────────────────────────────
--
-- Devuelve datos mínimos de un share link válido.
-- Incluye storage_path para uso futuro en firma de URL (cuando se defina mecanismo).
-- Solo devuelve registro si: token coincide, no revocado, no expirado,
-- documento en estado generado/revisado, export listo y sin borrar.

create or replace function public.profea_resolve_test_prep_share_link(
  p_token_hash text
)
returns table (
  link_id       uuid,
  document_title text,
  subject       text,
  level         text,
  export_id     uuid,
  storage_bucket text,
  storage_path  text,
  expires_at    timestamptz,
  download_count integer
)
language sql
security definer
set search_path = public, storage
as $$
  select
    l.id             as link_id,
    d.title          as document_title,
    d.subject        as subject,
    d.level          as level,
    e.id             as export_id,
    e.storage_bucket as storage_bucket,
    e.storage_path   as storage_path,
    l.expires_at     as expires_at,
    l.download_count as download_count
  from public.test_prep_share_links l
  join public.test_prep_documents d
    on d.id = l.document_id
   and d.user_id = l.user_id
  join public.test_prep_exports e
    on e.id = l.export_id
   and e.document_id = l.document_id
   and e.user_id = l.user_id
  where l.token_hash = p_token_hash
    and l.revoked_at is null
    and (l.expires_at is null or l.expires_at > now())
    and d.status in ('generated', 'reviewed')
    and e.status = 'ready'
    and e.deleted_at is null
  limit 1;
$$;

revoke all on function public.profea_resolve_test_prep_share_link(text) from public;
grant execute on function public.profea_resolve_test_prep_share_link(text) to anon, authenticated;

-- ─── 2. Registrar descarga ────────────────────────────────────────────────────
--
-- Incrementa download_count y actualiza last_accessed_at para un link activo.
-- Validaciones mínimas incluidas para evitar abuso.

create or replace function public.profea_record_test_prep_share_download(
  p_link_id uuid
)
returns void
language sql
security definer
set search_path = public
as $$
  update public.test_prep_share_links
     set download_count   = download_count + 1,
         last_accessed_at = now()
   where id = p_link_id
     and revoked_at is null
     and (expires_at is null or expires_at > now());
$$;

revoke all on function public.profea_record_test_prep_share_download(uuid) from public;
grant execute on function public.profea_record_test_prep_share_download(uuid) to anon, authenticated;
