-- Migration: Private Grading Attachments (C06-R3)
-- Description: Creates private owner-scoped grading attachments table, bucket, and RLS policies.

-- 1. Create storage bucket for private grading attachments if not exists
insert into storage.buckets (id, name, public, allowed_mime_types, file_size_limit)
values (
  'grading-private-attachments',
  'grading-private-attachments',
  false,
  array['image/png', 'image/jpeg', 'application/pdf'],
  10485760
)
on conflict (id) do update set
  public = false,
  allowed_mime_types = array['image/png', 'image/jpeg', 'application/pdf'],
  file_size_limit = 10485760;

-- 2. Create private_grading_attachments table
create table if not exists public.private_grading_attachments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  course_id uuid not null references public.courses(id) on delete cascade,
  student_id uuid null references public.students(id) on delete set null,
  evaluation_id uuid null references public.evaluations(id) on delete set null,
  storage_bucket text not null default 'grading-private-attachments',
  storage_path text not null unique,
  declared_mime_type text not null,
  size_bytes bigint not null,
  sha256 text null,
  status text not null check (status in ('pending_upload', 'uploaded', 'processing', 'processed', 'failed', 'expired')),
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  processed_at timestamptz null
);

-- Index for owner-scoped lookups, status filtering, and expiration cleanup
create index if not exists idx_private_grading_attachments_user_status_exp
  on public.private_grading_attachments (user_id, status, expires_at);

create index if not exists idx_private_grading_attachments_course
  on public.private_grading_attachments (course_id);

-- Enable Row Level Security (RLS)
alter table public.private_grading_attachments enable row level security;

-- 3. RLS Policies on private_grading_attachments table (Owner-Only)
drop policy if exists "Users can select own private grading attachments" on public.private_grading_attachments;
create policy "Users can select own private grading attachments"
  on public.private_grading_attachments
  for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own private grading attachments" on public.private_grading_attachments;
create policy "Users can insert own private grading attachments"
  on public.private_grading_attachments
  for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own private grading attachments" on public.private_grading_attachments;
create policy "Users can update own private grading attachments"
  on public.private_grading_attachments
  for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own private grading attachments" on public.private_grading_attachments;
create policy "Users can delete own private grading attachments"
  on public.private_grading_attachments
  for delete
  using (auth.uid() = user_id);

-- 4. Storage Objects RLS Policies for grading-private-attachments bucket (Owner-Only)
drop policy if exists "Users can select own private storage attachments" on storage.objects;
create policy "Users can select own private storage attachments"
  on storage.objects for select
  using (
    bucket_id = 'grading-private-attachments'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Users can insert own private storage attachments" on storage.objects;
create policy "Users can insert own private storage attachments"
  on storage.objects for insert
  with check (
    bucket_id = 'grading-private-attachments'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Users can update own private storage attachments" on storage.objects;
create policy "Users can update own private storage attachments"
  on storage.objects for update
  using (
    bucket_id = 'grading-private-attachments'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'grading-private-attachments'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Users can delete own private storage attachments" on storage.objects;
create policy "Users can delete own private storage attachments"
  on storage.objects for delete
  using (
    bucket_id = 'grading-private-attachments'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
