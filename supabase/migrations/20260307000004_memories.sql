-- Create student_memories table
create table public.student_memories (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade,
    student_id uuid not null references public.students(id) on delete cascade,
    content_json jsonb not null,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    unique(student_id)
);

-- Indices
create index student_memories_user_id_idx on public.student_memories (user_id);

-- Enable RLS
alter table public.student_memories enable row level security;

-- Policies for student_memories
create policy "Users can view their own student memories"
    on public.student_memories for select
    using (auth.uid() = user_id);

create policy "Users can insert their own student memories"
    on public.student_memories for insert
    with check (auth.uid() = user_id);

create policy "Users can update their own student memories"
    on public.student_memories for update
    using (auth.uid() = user_id)
    with check (auth.uid() = user_id);

create policy "Users can delete their own student memories"
    on public.student_memories for delete
    using (auth.uid() = user_id);
