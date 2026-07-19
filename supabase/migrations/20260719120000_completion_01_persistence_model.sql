-- COMPLETION-01: Persistence Model
-- Creates canonical tables for rubrics, pedagogical reports, and grading records.
-- Alters student_memories to support draft/approval workflow.

-- 1. Teacher Rubrics
create table if not exists public.teacher_rubrics (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade,
    course_id uuid references public.courses(id) on delete cascade,
    title text not null,
    description text,
    criteria_json jsonb not null default '[]'::jsonb,
    total_score numeric(5,2),
    status text not null default 'active' check (status in ('draft', 'active', 'archived')),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    archived_at timestamptz
);

create index teacher_rubrics_user_id_idx on public.teacher_rubrics (user_id);

alter table public.teacher_rubrics enable row level security;
alter table public.teacher_rubrics force row level security;

create policy "Users can view their own teacher rubrics" on public.teacher_rubrics for select using (auth.uid() = user_id);
create policy "Users can insert their own teacher rubrics" on public.teacher_rubrics for insert with check (
    auth.uid() = user_id and
    (course_id is null or exists (select 1 from public.courses where id = course_id and user_id = auth.uid()))
);
create policy "Users can update their own teacher rubrics" on public.teacher_rubrics for update using (auth.uid() = user_id) with check (
    auth.uid() = user_id and
    (course_id is null or exists (select 1 from public.courses where id = course_id and user_id = auth.uid()))
);
create policy "Users can delete their own teacher rubrics" on public.teacher_rubrics for delete using (auth.uid() = user_id);

drop trigger if exists set_teacher_rubrics_updated_at on public.teacher_rubrics;
create trigger set_teacher_rubrics_updated_at
  before update on public.teacher_rubrics
  for each row execute function public.set_updated_at();

-- 2. Pedagogical Reports
create table if not exists public.pedagogical_reports (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade,
    course_id uuid not null references public.courses(id) on delete cascade,
    student_id uuid references public.students(id) on delete cascade,
    report_type text not null,
    title text not null,
    period text,
    source_summary text,
    draft_content text,
    teacher_edited_content text,
    status text not null default 'draft' check (status in ('draft', 'approved', 'archived')),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    approved_at timestamptz,
    archived_at timestamptz,
    constraint content_required_if_approved check (status != 'approved' or teacher_edited_content is not null)
);

create index pedagogical_reports_user_id_idx on public.pedagogical_reports (user_id);
create index pedagogical_reports_course_id_idx on public.pedagogical_reports (course_id);
create index pedagogical_reports_student_id_idx on public.pedagogical_reports (student_id);

alter table public.pedagogical_reports enable row level security;
alter table public.pedagogical_reports force row level security;

create policy "Users can view their own pedagogical reports" on public.pedagogical_reports for select using (auth.uid() = user_id);
create policy "Users can insert their own pedagogical reports" on public.pedagogical_reports for insert with check (
    auth.uid() = user_id and
    (course_id is null or exists (select 1 from public.courses where id = course_id and user_id = auth.uid())) and
    (student_id is null or exists (select 1 from public.students where id = student_id and user_id = auth.uid()))
);
create policy "Users can update their own pedagogical reports" on public.pedagogical_reports for update using (auth.uid() = user_id) with check (
    auth.uid() = user_id and
    (course_id is null or exists (select 1 from public.courses where id = course_id and user_id = auth.uid())) and
    (student_id is null or exists (select 1 from public.students where id = student_id and user_id = auth.uid()))
);
create policy "Users can delete their own pedagogical reports" on public.pedagogical_reports for delete using (
    auth.uid() = user_id and status != 'approved'
);

drop trigger if exists set_pedagogical_reports_updated_at on public.pedagogical_reports;
create trigger set_pedagogical_reports_updated_at
  before update on public.pedagogical_reports
  for each row execute function public.set_updated_at();

-- 3. Grading Records (Correcciones)
create table if not exists public.grading_records (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade,
    course_id uuid not null references public.courses(id) on delete cascade,
    student_id uuid not null references public.students(id) on delete cascade,
    evaluation_id uuid not null references public.evaluations(id) on delete cascade,
    submission_id uuid references public.assessment_submissions(id) on delete set null,
    rubric_id uuid references public.teacher_rubrics(id) on delete restrict,
    input_type text not null,
    teacher_instructions text,
    ai_draft_feedback text,
    teacher_edited_feedback text,
    suggested_score numeric(5,2) check (suggested_score >= 0),
    approved_score numeric(5,2) check (approved_score >= 0),
    status text not null default 'draft' check (status in ('draft', 'reviewed', 'approved', 'archived')),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    approved_at timestamptz,
    archived_at timestamptz,
    constraint grading_records_approved_check check (status != 'approved' or approved_at is not null)
);

