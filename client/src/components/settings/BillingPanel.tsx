import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { differenceInCalendarDays } from 'date-fns';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import {
  BadgeCheck,
  Calendar,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  Receipt,
  RefreshCw,
  Sparkles,
  TriangleAlert,
  Undo2,
  XCircle,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { siteApi } from '@/api/site.api';
import { authApi } from '@/api/auth.api';
import { useAuthStore } from '@/store/authStore';
import { Modal, Spinner } from '@/components/ui';
import { cx, formatBDT, formatNumber, localizedApiError } from '@/utils';

type SubDisplayStatus = 'active' | 'expiring' | 'expired' | 'cancelled' | 'free';
type PaymentStatus = 'paid' | 'pending' | 'failed' | 'refunded';
type HistoryFilter = 'all' | 'paid' | 'pending' | 'other';

interface RawSubscription {
  _id?: string;
  id?: string;
  plan?: string;
  status?: string;
  startsAt?: string;
  starts_at?: string;
  expiresAt?: string;
  expires_at?: string;
  transactionId?: string;
  transaction_id?: string;
  autoRenew?: boolean;
  auto_renew?: boolean | number;
  cancelledAt?: string | null;
  cancelled_at?: string | null;
}

interface RawPayment {
  _id?: string;
  id?: string;
  transactionId?: string;
  transaction_id?: string;
  amount?: number;
  plan?: string;
  status?: string;
  createdAt?: string;
  created_at?: string;
}

const PLAN_PRICES: Record<string, number> = {
  coffee: 100,
  monthly: 299,
  annual: 2999,
  yearly: 2999,
};

const HISTORY_TABS: { key: HistoryFilter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'paid', label: 'Paid' },
  { key: 'pending', label: 'Pending' },
  { key: 'other', label: 'Other' },
];

const statusStyles: Record<SubDisplayStatus, { label: string; cls: string }> = {
  active: { label: 'Active', cls: 'bg-sage/10 text-sage border-sage/20' },
  expiring: { label: 'Expiring Soon', cls: 'bg-mustard/15 text-mustard-dark border-mustard/25' },
  expired: { label: 'Expired', cls: 'bg-terra/10 text-terra border-terra/20' },
  cancelled: { label: 'Auto-renew Off', cls: 'bg-ink/5 text-ink/60 border-ink/15' },
  free: { label: 'Free Plan', cls: 'bg-ink/5 text-ink/60 border-ink/10' },
};

const paymentStatusStyles: Record<PaymentStatus, string> = {
  paid: 'bg-sage/10 text-sage border-sage/20',
  pending: 'bg-mustard/15 text-mustard-dark border-mustard/25',
  failed: 'bg-terra/10 text-terra border-terra/20',
  refunded: 'bg-ink/5 text-ink/50 border-ink/10',
};

const DAY_MS = 86_400_000;

function normalizePaymentStatus(raw?: string): PaymentStatus {
  const s = (raw ?? '').toLowerCase();
  if (s === 'paid') return 'paid';
  if (s === 'refunded') return 'refunded';
  if (s === 'failed' || s === 'cancelled') return 'failed';
  return 'pending';
}

function planDisplayName(plan?: string): string {
  if (!plan) return 'Free';
  if (plan === 'monthly') return 'Pro Monthly';
  if (plan === 'annual' || plan === 'yearly') return 'Pro Annual';
  if (plan === 'coffee') return 'Coffee Support';
  return plan;
}

