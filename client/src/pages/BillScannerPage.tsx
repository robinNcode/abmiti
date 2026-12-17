import { useCallback, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  FileText,
  Image as ImageIcon,
  Lock,
  RotateCcw,
  ScanLine,
  Sparkles,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { PageHeader, ProFeatureGate, Spinner } from '@/components/ui';
import { useAccounts, useCategories, useCreateEntry } from '@/hooks';
import { PaymentSource } from '@/types';
import { cx, formatBDT, sourceLabel } from '@/utils';
import { ScanLanguage } from '@/features/billScan/bridge';
import {
  ConfidenceLevel,
  ParsedReceipt,
  parseReceipt,
} from '@/features/billScan/receiptParser';
import { useBillScan } from '@/features/billScan/useBillScan';

const PAYMENT_SOURCES: PaymentSource[] = [
  'cash',
  'bank',
  'bkash',
  'nagad',
  'card',
  'other',
];

export default function BillScannerPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [scanLang, setScanLang] = useState<ScanLanguage>('auto');
  const [rawInput, setRawInput] = useState('');
  const [parsedReceipt, setParsedReceipt] = useState<ParsedReceipt | null>(null);
  const [showDetails, setShowDetails] = useState(false);
  const [confidence, setConfidence] = useState<
    Partial<Record<'amount' | 'date' | 'note' | 'categoryId', ConfidenceLevel>>
  >({});

  const { data: categories = [] } = useCategories('expense');
  const { data: accounts = [] } = useAccounts();
  const createEntry = useCreateEntry();

  const today = useMemo(() => new Date().toISOString().split('T')[0], []);

  const { register, handleSubmit, setValue, reset, watch } = useForm({
    defaultValues: {
      amount: '',
      note: '',
      categoryId: '',
      sector: '',
      accountId: '',
      source: 'cash' as PaymentSource,
      date: today,
    },
  });

  const selectedCat = watch('categoryId');

  const applyParsedReceipt = useCallback(
    (parsed: ParsedReceipt) => {
      const nextConf: Partial<
        Record<'amount' | 'date' | 'note' | 'categoryId', ConfidenceLevel>
      > = {};

      if (parsed.amount) {
        setValue('amount', String(parsed.amount.value), { shouldDirty: true });
        nextConf.amount = parsed.amount.confidence;
      }
      if (parsed.date) {
        setValue('date', parsed.date.value, { shouldDirty: true });
        nextConf.date = parsed.date.confidence;
      }
      if (parsed.categoryId) {
        setValue('categoryId', parsed.categoryId.value, { shouldDirty: true });
        nextConf.categoryId = parsed.categoryId.confidence;
      } else if (!selectedCat && categories[0]?._id) {
        setValue('categoryId', categories[0]._id);
      }
      if (parsed.paymentSource) {
        setValue('source', parsed.paymentSource.value, { shouldDirty: true });
      }

      const noteParts: string[] = [];
      if (parsed.merchant?.value) noteParts.push(parsed.merchant.value);
      if (parsed.note) noteParts.push(parsed.note);
      const combinedNote = noteParts.join(' — ').slice(0, 500);
      if (combinedNote) {
        setValue('note', combinedNote, { shouldDirty: true });
        nextConf.note = parsed.merchant?.confidence ?? 'medium';
      }

      setParsedReceipt(parsed);
      setConfidence(nextConf);
      setShowDetails(false);
    },
    [categories, selectedCat, setValue],
  );

  const handleScanError = useCallback(
    (code: string) => {
      switch (code) {
        case 'nothing_parsed':
        case 'no_text':
          toast.error(t('Could not extract bill details. Please enter manually.'));
          break;
        case 'timeout':
          toast.error(t('Bill scan timed out. Please try again.'));
          break;
        case 'permission_denied':
          toast.error(t('Camera permission is required to scan bills.'));
          break;
        default:
          toast.error(t('Bill scan failed. Please try again.'));
      }
    },
    [t],
  );

  const {
    nativeAvailable,
    isEntitled,
    verifying,
    status: scanStatus,
    startScan,
  } = useBillScan({
    categories,
    onParsed: applyParsedReceipt,
    onRequireUpgrade: () => {
      toast(t('Upgrade to Premium to unlock on-device Bill Scan'));
      navigate('/support');
    },
    onError: handleScanError,
  });

  const handleParseText = () => {
    const lines = rawInput
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) {
      toast.error(t('Please paste receipt text first.'));
      return;
    }
    const parsed = parseReceipt(lines, categories);
    const hasUseful =
      parsed.amount !== null ||
      parsed.date !== null ||
      parsed.merchant !== null ||
      parsed.categoryId !== null;
    if (!hasUseful) {
      toast.error(t('Could not extract bill details. Please enter manually.'));
      setParsedReceipt(parsed);
      return;
    }
    applyParsedReceipt(parsed);
    toast.success(t('Bill details extracted'));
  };

  const handleReset = () => {
    setRawInput('');
    setParsedReceipt(null);
    setConfidence({});
    setShowDetails(false);
    reset({
      amount: '',
      note: '',
      categoryId: '',
      sector: '',
      accountId: '',
      source: 'cash',
      date: today,
    });
  };

  const onSubmit = handleSubmit(async (data) => {
    const chosenCatId = data.categoryId || categories[0]?._id;
    const parsedAmount = parseFloat(data.amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      toast.error(t('Please enter a valid amount'));
      return;
    }

    await createEntry.mutateAsync({
      type: 'expense',
      amount: parsedAmount,
      note: data.note,
      categoryId: chosenCatId,
      sector: data.sector || undefined,
      source: data.source,
      date: data.date,
      accountId: data.accountId || undefined,
    });
    handleReset();
  });

  const fieldHighlight = (field: 'amount' | 'date' | 'note') => {
    const conf = confidence[field];
    if (!conf) return '';
    return conf === 'low'
      ? 'border-mustard bg-mustard/10 ring-1 ring-mustard/40'
      : 'border-sage bg-sage/5 ring-1 ring-sage/30';
  };

  return (
    <div className="min-h-full">
      <PageHeader
        title={t('Bill Scanner')}
        subtitle={t('Scan a receipt or paste bill text to extract expense details')}
        action={
          isEntitled ? (
            <button
              type="button"
              onClick={handleReset}
              className="btn-ghost text-sm gap-1.5"
            >
              <RotateCcw size={15} />
              <span>{t('Scan Another')}</span>
            </button>
          ) : undefined
        }
      />

      {!isEntitled ? (
        <div className="px-4 md:px-8 pb-12">
          <ProFeatureGate
            featureName="Mobile Bill & Receipt Scanner"
            description="Scan paper receipts and invoices using your camera or gallery with on-device OCR. Subscribe to Pro to unlock the Bill Scanner."
          />
        </div>
      ) : (
      <div className="px-4 md:px-8 pb-12 grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Capture / Input */}
        <div className="lg:col-span-5 space-y-4">
          <div className="card p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-xl bg-terra/10 text-terra flex items-center justify-center">
                  <ScanLine size={18} />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-ink">
                    {t('Capture or Paste Bill')}
                  </h2>
                  <p className="text-[11px] text-ink/50">
                    {t('Supports English & Bengali receipts')}
                  </p>
                </div>
              </div>
              {nativeAvailable && !isEntitled && (
                <span className="px-2 py-0.5 rounded-full bg-mustard/20 text-mustard-dark text-[10px] font-bold">
                  {t('Premium')}
                </span>
              )}
            </div>

            {/* Language Selector */}
            <div className="flex items-center justify-between gap-2 pt-1">
              <span className="text-xs font-semibold text-ink/70">
                {t('Scan language')}
              </span>
              <div className="flex gap-1">
                {(['auto', 'en', 'bn'] as ScanLanguage[]).map((lang) => (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => setScanLang(lang)}
                    className={cx(
                      'px-2.5 py-1 rounded-lg text-xs font-semibold border transition-all',
                      scanLang === lang
                        ? 'bg-ink text-white border-ink'
                        : 'bg-white border-paper-mist2 text-ink/70 hover:bg-paper-mist',
                    )}
                  >
                    {lang === 'auto'
                      ? t('Auto')
                      : lang === 'en'
                        ? t('English')
                        : t('Bengali')}
                  </button>
                ))}
              </div>
            </div>

            {/* Native Camera / Gallery Buttons */}
            {nativeAvailable ? (
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={verifying || scanStatus === 'scanning'}
                  onClick={() => startScan('camera', scanLang)}
                  className="btn-primary text-xs gap-1.5 py-2.5"
                >
                  {verifying || scanStatus === 'scanning' ? (
                    <Spinner />
                  ) : isEntitled ? (
                    <Camera size={15} />
                  ) : (
                    <Lock size={14} />
                  )}
                  <span>{t('Scan from Camera')}</span>
                </button>
                <button
                  type="button"
                  disabled={verifying || scanStatus === 'scanning'}
                  onClick={() => startScan('gallery', scanLang)}
                  className="btn-ghost text-xs gap-1.5 py-2.5 border border-paper-mist2"
                >
                  <ImageIcon size={15} />
                  <span>{t('Choose from Gallery')}</span>
                </button>
              </div>
            ) : (
              <div className="p-3 rounded-xl bg-paper-mist border border-paper-mist2 text-xs text-ink/70 leading-relaxed">
                {t(
                  'Camera & gallery OCR works in the Abmiti mobile app. On web, paste receipt text below to auto-extract amount, date, merchant, and category.',
                )}
              </div>
            )}

            {/* Paste Receipt Text */}
            <div className="space-y-2 pt-2 border-t border-paper-mist2">
              <label className="label mb-0 flex items-center gap-1.5">
                <FileText size={13} className="text-ink/50" />
                <span>{t('Paste Receipt / Bill Text')}</span>
              </label>
              <textarea
                value={rawInput}
                onChange={(e) => setRawInput(e.target.value)}
                rows={7}
                placeholder={t('Paste receipt or bill text here…')}
                className="input resize-y text-xs font-mono leading-relaxed"
              />
              <button
                type="button"
                onClick={handleParseText}
                className="btn-sage w-full text-sm gap-2"
              >
                <Sparkles size={15} />
                <span>{t('Parse Bill Text')}</span>
              </button>
            </div>
          </div>

          {/* Parsed Summary / Details */}
          {parsedReceipt && (
            <div className="card p-4 space-y-2.5 border border-mustard/40 bg-mustard/10">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-ink">
                  {t('Review before saving')}
                </p>
                {(parsedReceipt.items.length > 0 || parsedReceipt.rawText) && (
                  <button
                    type="button"
                    onClick={() => setShowDetails((v) => !v)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-terra hover:underline"
                  >
                    <span>
                      {showDetails
                        ? t('Hide scan details')
                        : parsedReceipt.items.length > 0
                          ? t('View {{count}} items', {
                              count: parsedReceipt.items.length,
                            })
                          : t('View raw text')}
                    </span>
                    {showDetails ? (
                      <ChevronUp size={13} />
                    ) : (
                      <ChevronDown size={13} />
                    )}
                  </button>
                )}
              </div>
              <p className="text-[11px] text-ink/70">
                {t(
                  'Auto-filled from bill scan. Please verify all fields before saving.',
                )}
              </p>

              <div className="flex flex-wrap gap-1.5">
                {parsedReceipt.merchant && (
                  <span className="px-2 py-0.5 rounded-md bg-white/80 border border-paper-mist2 text-[11px] font-medium">
                    {parsedReceipt.merchant.value}
                  </span>
                )}
                {parsedReceipt.ticketInfo &&
                  (parsedReceipt.ticketInfo.from || parsedReceipt.ticketInfo.to) && (
                    <span className="px-2 py-0.5 rounded-md bg-white/80 border border-paper-mist2 text-[11px] font-medium">
                      {[parsedReceipt.ticketInfo.from, parsedReceipt.ticketInfo.to]
                        .filter(Boolean)
                        .join(' → ')}
                      {parsedReceipt.ticketInfo.seats
                        ? ` (${parsedReceipt.ticketInfo.seats})`
                        : ''}
                    </span>
                  )}
                {parsedReceipt.breakdown.subtotal !== undefined && (
                  <span className="px-2 py-0.5 rounded-md bg-white/80 border border-paper-mist2 text-[11px]">
                    {t('Subtotal')}: {formatBDT(parsedReceipt.breakdown.subtotal)}
                  </span>
                )}
                {parsedReceipt.breakdown.discount !== undefined &&
                  parsedReceipt.breakdown.discount > 0 && (
                    <span className="px-2 py-0.5 rounded-md bg-sage/15 border border-sage/30 text-sage-dark text-[11px] font-medium">
                      {t('Discount')}: -
                      {formatBDT(parsedReceipt.breakdown.discount)}
                    </span>
                  )}
                {parsedReceipt.breakdown.vat !== undefined &&
                  parsedReceipt.breakdown.vat > 0 && (
                    <span className="px-2 py-0.5 rounded-md bg-white/80 border border-paper-mist2 text-[11px]">
                      {t('VAT')}: {formatBDT(parsedReceipt.breakdown.vat)}
                    </span>
                  )}
              </div>

              {showDetails && (
                <div className="pt-2 border-t border-mustard/25 space-y-2 text-xs">
                  {parsedReceipt.items.length > 0 && (
                    <div className="space-y-1">
                      {parsedReceipt.items.map((item, idx) => (
                        <div
                          key={`${item.name}-${idx}`}
                          className="flex items-center justify-between gap-2 text-[11px]"
                        >
                          <span className="truncate text-ink/80">
                            {item.qty ? `${item.qty}× ` : ''}
                            {item.name}
                          </span>
                          <span className="font-semibold tabular-nums">
                            {formatBDT(item.total)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                  {parsedReceipt.rawText && (
                    <pre className="p-2 rounded-lg bg-white/75 border border-paper-mist2 text-[10px] font-mono whitespace-pre-wrap max-h-40 overflow-y-auto text-ink/75">
                      {parsedReceipt.rawText}
                    </pre>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right: Review & Save Form */}
        <div className="lg:col-span-7">
          <form onSubmit={onSubmit} className="card p-5 space-y-4">
            <h2 className="text-sm font-bold text-ink">
              {t('Expense Details')}
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="label">{t('Amount (৳)')}</label>
                <input
                  {...register('amount', { required: true })}
                  type="number"
                  step="any"
                  min="0.01"
                  placeholder="0.00"
                  className={cx('input font-semibold', fieldHighlight('amount'))}
                />
              </div>

              <div>
                <label className="label">{t('Date')}</label>
                <input
                  {...register('date', { required: true })}
                  type="date"
                  className={cx('input', fieldHighlight('date'))}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="label">{t('Category')}</label>
                <select
                  {...register('categoryId')}
                  className={cx(
                    'input',
                    confidence.categoryId &&
                      'border-sage bg-sage/5 ring-1 ring-sage/30',
                  )}
                >
                  <option value="">{t('Select category')}</option>
                  {categories.map((cat) => (
                    <option key={cat._id} value={cat._id}>
                      {cat.icon ? `${cat.icon} ` : ''}
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="label">{t('Payment Source')}</label>
                <select {...register('source')} className="input">
                  {PAYMENT_SOURCES.map((src) => (
                    <option key={src} value={src}>
                      {sourceLabel[src]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {accounts.length > 0 && (
              <div>
                <label className="label">{t('Account (optional)')}</label>
                <select {...register('accountId')} className="input">
                  <option value="">{t('No account')}</option>
                  {accounts.map((acc) => (
                    <option key={acc._id} value={acc._id}>
                      {acc.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="label">{t('Note')}</label>
              <textarea
                {...register('note')}
                rows={3}
                placeholder={t('Merchant or bill note…')}
                className={cx('input resize-none', fieldHighlight('note'))}
              />
            </div>

            <div>
              <label className="label">{t('Sector (optional)')}</label>
              <input
                {...register('sector')}
                type="text"
                placeholder={t('e.g. Groceries, Utilities')}
                className="input"
              />
            </div>

            <div className="pt-2 flex flex-wrap gap-3">
              <button
                type="submit"
                disabled={createEntry.isPending}
                className="btn-primary flex-1 min-w-[160px] gap-2"
              >
                {createEntry.isPending ? <Spinner /> : <ScanLine size={16} />}
                <span>{t('Save Expense')}</span>
              </button>
              <button
                type="button"
                onClick={() => navigate('/entries')}
                className="btn-ghost border border-paper-mist2"
              >
                {t('View Entries')}
              </button>
            </div>
          </form>
        </div>
      </div>
      )}
    </div>
  );
}