create index grading_records_user_id_idx on public.grading_records (user_id);
create index grading_records_course_id_idx on public.grading_records (course_id);
create index grading_records_student_id_idx on public.grading_records (student_id);
create index grading_records_evaluation_id_idx on public.grading_records (evaluation_id);
create index grading_records_status_idx on public.grading_records (status);

alter table public.grading_records enable row level security;
alter table public.grading_records force row level security;

create policy "Users can view their own grading records" on public.grading_records for select using (auth.uid() = user_id);
create policy "Users can insert their own grading records" on public.grading_records for insert with check (
    auth.uid() = user_id and
    (course_id is null or exists (select 1 from public.courses where id = course_id and user_id = auth.uid())) and
    (student_id is null or exists (select 1 from public.students where id = student_id and user_id = auth.uid())) and
    (evaluation_id is null or exists (select 1 from public.evaluations where id = evaluation_id and user_id = auth.uid())) and
    (submission_id is null or exists (select 1 from public.assessment_submissions where id = submission_id and user_id = auth.uid())) and
    (rubric_id is null or exists (select 1 from public.teacher_rubrics where id = rubric_id and user_id = auth.uid()))
);
create policy "Users can update their own grading records" on public.grading_records for update using (auth.uid() = user_id) with check (
    auth.uid() = user_id and
    (course_id is null or exists (select 1 from public.courses where id = course_id and user_id = auth.uid())) and
    (student_id is null or exists (select 1 from public.students where id = student_id and user_id = auth.uid())) and
    (evaluation_id is null or exists (select 1 from public.evaluations where id = evaluation_id and user_id = auth.uid())) and
    (submission_id is null or exists (select 1 from public.assessment_submissions where id = submission_id and user_id = auth.uid())) and
    (rubric_id is null or exists (select 1 from public.teacher_rubrics where id = rubric_id and user_id = auth.uid()))
);
create policy "Users can delete their own grading records" on public.grading_records for delete using (auth.uid() = user_id);

drop trigger if exists set_grading_records_updated_at on public.grading_records;
create trigger set_grading_records_updated_at
  before update on public.grading_records
  for each row execute function public.set_updated_at();

-- 4. Grading Records RPC
create or replace function public.approve_grading_record(
    p_record_id uuid,
    p_approved_score numeric
) returns void as $$
declare
    v_owner_id uuid;
    v_status text;
    v_course_id uuid;
    v_student_id uuid;
    v_evaluation_id uuid;
    v_uid uuid := auth.uid();
begin
    if v_uid is null then
        raise exception 'Unauthorized';
    end if;

    select user_id, status, course_id, student_id, evaluation_id
    into v_owner_id, v_status, v_course_id, v_student_id, v_evaluation_id
    from public.grading_records
    where id = p_record_id for update;

    if not found then
        raise exception 'Record not found';
    end if;

    if v_owner_id != v_uid then
        raise exception 'Forbidden';
    end if;

    if v_status = 'approved' then
        return; -- Idempotent
    end if;

    update public.grading_records
    set status = 'approved',
        approved_score = p_approved_score,
        approved_at = now()
    where id = p_record_id;

    insert into public.gradebook_entries (user_id, course_id, student_id, evaluation_id, grade, status)
    values (v_uid, v_course_id, v_student_id, v_evaluation_id, p_approved_score, 'published')
    on conflict (evaluation_id, student_id) do update
    set grade = p_approved_score, status = 'published', updated_at = now();
end;
$$ language plpgsql security invoker;

-- 5. Student Memories Updates
alter table public.student_memories drop constraint if exists student_memories_student_id_key;

alter table public.student_memories 
    add column if not exists status text not null default 'approved' check (status in ('draft', 'approved', 'superseded', 'archived')),
    add column if not exists draft_content_json jsonb,
    add column if not exists approved_at timestamptz,
    add column if not exists superseded_at timestamptz,
    add column if not exists source_references jsonb;

-- Default updated_at trigger for student_memories if missing
drop trigger if exists set_student_memories_updated_at on public.student_memories;
create trigger set_student_memories_updated_at
  before update on public.student_memories
  for each row execute function public.set_updated_at();
