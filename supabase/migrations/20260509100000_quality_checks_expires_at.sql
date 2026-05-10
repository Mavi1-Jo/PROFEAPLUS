-- Adds optional expires_at column to quality_checks for future TTL enforcement.
-- Existing rows are not modified. New checks can set expires_at at creation time.
-- A draft quality_check with expires_at < now() is eligible for archival.

alter table public.quality_checks
  add column if not exists expires_at timestamptz;

create index if not exists idx_quality_checks_expires_at
  on public.quality_checks(user_id, expires_at)
  where expires_at is not null;

create index if not exists idx_quality_checks_status_created_at
  on public.quality_checks(user_id, status, created_at);