export default function BillingPanel() {
  const { t, i18n } = useTranslation();
  const qc = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const setUser = useAuthStore((s) => s.setUser);
  const [historyFilter, setHistoryFilter] = useState<HistoryFilter>('all');
  const [cancelModalOpen, setCancelModalOpen] = useState(false);

  const locale = i18n.language === 'bn' ? 'bn-BD' : 'en-BD';
  const formatLocalDate = (date: Date) =>
    date.toLocaleDateString(locale, {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });

  const { data: rawSubscriptions = [], isLoading: subsLoading } = useQuery<RawSubscription[]>({
    queryKey: ['subscriptions'],
    queryFn: siteApi.subscriptions,
  });

  const { data: rawPayments = [], isLoading: paymentsLoading } = useQuery<RawPayment[]>({
    queryKey: ['user-payments'],
    queryFn: siteApi.payments,
  });

  const cancelMutation = useMutation({
    mutationFn: (subscriptionId?: string) => siteApi.cancelSubscription(subscriptionId),
    onSuccess: async () => {
      setCancelModalOpen(false);
      toast.success(t('Subscription auto-renew has been disabled'));
      await qc.invalidateQueries({ queryKey: ['subscriptions'] });
      try {
        const freshUser = await authApi.me();
        setUser(freshUser);
      } catch {
        // Ignore refresh error; query invalidation already updated billing view
      }
    },
    onError: (err: unknown) => {
      toast.error(localizedApiError(err, t, 'Failed to cancel subscription'));
    },
  });

  const latestSub = useMemo(() => {
    if (!Array.isArray(rawSubscriptions) || rawSubscriptions.length === 0) return null;
    const sorted = [...rawSubscriptions].sort((a, b) => {
      const aExp = new Date(a.expiresAt ?? a.expires_at ?? 0).getTime();
      const bExp = new Date(b.expiresAt ?? b.expires_at ?? 0).getTime();
      return bExp - aExp;
    });
    const nowMs = Date.now();
    return (
      sorted.find((s) => s.status === 'active' && new Date(s.expiresAt ?? s.expires_at ?? 0).getTime() >= nowMs) ??
      sorted[0]
    );
  }, [rawSubscriptions]);

  const now = new Date();
  const startsAt = latestSub ? new Date(latestSub.startsAt ?? latestSub.starts_at ?? Date.now()) : now;
  const expiresAt = latestSub ? new Date(latestSub.expiresAt ?? latestSub.expires_at ?? Date.now()) : now;
  const daysLeft = latestSub ? differenceInCalendarDays(expiresAt, now) : 0;

  const autoRenew = latestSub
    ? (latestSub.autoRenew ?? latestSub.auto_renew ?? true) !== false &&
      (latestSub.autoRenew ?? latestSub.auto_renew ?? 1) !== 0
    : false;

  const isCurrentlyActive = Boolean(
    latestSub &&
      latestSub.status === 'active' &&
      expiresAt.getTime() >= now.getTime(),
  );

  const displayStatus: SubDisplayStatus = !latestSub
    ? 'free'
    : !isCurrentlyActive
      ? latestSub.status === 'cancelled'
        ? 'cancelled'
        : 'expired'
      : !autoRenew
        ? 'cancelled'
        : daysLeft <= 7
          ? 'expiring'
          : 'active';

  const totalDays = latestSub
    ? Math.max(1, Math.round((expiresAt.getTime() - startsAt.getTime()) / DAY_MS))
    : 1;
  const elapsedDays = latestSub
    ? Math.min(totalDays, Math.max(0, totalDays - daysLeft))
    : 0;
  const progress = latestSub ? Math.round((elapsedDays / totalDays) * 100) : 0;

  const badge = statusStyles[displayStatus];
  const subId = latestSub?._id ?? latestSub?.id;
  const subTransactionId = latestSub?.transactionId ?? latestSub?.transaction_id ?? '—';
  const subPlan = latestSub?.plan ?? '';
  const subAmount =
    rawPayments.find((p) => (p.transactionId ?? p.transaction_id) === subTransactionId)?.amount ??
    PLAN_PRICES[subPlan] ??
    0;

  const normalizedPayments = useMemo(
    () =>
      (Array.isArray(rawPayments) ? rawPayments : []).map((p, idx) => ({
        id: p._id ?? p.id ?? String(idx),
        transactionId: p.transactionId ?? p.transaction_id ?? '—',
        date: p.createdAt ?? p.created_at ?? new Date().toISOString(),
        amount: Number(p.amount ?? 0),
        plan: p.plan ?? 'monthly',
        status: normalizePaymentStatus(p.status),
      })),
    [rawPayments],
  );

  const filteredPayments = useMemo(() => {
    if (historyFilter === 'all') return normalizedPayments;
    if (historyFilter === 'other') {
      return normalizedPayments.filter((p) => p.status === 'failed' || p.status === 'refunded');
    }
    return normalizedPayments.filter((p) => p.status === historyFilter);
  }, [historyFilter, normalizedPayments]);

  const handleDownloadInvoice = (p: (typeof normalizedPayments)[number]) => {
    const invoiceHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Abmiti Invoice - ${p.transactionId}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; color: #1a1a2e; max-width: 680px; margin: 40px auto; padding: 24px; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #eee; padding-bottom: 16px; margin-bottom: 24px; }
    .brand { font-size: 24px; font-weight: 800; color: #c0541c; }
    .meta { text-align: right; font-size: 13px; color: #555; }
    table { width: 100%; border-collapse: collapse; margin-top: 20px; }
    th, td { text-align: left; padding: 12px 8px; border-bottom: 1px solid #eee; font-size: 14px; }
    th { color: #666; font-weight: 600; font-size: 12px; text-transform: uppercase; }
    .total { font-size: 18px; font-weight: 700; color: #c0541c; }
    .footer { margin-top: 32px; font-size: 12px; color: #777; }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div class="brand">Abmiti (আয় ব্যয় মিতি)</div>
      <div style="font-size:13px;color:#666;margin-top:4px;">Halal Personal Finance Tracker</div>
    </div>
    <div class="meta">
      <div><strong>Invoice</strong></div>
      <div>Transaction: ${p.transactionId}</div>
      <div>Date: ${new Date(p.date).toLocaleDateString('en-BD', { day: '2-digit', month: 'short', year: 'numeric' })}</div>
      <div>Status: ${p.status.toUpperCase()}</div>
    </div>
  </div>
  <div style="font-size:14px;margin-bottom:16px;">
    <strong>Billed To:</strong> ${user?.name ?? 'Abmiti User'} (${user?.email ?? ''})
  </div>
  <table>
    <thead>
      <tr>
        <th>Description</th>
        <th>Plan</th>
        <th>Gateway</th>
        <th style="text-align:right;">Amount (BDT)</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td>Abmiti Subscription</td>
        <td>${planDisplayName(p.plan)}</td>
        <td>SSLCommerz</td>
        <td style="text-align:right;">৳${p.amount.toFixed(2)}</td>
      </tr>
      <tr>
        <td colspan="3" style="text-align:right;"><strong>Total Paid</strong></td>
        <td style="text-align:right;" class="total">৳${p.amount.toFixed(2)}</td>
      </tr>
    </tbody>
  </table>
  <div class="footer">
    Thank you for supporting Abmiti. This is a system-generated receipt.
  </div>
</body>
</html>`;

    const blob = new Blob([invoiceHtml], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `abmiti-invoice-${p.transactionId.slice(0, 12)}.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  if (subsLoading || paymentsLoading) {
    return (
      <div className="card py-16 flex justify-center">
        <Spinner className="w-6 h-6 text-terra" />
      </div>
    );
  }

  return (
    <div className="space-y-4 w-full">
      {/* ── Active Plan Hero Card ─────────────────────────── */}
      <div className="card overflow-hidden">
        <div className="bg-gradient-to-r from-terra to-terra-light px-6 py-5 text-white">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-white/20 backdrop-blur flex items-center justify-center shrink-0">
                <Sparkles size={20} />
              </div>
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-widest text-white/70">
                  {t('Current Plan')}
                </p>
                <h2 className="font-display text-2xl font-bold leading-tight">
                  {t(planDisplayName(latestSub?.plan))}
                </h2>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold bg-white/20 border-white/30 backdrop-blur shrink-0">
              <span className={cx('w-1.5 h-1.5 rounded-full', isCurrentlyActive ? 'bg-white' : 'bg-white/60')} />
              {t(badge.label)}
            </span>
          </div>
        </div>

        <div className="p-6">
          {!latestSub ? (
            <div className="space-y-4">
              <p className="text-sm text-ink/65 leading-relaxed">
                {t('You are currently on the Free plan. Upgrade to Pro to unlock MCP Server access, Double Accounting (Payables & Receivables), and the Mobile Bill Scanner.')}
              </p>
              <div className="flex flex-col sm:flex-row gap-3">
                <Link to="/support" className="btn-primary flex-1 justify-center">
                  <Sparkles size={14} />
                  {t('Upgrade to Pro')}
                </Link>
              </div>
            </div>
          ) : (
            <>
              {/* Countdown */}
              <div className="flex items-end justify-between mb-2">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-ink/50">
                    {daysLeft > 0 ? t('Days remaining') : t('Expired on')}
                  </p>
                  <p className="font-display text-3xl font-bold text-ink mt-0.5">
                    {daysLeft > 0 ? formatNumber(daysLeft) : formatLocalDate(expiresAt)}
                    {daysLeft > 0 && (
                      <span className="text-base font-semibold text-ink/40 ml-1.5">{t('days')}</span>
                    )}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-ink/50">
                    {autoRenew && isCurrentlyActive ? t('Renews on') : t('Expires on')}
                  </p>
                  <p className="font-semibold text-sm text-ink mt-0.5">
                    {formatLocalDate(expiresAt)}
                  </p>
                </div>
              </div>

              {/* Period progress */}
              <div className="h-2 w-full rounded-full bg-paper-mist overflow-hidden">
                <div
                  className={cx(
                    'h-full rounded-full transition-all duration-500',
                    isCurrentlyActive ? 'bg-terra' : 'bg-ink/20',
                  )}
                  style={{ width: `${Math.min(100, Math.max(3, progress))}%` }}
                />
              </div>
              <div className="flex justify-between mt-1.5 text-[11px] text-ink/40">
                <span>{t('Started {{date}}', { date: formatLocalDate(startsAt) })}</span>
                <span>{t('{{progress}}% of period used', { progress: formatNumber(progress) })}</span>
                <span>{t('Ends {{date}}', { date: formatLocalDate(expiresAt) })}</span>
              </div>

              {/* Status banners */}
              {isCurrentlyActive && !autoRenew ? (
                <div className="flex items-start gap-2.5 mt-5 bg-ink/5 border border-ink/10 text-ink/75 rounded-xl px-4 py-3 text-sm">
                  <CheckCircle2 size={16} className="shrink-0 mt-0.5 text-sage" />
                  <p className="leading-relaxed">
                    {t('Auto-renew is disabled. Your Pro features remain active until {{date}}.', {
                      date: formatLocalDate(expiresAt),
                    })}
                  </p>
                </div>
              ) : isCurrentlyActive && daysLeft <= 7 ? (
                <div className="flex items-start gap-2.5 mt-5 bg-mustard/10 border border-mustard/25 text-mustard-dark rounded-xl px-4 py-3 text-sm">
                  <TriangleAlert size={16} className="shrink-0 mt-0.5" />
                  <p className="leading-relaxed">
                    {t('Your {{plan}} plan expires in {{count}} days. Renew now to keep premium features uninterrupted.', {
                      plan: t(planDisplayName(subPlan)),
                      count: formatNumber(daysLeft),
                    })}
                  </p>
                </div>
              ) : !isCurrentlyActive ? (
                <div className="flex items-start gap-2.5 mt-5 bg-terra/10 border border-terra/20 text-terra rounded-xl px-4 py-3 text-sm">
                  <Clock size={16} className="shrink-0 mt-0.5" />
                  <p className="leading-relaxed">
                    {t('This subscription is no longer active. Renew to restore your premium features.')}
                  </p>
                </div>
              ) : null}

              {/* Actions */}
              <div className="flex flex-col sm:flex-row gap-3 mt-6">
                <Link to="/support" className="btn-primary flex-1 justify-center">
                  <RefreshCw size={14} />
                  {isCurrentlyActive ? t('Renew Plan') : t('Reactivate Plan')}
                </Link>
                <Link to="/support" className="btn-ghost flex-1 justify-center">
                  <Sparkles size={14} />
                  {t('Upgrade Plan')}
                </Link>
                {isCurrentlyActive && autoRenew && (
                  <button
                    type="button"
                    onClick={() => setCancelModalOpen(true)}
                    className="btn-ghost text-terra hover:border-terra/30 hover:bg-terra/5"
                  >
                    {t('Cancel Subscription')}
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* ── Plan Details ───────────────────────────────────── */}
      {latestSub && (
        <div className="card p-6">
          <div className="flex items-center gap-2 mb-5">
            <BadgeCheck size={16} className="text-terra" />
            <h3 className="font-display font-bold text-lg">{t('Plan Details')}</h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              { label: 'Plan', value: t(planDisplayName(subPlan)), mono: false },
              { label: 'Status', value: t(badge.label), mono: false },
              {
                label: 'Billing Cycle',
                value: t(subPlan === 'annual' || subPlan === 'yearly' ? 'Yearly' : 'Monthly'),
                mono: false,
              },
              {
                label: 'Auto-Renew',
                value: t(autoRenew && isCurrentlyActive ? 'Enabled' : 'Disabled'),
                mono: false,
              },
              { label: 'Started On', value: formatLocalDate(startsAt), mono: false },
              { label: 'Expires On', value: formatLocalDate(expiresAt), mono: false },
              { label: 'Amount Paid', value: formatBDT(subAmount), mono: false },
              { label: 'Transaction ID', value: subTransactionId, mono: true },
            ].map((row) => (
              <div key={row.label} className="p-4 bg-paper-mist/60 border border-paper-mist2 rounded-xl">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-ink/45">{t(row.label)}</p>
                <p
                  className={cx(
                    'text-sm font-semibold text-ink mt-1 truncate',
                    row.mono && 'font-mono text-xs',
                  )}
                >
                  {row.value}
                </p>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between gap-4 mt-4 px-4 py-3 bg-terra/5 border border-terra/15 rounded-xl">
            <div className="flex items-center gap-2.5 min-w-0">
              <CreditCard size={15} className="text-terra shrink-0" />
              <span className="text-sm text-ink/70">{t('Payment gateway: SSLCommerz')}</span>
            </div>
            <span className="font-display text-xl font-bold text-terra shrink-0">
              {formatBDT(subAmount)}
            </span>
          </div>
        </div>
      )}

      {/* ── Payment History ────────────────────────────────── */}
      <div className="card overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-6 py-5 border-b border-paper-mist2">
          <div className="flex items-center gap-2">
            <Receipt size={16} className="text-terra" />
            <h3 className="font-display font-bold text-lg">{t('Payment History')}</h3>
          </div>
          <Link to="/support" className="text-xs font-semibold text-terra hover:underline self-start sm:self-auto">
            {t('View Plans')}
          </Link>
        </div>

        {/* Status Filter Tabs */}
        <div className="px-6 pt-4">
          <div className="flex gap-1 p-1 bg-paper-mist rounded-xl overflow-x-auto">
            {HISTORY_TABS.map((tabItem) => {
              const count =
                tabItem.key === 'all'
                  ? normalizedPayments.length
                  : tabItem.key === 'other'
                    ? normalizedPayments.filter((p) => p.status === 'failed' || p.status === 'refunded').length
                    : normalizedPayments.filter((p) => p.status === tabItem.key).length;

              return (
                <button
                  key={tabItem.key}
                  onClick={() => setHistoryFilter(tabItem.key)}
                  className={cx(
                    'flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-xs font-semibold transition-all',
                    historyFilter === tabItem.key
                      ? 'bg-white text-terra shadow-sm'
                      : 'text-ink/50 hover:text-ink',
                  )}
                >
                  {t(tabItem.label)}
                  <span
                    className={cx(
                      'rounded-full px-1.5 text-[10px] font-bold leading-4',
                      historyFilter === tabItem.key ? 'bg-terra/10 text-terra' : 'bg-paper-mist2 text-ink/40',
                    )}
                  >
                    {formatNumber(count)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="divide-y divide-paper-mist2 mt-4">
          {filteredPayments.length === 0 ? (
            <div className="py-12 px-6 text-center">
              <div className="w-10 h-10 rounded-xl bg-paper-mist text-ink/25 flex items-center justify-center mx-auto mb-2">
                <Receipt size={18} />
              </div>
              <p className="text-sm font-semibold text-ink/70">
                {t('No {{status}} payments', {
                  status: t(HISTORY_TABS.find((tabItem) => tabItem.key === historyFilter)?.label ?? 'All').toLowerCase(),
                })}
              </p>
              <p className="text-xs text-ink/45 mt-1">{t('Transactions matching this filter will appear here.')}</p>
            </div>
          ) : (
            filteredPayments.map((p) => (
              <div key={p.id} className="flex items-center gap-4 px-6 py-4 hover:bg-paper-mist/50 transition-colors">
                <div
                  className={cx(
                    'w-9 h-9 rounded-lg flex items-center justify-center shrink-0',
                    p.status === 'paid' && 'bg-sage/10 text-sage',
                    p.status === 'pending' && 'bg-mustard/15 text-mustard-dark',
                    p.status === 'failed' && 'bg-terra/10 text-terra',
                    p.status === 'refunded' && 'bg-ink/5 text-ink/40',
                  )}
                >
                  {p.status === 'paid' && <Calendar size={15} />}
                  {p.status === 'pending' && <Clock size={15} />}
                  {p.status === 'failed' && <XCircle size={15} />}
                  {p.status === 'refunded' && <Undo2 size={15} />}
                </div>

                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-sm text-ink truncate">
                    {t(planDisplayName(p.plan))}
                  </p>
                  <p className="text-xs text-ink/50 font-mono truncate mt-0.5">
                    {p.transactionId} · {formatLocalDate(new Date(p.date))}
                  </p>
                </div>

                <div className="text-right shrink-0">
                  <p className="font-semibold text-sm text-ink">{formatBDT(p.amount)}</p>
                  <p className="text-xs text-ink/50 mt-0.5">SSLCommerz</p>
                </div>

                <span
                  className={cx(
                    'hidden sm:inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-semibold capitalize shrink-0',
                    paymentStatusStyles[p.status],
                  )}
                >
                  {t(
                    p.status === 'paid'
                      ? 'Paid'
                      : p.status === 'pending'
                        ? 'Pending'
                        : p.status === 'failed'
                          ? 'Failed'
                          : 'Refunded',
                  )}
                </span>

                <button
                  type="button"
                  disabled={p.status !== 'paid'}
                  onClick={() => handleDownloadInvoice(p)}
                  title={t('Download invoice')}
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-ink/40 hover:text-terra hover:bg-terra/5 transition-colors shrink-0 disabled:text-ink/15 disabled:hover:bg-transparent disabled:cursor-not-allowed"
                  aria-label={t('Download invoice')}
                >
                  <Download size={15} />
                </button>
              </div>
            ))
          )}
        </div>
      </div>

      {/* ── Cancel Subscription Modal ──────────────────────── */}
      <Modal
        open={cancelModalOpen}
        onClose={() => setCancelModalOpen(false)}
        title={t('Cancel Subscription')}
      >
        <div className="space-y-4">
          <p className="text-sm text-ink/70 leading-relaxed">
            {t('Are you sure you want to disable auto-renew for your {{plan}} plan? You will keep full access to Pro features until {{date}}.', {
              plan: t(planDisplayName(subPlan)),
              date: formatLocalDate(expiresAt),
            })}
          </p>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCancelModalOpen(false)}
              className="btn-ghost text-sm"
            >
              {t('Keep Subscription')}
            </button>
            <button
              type="button"
              disabled={cancelMutation.isPending}
              onClick={() => cancelMutation.mutate(subId)}
              className="btn-primary bg-terra hover:bg-terra-dark text-sm"
            >
              {cancelMutation.isPending ? <Spinner className="text-white" /> : null}
              {t('Disable Auto-Renew')}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
