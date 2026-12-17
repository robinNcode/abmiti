import { useEffect, useMemo, useState } from 'react';
import { Calendar, HeartHandshake } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import { siteApi } from '@/api/site.api';
import { PageHeader, EmptyState, Spinner } from '@/components/ui';
import PricingSection from '@/components/landing/PricingSection';
import { cx, localizedApiError } from '@/utils';
import supportIllustration from '@/assets/images/3d-casual-life-signing-contract.png';

interface Subscription {
  _id?: string;
  id?: string;
  plan: string;
  status: string;
  expiresAt?: string;
  expires_at?: string;
  startsAt?: string;
  starts_at?: string;
}

function statusBadge(status: string) {
  const s = status.toLowerCase();
  if (s === 'active') return 'bg-sage/10 text-sage';
  if (s === 'expired' || s === 'cancelled') return 'bg-terra/10 text-terra';
  return 'bg-mustard/10 text-mustard-dark';
}

export default function SupportPage() {
  const { t, i18n } = useTranslation();
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    siteApi.subscriptions()
      .then((data) => setSubscriptions(Array.isArray(data) ? data : []))
      .catch((error) => toast.error(localizedApiError(error, t, 'Failed to load subscriptions')))
      .finally(() => setLoading(false));

    const status = new URLSearchParams(window.location.search).get('payment');
    if (status === 'success') toast.success(t('paymentReceived'));
    if (status === 'failed') toast.error(t('paymentFailed'));
  }, [t]);

  const sorted = useMemo(
    () => [...subscriptions].sort((a, b) => {
      const da = new Date(a.expiresAt ?? a.expires_at ?? 0).getTime();
      const db = new Date(b.expiresAt ?? b.expires_at ?? 0).getTime();
      return db - da;
    }),
    [subscriptions],
  );

  return (
    <div className="min-h-full">
      <PageHeader
        title={t('supportTitle')}
        subtitle={t('supportSubtitle')}
      />

      <div className="px-4 md:px-8 pb-12 space-y-10 max-w-5xl">
        <section className="card p-5 md:p-6 flex flex-col sm:flex-row gap-5 items-center justify-between overflow-hidden relative">
          <div className="flex flex-col sm:flex-row items-center gap-4 flex-1">
            <div className="w-12 h-12 rounded-2xl bg-terra/10 text-terra flex items-center justify-center shrink-0">
              <HeartHandshake size={22} />
            </div>
            <div>
              <h2 className="font-display font-bold text-lg text-ink">{t('supportIntroTitle')}</h2>
              <p className="text-sm text-ink/55 mt-1 leading-relaxed">{t('supportIntroBody')}</p>
            </div>
          </div>
          <img
            src={supportIllustration}
            alt="Support Abmiti"
            className="w-28 sm:w-32 h-auto object-contain shrink-0 drop-shadow-md hover:scale-105 transition-transform"
            loading="lazy"
          />
        </section>

        <section>
          <PricingSection />
        </section>

        <section>
          <h2 className="font-display font-bold text-xl text-ink mb-1">{t('yourSubscriptions')}</h2>
          <p className="text-sm text-ink/45 mb-4">{t('yourSubscriptionsSubtitle')}</p>

          {loading ? (
            <div className="card py-12 flex justify-center"><Spinner className="w-6 h-6 text-terra" /></div>
          ) : sorted.length === 0 ? (
            <div className="card">
              <EmptyState
                icon="✦"
                title={t('noSubscriptions')}
                subtitle={t('noSubscriptionsSubtitle')}
              />
            </div>
          ) : (
            <div className="space-y-3">
              {sorted.map((s) => {
                const id = s._id ?? s.id;
                const expires = s.expiresAt ?? s.expires_at;
                return (
                  <article key={id} className="card p-4 md:p-5 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-6">
                    <div className="w-10 h-10 rounded-xl bg-sage/10 text-sage flex items-center justify-center shrink-0">
                      <Calendar size={18} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-ink capitalize">{t(s.plan === 'annual' ? 'Yearly' : s.plan === 'monthly' ? 'Monthly' : s.plan)}</p>
                      {expires && (
                        <p className="text-xs text-ink/45 mt-0.5">
                          {t('expiresOn')} {new Date(expires).toLocaleDateString(i18n.language === 'bn' ? 'bn-BD' : 'en-BD')}
                        </p>
                      )}
                    </div>
                    <span className={cx('self-start sm:self-center rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide', statusBadge(s.status))}>
                      {t(s.status === 'active' ? 'Active' : s.status === 'expired' ? 'Expired' : s.status === 'cancelled' ? 'Cancelled' : s.status)}
                    </span>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
