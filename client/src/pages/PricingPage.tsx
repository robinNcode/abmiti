import { Link } from 'react-router-dom';
import { ArrowLeft, Languages } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import PricingSection from '@/components/landing/PricingSection';
import { useAuthStore } from '@/store/authStore';
import enLogo from '@/assets/images/Abmiti_web_navbar_english_logo.png';
import bnLogo from '@/assets/images/Abmiti_web_navbar_bengali_logo.png';

export default function PricingPage() {
  const { t, i18n } = useTranslation();
  const { accessToken, user } = useAuthStore();

  return (
    <div className="min-h-screen bg-paper font-body flex flex-col">
      <nav className="sticky top-0 z-50 bg-paper/80 backdrop-blur-xl border-b border-paper-mist2/60">
        <div className="flex items-center justify-between px-4 sm:px-6 py-3 max-w-7xl mx-auto">
          <Link to="/" className="flex items-center gap-2.5">
            {i18n.language === 'bn' ? (
              <img src={bnLogo} alt="Abmiti" className="h-10 w-auto max-w-[260px] object-contain" />
            ) : (
              <img src={enLogo} alt="Abmiti" className="h-10 w-auto max-w-[260px] object-contain" />
            )}
          </Link>

          <div className="flex items-center gap-2">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-ink/60 hover:text-terra px-3 py-2 transition-colors"
            >
              <ArrowLeft size={14} />
              {t('Back to Home')}
            </Link>
            <button
              type="button"
              onClick={() => {
                const next = i18n.language === 'en' ? 'bn' : 'en';
                localStorage.setItem('i18nextLng', next);
                void i18n.changeLanguage(next);
              }}
              className="inline-flex items-center gap-1 text-sm font-medium text-ink/50 hover:text-terra px-2 py-1.5 rounded-lg hover:bg-paper-mist transition-colors"
              aria-label={t('language')}
            >
              <Languages size={15} /> {i18n.language === 'en' ? 'বাংলা' : 'EN'}
            </button>
            {accessToken ? (
              <Link to={user?.userType === 'admin' ? '/admin' : '/dashboard'} className="btn-primary text-sm px-4 py-2">
                {user?.userType === 'admin' ? t('Admin panel') : t('Go to Dashboard')}
              </Link>
            ) : (
              <Link to="/register" className="btn-primary text-sm px-4 py-2">
                {t('Sign Up')}
              </Link>
            )}
          </div>
        </div>
      </nav>

      <main className="flex-1 py-16 md:py-24">
        <PricingSection />
      </main>
    </div>
  );
}
