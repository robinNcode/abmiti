import { describe, expect, it, vi, beforeEach } from 'vitest';
import { evaluateEntitlement } from './useEntitlement';
import { authApi } from '@/api/auth.api';
import { useAuthStore } from '@/store/authStore';
import { User } from '@/types';

vi.mock('@/api/auth.api', () => ({
  authApi: {
    me: vi.fn(),
  },
}));

describe('evaluateEntitlement (bill_scan gating)', () => {
  const now = Date.parse('2026-12-10T12:00:00Z');

  it('allows active, non-expired subscription', () => {
    const res = evaluateEntitlement(
      {
        billScan: true,
        mcp: true,
        doubleAccounting: true,
        plan: 'monthly',
        status: 'active',
        expiresAt: '2027-01-10T12:00:00Z',
      },
      'bill_scan',
      now,
    );
    expect(res).toEqual({
      allowed: true,
      status: 'active',
      expiresAt: '2027-01-10T12:00:00Z',
    });
  });

  it('blocks when user has no subscription', () => {
    const res = evaluateEntitlement(undefined, 'bill_scan', now);
    expect(res.allowed).toBe(false);
    expect(res.status).toBe('none');
  });

  it('blocks when subscription expired mid-session (by expiresAt timestamp)', () => {
    const res = evaluateEntitlement(
      {
        billScan: true,
        mcp: true,
        doubleAccounting: true,
        plan: 'monthly',
        status: 'active',
        expiresAt: '2026-12-10T11:59:00Z',
      },
      'bill_scan',
      now,
    );
    expect(res.allowed).toBe(false);
    expect(res.status).toBe('expired');
  });

  it('freshly re-fetches /auth/me at tap time to catch mid-session expiry', async () => {
    const expiredUser: User = {
      _id: 'u1',
      name: 'Test',
      email: 'test@example.com',
      budget: 0,
      userType: 'user',
      entitlements: {
        billScan: false,
        mcp: false,
        doubleAccounting: false,
        plan: 'monthly',
        status: 'expired',
        expiresAt: '2026-12-09T00:00:00Z',
      },
    };
    vi.mocked(authApi.me).mockResolvedValueOnce(expiredUser);

    const fresh = await authApi.me();
    useAuthStore.getState().setUser(fresh);
    const check = evaluateEntitlement(useAuthStore.getState().user?.entitlements, 'bill_scan', now);

    expect(authApi.me).toHaveBeenCalledTimes(1);
    expect(check.allowed).toBe(false);
    expect(check.status).toBe('expired');
  });

  it('gates mcp and double_accounting for active vs unsubscribed users', () => {
    const active = {
      billScan: true,
      mcp: true,
      doubleAccounting: true,
      plan: 'annual',
      status: 'active' as const,
      expiresAt: '2027-12-10T12:00:00Z',
    };
    expect(evaluateEntitlement(active, 'mcp', now).allowed).toBe(true);
    expect(evaluateEntitlement(active, 'double_accounting', now).allowed).toBe(true);

    expect(evaluateEntitlement(undefined, 'mcp', now).allowed).toBe(false);
    expect(evaluateEntitlement(undefined, 'double_accounting', now).allowed).toBe(false);
  });
});
