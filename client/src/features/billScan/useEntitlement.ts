import { useCallback, useState } from 'react';
import { authApi } from '@/api/auth.api';
import { useAuthStore } from '@/store/authStore';
import { UserEntitlements } from '@/types';

export type EntitlementFeature = 'bill_scan' | 'mcp' | 'double_accounting';

export interface EntitlementCheckResult {
  allowed: boolean;
  status: UserEntitlements['status'];
  expiresAt: string | null;
}

/** Evaluates whether a user's entitlements allow a given feature at `nowMs`. */
export function evaluateEntitlement(
  entitlements: UserEntitlements | undefined,
  feature: EntitlementFeature,
  nowMs: number = Date.now(),
): EntitlementCheckResult {
  if (!entitlements) {
    return { allowed: false, status: 'none', expiresAt: null };
  }

  const isExpiredByTime =
    entitlements.expiresAt !== null &&
    Date.parse(entitlements.expiresAt) < nowMs;

  const featureFlag =
    feature === 'bill_scan'
      ? entitlements.billScan === true
      : feature === 'mcp'
        ? entitlements.mcp === true
        : feature === 'double_accounting'
          ? entitlements.doubleAccounting === true
          : false;

  const allowed =
    featureFlag &&
    entitlements.status === 'active' &&
    !isExpiredByTime;

  return {
    allowed,
    status: isExpiredByTime ? 'expired' : entitlements.status,
    expiresAt: entitlements.expiresAt,
  };
}

/**
 * Reads entitlement state from `useAuthStore` and provides `verifyAtTap()`
 * which re-fetches `/auth/me` fresh from the backend before gating native actions.
 */
export function useEntitlement(feature: EntitlementFeature) {
  const user = useAuthStore((s) => s.user);
  const setUser = useAuthStore((s) => s.setUser);
  const [verifying, setVerifying] = useState(false);

  const current = evaluateEntitlement(user?.entitlements, feature);

  const verifyAtTap = useCallback(async (): Promise<EntitlementCheckResult> => {
    setVerifying(true);
    try {
      const freshUser = await authApi.me();
      setUser(freshUser);
      return evaluateEntitlement(freshUser.entitlements, feature);
    } catch {
      // Fail closed if verification fails and current state isn't clearly valid.
      return { allowed: false, status: 'none', expiresAt: null };
    } finally {
      setVerifying(false);
    }
  }, [feature, setUser]);

  return {
    isEntitled: current.allowed,
    status: current.status,
    expiresAt: current.expiresAt,
    verifying,
    verifyAtTap,
  };
}
