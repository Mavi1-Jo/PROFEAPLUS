# PROFE A+ — PRODUCTION RECEIVING ENGINEER GUIDE

**Document Version**: 1.0.0  
**Date**: 2026-08-30  
**Target Audience**: Receiving Colleague / Production Operations Engineer  
**Status**: ACTIVE RUNBOOK FOR PRODUCTION GO-LIVE  

---

## 1. HANDOFF BOUNDARY & RESPONSIBILITIES

Jorge's technical scope (100% complete) delivered:
- Fully functional Next.js/React product codebase.
- Fully verified 52-migration schema applied on staging `jbwbmdvuqxiladqdtjcq`.
- Multi-tenant isolation, RLS policies, fail-closed AI usage quotas, and ephemeral attachment handling.

The receiving engineer owns the following production provisioning tasks:
1. Production Supabase project creation and migration replay.
2. Production Vercel project deployment and custom domain linking.
3. Production Mercado Pago live credentials (`APP_USR-...`) configuration.
4. Production smoke testing and real charging activation.

---

## 2. STEP-BY-STEP PRODUCTION DEPLOYMENT RUNBOOK

### Step 1: Provision Production Supabase Project
1. Create a new hosted Supabase project in the desired production AWS region (e.g. `us-east-1` or `sa-east-1`).
2. Link the Supabase CLI to the production project:
   ```bash
   npx supabase link --project-ref <PROD_PROJECT_REF>
   ```
3. Apply all 52 certified migrations in sequence:
   ```bash
   npx supabase db push --project-ref <PROD_PROJECT_REF> --include-all
   ```
4. Verify migration count is exactly 52:
   ```bash
   npx supabase migration list --project-ref <PROD_PROJECT_REF>
   ```
5. Ensure storage buckets exist and are private:
   - `test-prep-exports` (Private)
   - `grading-private-attachments` (Private)

### Step 2: Configure Production Environment in Vercel
1. Create a new project in Vercel linked to the certified repository branch (`repair/postaudit-2026-08-22` or `main` once merged).
2. Set the following required environment variables (see `.env.example`):
   - `NEXT_PUBLIC_SUPABASE_URL`: `https://<PROD_PROJECT_REF>.supabase.co`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`: `<PROD_ANON_KEY>`
   - `SUPABASE_SERVICE_ROLE_KEY`: `<PROD_SERVICE_ROLE_KEY>`
   - `DATABASE_URL`: Transaction pooler URI (`postgresql://postgres.<PROD_PROJECT_REF>:<PASSWORD>@aws-0-<REGION>.pooler.supabase.com:6543/postgres?pgbouncer=true`)
   - `GEMINI_API_KEY`: Google AI Studio production API key
   - `NEXT_PUBLIC_SITE_URL`: Production URL (e.g. `https://profeaplus.cl`)
   - `APP_URL`: Production URL (e.g. `https://profeaplus.cl`)
   - `NODE_ENV`: `production`
   - `VERCEL_ENV`: `production`
   - `AULAGUARD_FORCE_OBSERVE_ONLY`: `true`

### Step 3: Configure Production Mercado Pago Integration
1. Obtain production credentials from Mercado Pago Developers Dashboard:
   - Live Access Token (`MP_ACCESS_TOKEN` starts with `APP_USR-`)
   - Webhook Secret (`MP_WEBHOOK_SECRET`)
2. Configure webhook URL in Mercado Pago Dashboard:
   - URL: `https://<YOUR_PRODUCTION_DOMAIN>/api/payments/webhook`
   - Events: Payment creation, subscription updates.
3. Ensure `NEXT_PUBLIC_ENABLE_MP_STAGING_CHECKOUT` is set to `false` in production.

### Step 4: Verification & Production Smoke Test
Execute a controlled end-to-end smoke test on production:
1. Register a teacher account and confirm email verification.
2. Create a course, add students, and generate an evaluation.
3. Test AI report generation (verifies Gemini integration and `profea_check_and_reserve_ai_usage` routine).
4. Perform a real subscription checkout ($22/mo or CLP 22,000/mo) via Mercado Pago.
5. Verify subscription webhook unlocks the `profea_plus` entitlement and grants access to unlimited monthly planning.
