import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Check, CreditCard, ShieldCheck, Sparkles } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import { siteApi } from '@/api/site.api';
import { useAuthStore } from '@/store/authStore';
import { Spinner } from '@/components/ui';
import { cx, formatBDT, localizedApiError } from '@/utils';

type BillingCycle = 'monthly' | 'annual';

const FREE_FEATURES = [
  'Income & expense ledger tracking',
  'Monthly budgets & category limits',
  'Analytics & transaction statements',
  'Bangladesh payment rails (bKash, Nagad, Bank, Cash)',
  'English & Bengali bilingual interface',
];

const PRO_FEATURES = [
  'Everything in Free',
  'MCP Server & AI Assistant integration (PAT tokens)',
  'Double Accounting (Payables, Receivables & Account Ledgers)',
  'Mobile Bill & Receipt Scanner (On-device OCR)',
  'Priority support & future Pro updates',
];

export default function PricingSection() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { accessToken, user } = useAuthStore();
  const [cycle, setCycle] = useState<BillingCycle>('monthly');
  const [paying, setPaying] = useState(false);

  const isSubscribed = user?.entitlements?.status === 'active';
  const isAdmin = user?.userType === 'admin';
  const proPrice = cycle === 'monthly' ? 100 : 999;

  const handleSubscribe = async () => {
    if (!accessToken) {
      navigate('/register');
      return;
    }
    if (isAdmin) {
      navigate('/admin');
      return;
    }
    setPaying(true);
    try {
      const { redirectUrl } = await siteApi.startPayment(cycle);
      window.location.assign(redirectUrl);
    } catch (err: unknown) {
      toast.error(localizedApiError(err, t, 'paymentStartError'));
      setPaying(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6">
      <div className="text-center mb-10">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-terra/10 text-terra px-3.5 py-1 text-xs font-semibold mb-4">
          <Sparkles size={13} />
          {t('Simple, Transparent Pricing')}
        </span>
        <h2 className="text-3xl md:text-4xl font-bold font-display text-ink">
          {t('Choose the plan that fits your finances')}
        </h2>
        <p className="mt-3 text-ink/55 max-w-xl mx-auto text-sm md:text-base">
          {t('Start for free with core personal finance tracking, or upgrade to Pro for AI MCP access, Double Accounting, and Mobile Bill Scanning.')}
        </p>

        {/* Billing Cycle Toggle */}
        <div className="mt-7 inline-flex items-center gap-1 p-1.5 rounded-2xl bg-paper-mist border border-paper-mist2">
          <button
            type="button"
            onClick={() => setCycle('monthly')}
            className={cx(
              'px-5 py-2 rounded-xl text-sm font-semibold transition-all',
              cycle === 'monthly'
                ? 'bg-white text-ink shadow-sm'
                : 'text-ink/55 hover:text-ink',
            )}
          >
            {t('Monthly')}
          </button>
          <button
            type="button"
            onClick={() => setCycle('annual')}
            className={cx(
              'px-5 py-2 rounded-xl text-sm font-semibold transition-all inline-flex items-center gap-2',
              cycle === 'annual'
                ? 'bg-white text-ink shadow-sm'
                : 'text-ink/55 hover:text-ink',
            )}
          >
            {t('Annually')}
            <span className="rounded-full bg-sage/15 text-sage px-2 py-0.5 text-[10px] font-bold">
              {t('Save ৳201')}
            </span>
          </button>
        </div>
      </div>

      {/* 2 Plan Cards: Free & Pro */}
      <div className="grid md:grid-cols-2 gap-6 items-stretch">
        {/* Free Plan */}
        <article className="rounded-3xl border border-paper-mist2 bg-white p-7 md:p-8 flex flex-col shadow-card">
          <div>
            <span className="inline-flex items-center rounded-full bg-paper-mist px-3 py-1 text-xs font-semibold text-ink/65">
              {t('Free')}
            </span>
            <h3 className="font-display text-2xl font-bold text-ink mt-4">
              {t('Free Plan')}
            </h3>
            <p className="text-sm text-ink/55 mt-1.5">
              {t('Everything you need for everyday halal income, expense, and budget tracking.')}
            </p>
          </div>

          <div className="mt-6 pb-6 border-b border-paper-mist2">
            <span className="font-display text-4xl font-extrabold text-ink">
              {formatBDT(0)}
            </span>
            <span className="text-sm text-ink/45 ml-2">{t('Forever free')}</span>
          </div>

          <ul className="mt-6 space-y-3 flex-1">
            {FREE_FEATURES.map((feat) => (
              <li key={feat} className="flex items-start gap-2.5 text-sm text-ink/75">
                <Check size={16} className="text-sage shrink-0 mt-0.5" />
                <span>{t(feat)}</span>
              </li>
            ))}
          </ul>

          <div className="mt-8">
            {accessToken ? (
              <Link
                to={isAdmin ? '/admin' : '/dashboard'}
                className="btn-ghost w-full justify-center py-3 rounded-xl"
              >
                {t('Go to Dashboard')}
              </Link>
            ) : (
              <Link
                to="/register"
                className="btn-ghost w-full justify-center py-3 rounded-xl"
              >
                {t('Get Started for Free')}
              </Link>
            )}
          </div>
        </article>

        {/* Pro Plan */}
        <article className="relative rounded-3xl border-2 border-terra bg-white p-7 md:p-8 flex flex-col shadow-lift">
          <span className="absolute -top-3.5 right-6 px-3 py-1 rounded-full bg-terra text-white text-[11px] font-bold uppercase tracking-wider shadow-sm">
            {t('Recommended')}
          </span>

          <div>
            <span className="inline-flex items-center gap-1 rounded-full bg-terra/10 px-3 py-1 text-xs font-semibold text-terra">
              <Sparkles size={12} />
              {t('Pro')}
            </span>
            <h3 className="font-display text-2xl font-bold text-ink mt-4">
              {t('Pro Plan')}
            </h3>
            <p className="text-sm text-ink/55 mt-1.5">
              {t('Unlock AI MCP Server, Double Accounting, and Mobile Bill Scanner.')}
            </p>
          </div>

          <div className="mt-6 pb-6 border-b border-paper-mist2">
            <span className="font-display text-4xl font-extrabold text-terra">
              {formatBDT(proPrice)}
            </span>
            <span className="text-sm text-ink/45 ml-2">
              {cycle === 'monthly' ? t('perMonth') : t('perYear')}
            </span>
          </div>

          <ul className="mt-6 space-y-3 flex-1">
            {PRO_FEATURES.map((feat) => (
              <li key={feat} className="flex items-start gap-2.5 text-sm text-ink/80">
                <Check size={16} className="text-terra shrink-0 mt-0.5" />
                <span>{t(feat)}</span>
              </li>
            ))}
          </ul>

          <div className="mt-8 space-y-2.5">
            {isSubscribed ? (
              <Link
                to="/settings?tab=billing"
                className="btn-primary w-full justify-center py-3 rounded-xl"
              >
                <ShieldCheck size={16} />
                {t('Manage Subscription')}
              </Link>
            ) : (
              <button
                type="button"
                disabled={paying}
                onClick={handleSubscribe}
                className="btn-primary w-full justify-center py-3 rounded-xl"
              >
                {paying ? <Spinner className="text-white" /> : <CreditCard size={16} />}
                {paying
                  ? t('redirecting')
                  : accessToken
                    ? t('Subscribe to Pro')
                    : t('Sign Up & Subscribe')}
              </button>
            )}
            <p className="text-[11px] text-center text-ink/45">
              {t('Secure payment via SSLCommerz (bKash, Nagad, Cards, Bank)')}
            </p>
          </div>
        </article>
      </div>
    </div>
  );
}
