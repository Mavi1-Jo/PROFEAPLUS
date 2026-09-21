-- P0-02: Expand alert_type and teacher_task_type check constraints for multi-factor early warning

-- 1. Expand alerts_alert_type_check to include 'multi_factor_risk'
ALTER TABLE public.alerts DROP CONSTRAINT IF EXISTS alerts_alert_type_check;
ALTER TABLE public.alerts ADD CONSTRAINT alerts_alert_type_check CHECK (
  alert_type IN (
    'student_absent',
    'missing_submission',
    'pending_grade',
    'pending_review',
    'evaluation_incomplete',
    'multi_factor_risk'
  )
);

-- 2. Expand teacher_tasks_task_type_check to include 'multi_factor_followup'
ALTER TABLE public.teacher_tasks DROP CONSTRAINT IF EXISTS teacher_tasks_task_type_check;
ALTER TABLE public.teacher_tasks ADD CONSTRAINT teacher_tasks_task_type_check CHECK (
  task_type IN (
    'contact_guardian',
    'review_absence',
    'schedule_makeup',
    'grade_submission',
    'review_pending_feedback',
    'close_evaluation',
    'manual',
    'multi_factor_followup'
  )
);
