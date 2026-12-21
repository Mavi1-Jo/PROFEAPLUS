-- PROFEA-717/718: tope mensual de IA en producción.
-- Decisión del Owner (2026-12-21): 100 USD/mes, alerta al 80%.
-- Sin esta fila, reserve_control_plane_budget_rpc rechaza (UNCONFIGURED_BUDGET_POLICY) en production.
-- Staging permanece SIN política (fail-closed).
INSERT INTO public.ai_self_budget_policies (environment, monthly_budget_usd, warning_threshold_pct)
VALUES ('production', 100.00, 80.00)
ON CONFLICT (environment) DO UPDATE
  SET monthly_budget_usd = EXCLUDED.monthly_budget_usd,
      warning_threshold_pct = EXCLUDED.warning_threshold_pct;
