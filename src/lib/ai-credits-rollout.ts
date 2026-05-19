// Server-only rollout flags for AI Credits.
// Do not import from client components.

/**
 * Controls whether the AI Credits engine is enforced for new credit reservations.
 *
 * When false (default), ALL AI operations use the legacy usage system even if
 * the credit engine migrations are already applied in the database.
 * This prevents users from being blocked with INSUFFICIENT_CREDITS the moment
 * migrations land, before monthly grants have been issued.
 *
 * Activation checklist (do NOT enable before all items are done):
 *   1. Migrations applied in Supabase production (both SQL files).
 *   2. Monthly grants verified for existing paid users.
 *   3. AI Credits UI bar and confirmation modal deployed.
 *   4. Set AI_CREDITS_ENFORCEMENT_ENABLED=true in Vercel environment variables.
 *   5. Redeploy.
 */
export function isAiCreditsEnforcementEnabled(): boolean {
  return process.env.AI_CREDITS_ENFORCEMENT_ENABLED === "true";
}

/**
 * Controls whether the AI Credits UI bar is shown globally.
 *
 * Independent from enforcement: the bar can be visible for internal testing
 * before enforcement is activated. When false (default), the bar is hidden
 * and no credit balance queries are made.
 *
 * To enable: set AI_CREDITS_UI_ENABLED=true in Vercel environment variables.
 * Safe to enable before enforcement is active (UI will show balance to paid users
 * once enforcement is on; otherwise stays hidden with reason: legacy_mode).
 */
export function isAiCreditsUiEnabled(): boolean {
  return process.env.AI_CREDITS_UI_ENABLED === "true";
}
