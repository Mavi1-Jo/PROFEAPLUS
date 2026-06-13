import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { resolveUserCreditPlan } from '@/lib/ai-credits-plan-bridge';
import { createServiceClient } from '@/lib/supabase/service';

// Mock the dependencies
vi.mock('@/lib/supabase/service', () => ({
  createServiceClient: vi.fn(),
}));

describe('resolveUserCreditPlan', () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let mockSupabase: any;
  const originalEnv = process.env;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env = { ...originalEnv };

    mockSupabase = {
      auth: {
        admin: {
          getUserById: vi.fn(),
        },
      },
      from: vi.fn().mockReturnThis(),
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn(),
      single: vi.fn(),
    };

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (createServiceClient as any).mockReturnValue(mockSupabase);
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it('should resolve to admin for internal admin email', async () => {
    mockSupabase.auth.admin.getUserById.mockResolvedValue({
      data: { user: { email: 'jorge.vitar.n@gmail.com' } },
    });

    const result = await resolveUserCreditPlan('user-123');

    expect(result).toEqual({
      planType: 'admin',
      source: 'admin_internal',
      rawPlan: 'admin',
      isPaid: true,
      isAdmin: true,
    });
  });

  it('should resolve to admin for env allowlist email', async () => {
    process.env.ADMIN_EMAIL_ALLOWLIST = 'envadmin@example.com,test@example.com';

    mockSupabase.auth.admin.getUserById.mockResolvedValue({
      data: { user: { email: 'envadmin@example.com' } },
    });

    const result = await resolveUserCreditPlan('user-123');

    expect(result).toEqual({
      planType: 'admin',
      source: 'admin_env',
      rawPlan: 'admin',
      isPaid: true,
      isAdmin: true,
    });
  });

  it('should resolve to admin for db admin user', async () => {
    mockSupabase.auth.admin.getUserById.mockResolvedValue({
      data: { user: { email: 'dbadmin@example.com' } },
    });

    // Mock admin_users table check returning true
    mockSupabase.maybeSingle.mockResolvedValueOnce({
      data: { role: 'admin', is_active: true },
    });

    const result = await resolveUserCreditPlan('user-123');

    expect(result).toEqual({
      planType: 'admin',
      source: 'admin_db',
      rawPlan: 'admin',
      isPaid: true,
      isAdmin: true,
    });

    // verify 'from' was called with correct table
    expect(mockSupabase.from).toHaveBeenCalledWith('admin_users');
    expect(mockSupabase.eq).toHaveBeenCalledWith('email', 'dbadmin@example.com');
  });

  it('should fallback to profiles.plan if no email is found (getUserById rejects)', async () => {
    mockSupabase.auth.admin.getUserById.mockRejectedValue(new Error('User not found'));

    // Profiles.plan is aula
    mockSupabase.single.mockResolvedValue({
      data: { plan: 'aula' },
    });

    const result = await resolveUserCreditPlan('user-123');

    expect(result).toEqual({
      planType: 'aula',
      source: 'profile',
      rawPlan: 'aula',
      isPaid: true,
      isAdmin: false,
    });

    // verify profiles table check
    expect(mockSupabase.from).toHaveBeenCalledWith('profiles');
  });

  it('should fallback to profiles.plan if email is found but not in any admin list', async () => {
    mockSupabase.auth.admin.getUserById.mockResolvedValue({
      data: { user: { email: 'regular@example.com' } },
    });

    // admin_users returns null
    mockSupabase.maybeSingle.mockResolvedValueOnce({
      data: null,
    });

    // profiles returns 'potencia'
    mockSupabase.single.mockResolvedValueOnce({
      data: { plan: 'potencia' },
    });

    const result = await resolveUserCreditPlan('user-123');

    expect(result).toEqual({
      planType: 'potencia',
      source: 'profile',
      rawPlan: 'potencia',
      isPaid: true,
      isAdmin: false,
    });
  });

  it('should map legacy plans correctly', async () => {
    mockSupabase.auth.admin.getUserById.mockRejectedValue(new Error('User not found'));

    mockSupabase.single.mockResolvedValue({
      data: { plan: 'premium' },
    });

    const result = await resolveUserCreditPlan('user-123');

    expect(result).toEqual({
      planType: 'potencia', // premium maps to potencia
      source: 'profile',
      rawPlan: 'premium',
      isPaid: true,
      isAdmin: false,
    });
  });

  it('should resolve free plan correctly', async () => {
    mockSupabase.auth.admin.getUserById.mockRejectedValue(new Error('User not found'));

    mockSupabase.single.mockResolvedValue({
      data: { plan: 'free' },
    });

    const result = await resolveUserCreditPlan('user-123');

    expect(result).toEqual({
      planType: 'free',
      source: 'profile',
      rawPlan: 'free',
      isPaid: false, // isPaid should be false
      isAdmin: false,
    });
  });
});
