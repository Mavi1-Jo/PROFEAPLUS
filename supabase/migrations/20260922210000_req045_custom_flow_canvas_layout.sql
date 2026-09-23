-- ====================================================================
-- MIGRATION: 20260922210000_req045_custom_flow_canvas_layout.sql
-- PURPOSE: Visual Flow Builder Layout Persistence (REQ-045)
-- GUARANTEES:
-- 1. Adds canvas_layout JSONB to automation_definitions and automation_definition_versions.
-- 2. Preserves strict contract validation on trigger, condition_tree, and action_steps.
-- 3. Enables lossless visual sequence roundtrip without violating engine JSON schema constraints.
-- 4. Inherits existing RLS policies on automation tables.
-- ====================================================================

ALTER TABLE public.automation_definitions
    ADD COLUMN IF NOT EXISTS canvas_layout JSONB;

ALTER TABLE public.automation_definition_versions
    ADD COLUMN IF NOT EXISTS canvas_layout JSONB;

COMMENT ON COLUMN public.automation_definitions.canvas_layout IS 'Visual drag-and-drop / sequence editor canvas layout metadata (REQ-045)';
COMMENT ON COLUMN public.automation_definition_versions.canvas_layout IS 'Frozen visual layout metadata for this version (REQ-045)';
