import { test, expect } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';

// Environment variables must be set
const {
  SMOKE_PREVIEW_URL,
  SMOKE_TEST_EMAIL,
  SMOKE_TEST_PASSWORD,
  NEXT_PUBLIC_SUPABASE_URL,
  NEXT_PUBLIC_SUPABASE_ANON_KEY
} = process.env;

test.describe('AI Gateway Metrics Smoke Test', () => {
  let supabase: ReturnType<typeof createClient>;
  let userId: string;

  test.beforeAll(async () => {
    // 1. Validate variables exist (without logging them)
    const missing = [];
    if (!SMOKE_PREVIEW_URL) missing.push('SMOKE_PREVIEW_URL');
    if (!SMOKE_TEST_EMAIL) missing.push('SMOKE_TEST_EMAIL');
    if (!SMOKE_TEST_PASSWORD) missing.push('SMOKE_TEST_PASSWORD');
    if (!NEXT_PUBLIC_SUPABASE_URL) missing.push('NEXT_PUBLIC_SUPABASE_URL');
    if (!NEXT_PUBLIC_SUPABASE_ANON_KEY) missing.push('NEXT_PUBLIC_SUPABASE_ANON_KEY');
    
    if (missing.length > 0) {
      throw new Error(`Faltan variables de entorno: ${missing.join(', ')}`);
    }

    // 2. Security Blocks
    if (!SMOKE_PREVIEW_URL!.includes('vercel.app')) {
      throw new Error('SMOKE_PREVIEW_URL no parece una URL de preview válida (vercel.app)');
    }
    if (SMOKE_PREVIEW_URL!.includes('profeaplus.com') || SMOKE_PREVIEW_URL!.includes('profeaplus.cl')) {
      throw new Error('Bloqueado: SMOKE_PREVIEW_URL parece ser Production.');
    }
    if (!NEXT_PUBLIC_SUPABASE_URL!.includes('giasausvuiyuygmiriyn.supabase.co')) {
      throw new Error('Bloqueado: NEXT_PUBLIC_SUPABASE_URL no apunta a STAGING (giasausvuiyuygmiriyn).');
    }
    if (NEXT_PUBLIC_SUPABASE_URL!.includes('pajhtlpltxbaobkuxajm.supabase.co')) {
      throw new Error('Bloqueado: NEXT_PUBLIC_SUPABASE_URL apunta a PRODUCTION (pajhtlpltxbaobkuxajm).');
    }

    // 3. Create Supabase client
    supabase = createClient(NEXT_PUBLIC_SUPABASE_URL!, NEXT_PUBLIC_SUPABASE_ANON_KEY!);

    // 4. Login with test user
    const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
      email: SMOKE_TEST_EMAIL!,
      password: SMOKE_TEST_PASSWORD!,
    });

    if (authError || !authData.user) {
      throw new Error(`Login falló para el usuario test. Revisa credenciales.`);
    }

    userId = authData.user.id;
    // Confirm test user without printing full ID
    console.log(`Usuario test autenticado (ID: ...${userId.slice(-6)})`);
  });

  test('generates an AI question and logs metrics to staging', async ({ page }) => {
    // 6. Consult metrics before
    const { data: beforeData, error: beforeError } = await supabase
      .from('ai_gateway_metrics')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(10);

    if (beforeError) {
      throw new Error(`Error al leer ai_gateway_metrics antes: ${beforeError.message}`);
    }

    const metricsBefore = beforeData ? beforeData.length : 0;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const latestBeforeId = beforeData && (beforeData as any[]).length > 0 ? (beforeData as any[])[0].id : null;
    
    console.log(`Métricas previas detectadas por RLS: ${metricsBefore}`);

    // 7. Open Preview
    await page.goto(SMOKE_PREVIEW_URL!);
    
    // 8. Login via UI
    await page.goto(`${SMOKE_PREVIEW_URL}/login`);
    await page.fill('[data-testid="login-email"]', SMOKE_TEST_EMAIL!);
    await page.fill('[data-testid="login-password"]', SMOKE_TEST_PASSWORD!);
    await page.click('[data-testid="login-submit"]');
    
    // Wait for successful login (navigates to /app)
    await expect(page).toHaveURL(/.*\/app/);
    
    // 9. Execute AI safe action
    await page.goto(`${SMOKE_PREVIEW_URL}/app/banco-preguntas`);
    
    // Wait for UI to load
    await page.waitForSelector('[data-testid="ai-smoke-generate-accordion"]');
    
    // Expand accordion
    await page.click('[data-testid="ai-smoke-generate-accordion"]');
    
    // Fill AI inputs
    const subject = "Genera una estrategia pedagógica general para reforzar comprensión lectora en 5° básico, sin nombres ni datos personales.";
    await page.fill('[data-testid="ai-smoke-input"]', subject);
    
    // Submit
    await page.click('[data-testid="ai-smoke-generate-button"]');
    
    // 10. Wait for results
    // The button shows a loader, then the result appears
    await expect(page.locator('[data-testid="ai-smoke-result"]').first()).toBeVisible({ timeout: 60000 });
    
    console.log("Acción IA completada exitosamente en UI.");

    // Give it a brief moment for background telemetry flush to finish (best-effort)
    await page.waitForTimeout(3000);

    // 11. Consult metrics after
    const { data: afterData, error: afterError } = await supabase
      .from('ai_gateway_metrics')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(10);

    if (afterError) {
      throw new Error(`Error al leer ai_gateway_metrics después: ${afterError.message}`);
    }

    const metricsAfter = afterData ? afterData.length : 0;
    
    console.log(`Métricas detectadas por RLS después: ${metricsAfter}`);
    
    // 12. Validations
    expect(metricsAfter).toBeGreaterThan(metricsBefore);
    
    // Get the new row
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const newRow = (afterData as any[])![0];
    
    // Validate it's actually a new row
    if (latestBeforeId) {
      expect(newRow.id).not.toBe(latestBeforeId);
    }
    
    expect(newRow.provider).toBe('gemini');
    expect(newRow.estimated_total_tokens).toBeGreaterThanOrEqual(0);
    expect(newRow.estimated_cost_usd).toBeGreaterThanOrEqual(0);
    expect(newRow.latency_ms).toBeGreaterThanOrEqual(0);
    expect(newRow.success).toBe(true);

    // 13. Validate no forbidden fields exist in the returned row
    const forbiddenKeys = [
      'prompt', 'output', 'raw', 'response', 'student_id', 
      'course_id', 'institution_id', 'student_name', 'guardian', 
      'rut', 'email', 'phone', 'document'
    ];
    
    for (const key of forbiddenKeys) {
      expect(newRow).not.toHaveProperty(key);
    }
    
    console.log("Fila de métricas IA validada exitosamente en la base de datos.");
  });
});
