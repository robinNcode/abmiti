import { Link } from 'react-router-dom';
import { Lock, Sparkles, Check } from 'lucide-react';
import { useTranslation } from 'react-i18next';

interface ProFeatureGateProps {
  featureName: string;
  description: string;
}

export default function ProFeatureGate({ featureName, description }: ProFeatureGateProps) {
  const { t } = useTranslation();

  return (
    <div className="card p-6 md:p-8 max-w-2xl mx-auto text-center">
      <div className="w-14 h-14 rounded-2xl bg-terra/10 text-terra flex items-center justify-center mx-auto mb-4">
        <Lock size={24} />
      </div>

      <span className="inline-flex items-center gap-1.5 rounded-full bg-mustard/15 border border-mustard/25 text-mustard-dark px-3 py-1 text-[11px] font-bold uppercase tracking-wider mb-3">
        <Sparkles size={12} />
        {t('Pro Feature')}
      </span>

      <h2 className="font-display text-xl md:text-2xl font-bold text-ink">
        {t(featureName)}
      </h2>
      <p className="text-sm text-ink/60 mt-2 max-w-md mx-auto leading-relaxed">
        {t(description)}
      </p>

      <div className="mt-6 bg-paper-mist/70 border border-paper-mist2 rounded-xl p-4 text-left max-w-md mx-auto space-y-2">
        <p className="text-xs font-semibold uppercase tracking-wider text-ink/45 mb-2">
          {t('Included in Pro Subscription')}
        </p>
        {[
          'MCP Server & AI Assistant integration',
          'Double Accounting (Payables, Receivables & Account Ledgers)',
          'Mobile Bill & Receipt Scanner (OCR)',
        ].map((item) => (
          <div key={item} className="flex items-start gap-2 text-xs text-ink/70">
            <Check size={14} className="text-sage shrink-0 mt-0.5" />
            <span>{t(item)}</span>
          </div>
        ))}
      </div>

      <div className="flex flex-col sm:flex-row items-center justify-center gap-3 mt-6">
        <Link to="/support" className="btn-primary w-full sm:w-auto">
          <Sparkles size={15} />
          {t('Upgrade to Pro')}
        </Link>
        <Link to="/settings?tab=billing" className="btn-ghost w-full sm:w-auto">
          {t('View Billing & Subscriptions')}
        </Link>
      </div>
    </div>
  );
}
