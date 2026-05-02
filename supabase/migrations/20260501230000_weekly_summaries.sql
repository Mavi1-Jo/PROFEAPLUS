-- Phase G: Weekly summaries connected to alerts, tasks, evaluations, and messages

CREATE TABLE IF NOT EXISTS public.weekly_summaries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  week_start date NOT NULL,
  week_end date NOT NULL,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'reviewed', 'archived')),

  -- Deterministic counters (computed at generation time)
  alerts_open integer NOT NULL DEFAULT 0,
  alerts_resolved integer NOT NULL DEFAULT 0,
  alerts_dismissed integer NOT NULL DEFAULT 0,
  tasks_open integer NOT NULL DEFAULT 0,
  tasks_done integer NOT NULL DEFAULT 0,
  tasks_dismissed integer NOT NULL DEFAULT 0,
  evaluations_active integer NOT NULL DEFAULT 0,
  evaluations_closed integer NOT NULL DEFAULT 0,
  messages_sent integer NOT NULL DEFAULT 0,

  -- AI-generated narrative (on-demand)
  narrative_text text,
  narrative_generated_at timestamptz,

  -- Top items snapshots (JSON arrays for display)
  top_open_alerts jsonb DEFAULT '[]',
  top_open_tasks jsonb DEFAULT '[]',

  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT weekly_summaries_unique_week UNIQUE (user_id, week_start, week_end)
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_weekly_summaries_user_week
  ON public.weekly_summaries (user_id, week_start DESC);

CREATE INDEX IF NOT EXISTS idx_weekly_summaries_user_status
  ON public.weekly_summaries (user_id, status);

CREATE INDEX IF NOT EXISTS idx_weekly_summaries_user_created
  ON public.weekly_summaries (user_id, created_at DESC);

-- RLS
ALTER TABLE public.weekly_summaries ENABLE ROW LEVEL SECURITY;

CREATE POLICY "weekly_summaries_select_own"
  ON public.weekly_summaries FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "weekly_summaries_insert_own"
  ON public.weekly_summaries FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "weekly_summaries_update_own"
  ON public.weekly_summaries FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "weekly_summaries_delete_own"
  ON public.weekly_summaries FOR DELETE
  USING (auth.uid() = user_id);
