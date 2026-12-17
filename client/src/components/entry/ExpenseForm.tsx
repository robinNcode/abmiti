import { useState, useMemo, useEffect, useCallback } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Camera, Image as ImageIcon, Lock, ScanLine } from 'lucide-react';
import {
  useCreateEntry,
  useCategories,
  useAccounts,
  useCreateCategory,
  useBudget,
  useBudgetMutations,
} from '@/hooks';
import { PaymentSource, EntryType } from '@/types';
import { Spinner, Modal } from '@/components/ui';
import { sourceLabel, cx, categoryTypeForEntry, formatBDT } from '@/utils';
import { useTranslation } from 'react-i18next';
import { useBillScan } from '@/features/billScan/useBillScan';
import { ConfidenceLevel, ParsedReceipt } from '@/features/billScan/receiptParser';
import { ScanLanguage } from '@/features/billScan/bridge';

interface Props {
  onSuccess?: () => void;
  type?: EntryType;
  initialBudgetLineId?: string;
  initialAmount?: string | number;
  initialNote?: string;
  initialCategoryId?: string;
}

export default function ExpenseForm({
  onSuccess,
  type = 'expense',
  initialBudgetLineId,
  initialAmount,
  initialNote,
  initialCategoryId,
}: Props) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [showAddCat, setShowAddCat] = useState(false);
  const [showScanOptions, setShowScanOptions] = useState(false);
  const [scanLang, setScanLang] = useState<ScanLanguage>('auto');
  const [scanBanner, setScanBanner] = useState(false);
  const [lastParsedReceipt, setLastParsedReceipt] = useState<ParsedReceipt | null>(null);
  const [showScanDetails, setShowScanDetails] = useState(false);
  const [scanConfidence, setScanConfidence] = useState<
    Partial<Record<'amount' | 'date' | 'note' | 'categoryId', ConfidenceLevel>>
  >({});
  const [newCatName, setNewCatName] = useState('');
  const [newCatIcon, setNewCatIcon] = useState('🏷️');
  const [newCatColor, setNewCatColor] = useState('#BF6046');
  const [showAllCategories, setShowAllCategories] = useState(false);

  const { data: budget } = useBudget();
  const budgetMutations = useBudgetMutations();

  const [selectedLineId, setSelectedLineId] = useState<string | null>(
    initialBudgetLineId ?? null,
  );

  const { register, handleSubmit, watch, setValue, reset } = useForm({
    defaultValues: {
      amount: initialAmount !== undefined ? String(initialAmount) : '',
      note: initialNote ?? '',
      categoryId: initialCategoryId ?? '',
      sector: '',
      accountId: '',
      source: 'cash' as PaymentSource,
      date: new Date().toISOString().split('T')[0],
    },
  });

  const createEntry = useCreateEntry();
  const createCategory = useCreateCategory();
  const categoryType = categoryTypeForEntry(type);
  const { data: categories = [] } = useCategories(categoryType);
  const { data: accounts = [] } = useAccounts();
  const selectedCat = watch('categoryId');

  const applyScannedReceipt = useCallback(
    (parsed: ParsedReceipt) => {
      const currentAmount = watch('amount').trim();
      const currentNote = watch('note').trim();
      const hasUserInput =
        (currentAmount !== '' && currentAmount !== String(initialAmount ?? '')) ||
        (currentNote !== '' && currentNote !== (initialNote ?? ''));

      if (
        hasUserInput &&
        !window.confirm(t('Replace your typed values with scanned bill data?'))
      ) {
        return;
      }

      const nextConf: Partial<Record<'amount' | 'date' | 'note' | 'categoryId', ConfidenceLevel>> = {};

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

      setLastParsedReceipt(parsed);
      setShowScanDetails(false);
      setScanConfidence(nextConf);
      setScanBanner(true);
      setShowScanOptions(false);
    },
    [initialAmount, initialNote, setValue, t, watch],
  );

  const handleScanError = useCallback(
    (code: string) => {
      setShowScanOptions(false);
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
    onParsed: applyScannedReceipt,
    onRequireUpgrade: () => {
      setShowScanOptions(false);
      toast(t('Upgrade to Premium to unlock on-device Bill Scan'));
      navigate('/support');
    },
    onError: handleScanError,
  });

  const selectedLine = useMemo(() => {
    if (!budget?.lines || !selectedLineId) return null;
    return budget.lines.find((l) => l._id === selectedLineId) || null;
  }, [budget?.lines, selectedLineId]);

  useEffect(() => {
    if (initialBudgetLineId) {
      setSelectedLineId(initialBudgetLineId);
    }
  }, [initialBudgetLineId]);

  // When selectedLine changes, auto-select its first linked category if not yet set
  useEffect(() => {
    if (selectedLine && selectedLine.linkedCategoryIds.length > 0) {
      if (!watch('categoryId') || !selectedLine.linkedCategoryIds.includes(watch('categoryId'))) {
        setValue('categoryId', selectedLine.linkedCategoryIds[0]);
      }
    }
  }, [selectedLine, setValue, watch]);

  const displayCategories = useMemo(() => {
    if (!selectedLine || showAllCategories || selectedLine.linkedCategoryIds.length === 0) {
      return categories;
    }
    const linkedSet = new Set(selectedLine.linkedCategoryIds);
    const filtered = categories.filter((c) => linkedSet.has(c._id));
    return filtered.length > 0 ? filtered : categories;
  }, [categories, selectedLine, showAllCategories]);

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!newCatName.trim()) return;
    try {
      const newCat = await createCategory.mutateAsync({
        name: newCatName.trim(),
        icon: newCatIcon,
        color: newCatColor,
        type: categoryType,
      });
      setValue('categoryId', newCat._id);

      // Auto-link newly created category to selected budget line if active
      if (budget && selectedLine) {
        const currentLinked = selectedLine.linkedCategoryIds ?? [];
        if (!currentLinked.includes(newCat._id)) {
          budgetMutations.updateLine.mutate({
            id: budget._id,
            lineId: selectedLine._id,
            line: {
              linkedCategoryIds: [...currentLinked, newCat._id],
            },
          });
        }
      }

      setShowAddCat(false);
      setNewCatName('');
    } catch (err) {
      // toast is already handled by hook
    }
  };

  const onSubmit = handleSubmit(async (data) => {
    const chosenCatId = data.categoryId || categories[0]?._id;

    // If a budget line is selected but has no linked categories yet, link this category
    if (budget && selectedLine && chosenCatId) {
      const currentLinked = selectedLine.linkedCategoryIds ?? [];
      if (!currentLinked.includes(chosenCatId)) {
        budgetMutations.updateLine.mutate({
          id: budget._id,
          lineId: selectedLine._id,
          line: {
            linkedCategoryIds: [...currentLinked, chosenCatId],
          },
        });
      }
    }

    await createEntry.mutateAsync({
      type,
      amount: parseFloat(data.amount),
      note: data.note,
      categoryId: chosenCatId,
      sector: data.sector,
      source: data.source,
      date: data.date,
      accountId: data.accountId,
    });
    reset({
      amount: '',
      note: '',
      categoryId: '',
      accountId: '',
      source: 'cash',
      date: new Date().toISOString().split('T')[0],
    });
    setScanBanner(false);
    setLastParsedReceipt(null);
    setShowScanDetails(false);
    setScanConfidence({});
    onSuccess?.();
  });

  const scanHighlightClass = (field: 'amount' | 'date' | 'note') => {
    const conf = scanConfidence[field];
    if (!conf) return '';
    return conf === 'low'
      ? 'border-mustard bg-mustard/10 ring-1 ring-mustard/40'
      : 'border-sage bg-sage/5 ring-1 ring-sage/30';
  };

  return (
    <form onSubmit={onSubmit} className="space-y-3">
      {/* Native Shell Bill Scan Button (hidden in plain browser) */}
      {!nativeAvailable && type === 'expense' && (
        <button
          type="button"
          onClick={() => {
            onSuccess?.();
            navigate('/bill-scanner');
          }}
          className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-xl border border-terra/35 bg-terra/5 text-terra hover:bg-terra/10 text-xs font-semibold transition-all"
        >
          <ScanLine size={15} />
          <span>{t('Open Bill Scanner')}</span>
        </button>
      )}
      {nativeAvailable && type === 'expense' && (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              disabled={verifying || scanStatus === 'scanning'}
              onClick={() => {
                if (!isEntitled) {
                  toast(t('Upgrade to Premium to unlock on-device Bill Scan'));
                  navigate('/support');
                  return;
                }
                setShowScanOptions((v) => !v);
              }}
              className={cx(
                'w-full flex items-center justify-center gap-2 py-2 px-3 rounded-xl border text-xs font-semibold transition-all',
                isEntitled
                  ? 'border-terra/40 bg-terra/5 text-terra hover:bg-terra/10'
                  : 'border-paper-mist2 bg-paper-mist text-ink/70 hover:border-mustard',
              )}
            >
              {verifying || scanStatus === 'scanning' ? (
                <>
                  <Spinner />
                  <span>{t('Scanning receipt…')}</span>
                </>
              ) : (
                <>
                  {isEntitled ? <ScanLine size={15} /> : <Lock size={14} />}
                  <span>{t('Scan bill')}</span>
                  {!isEntitled && (
                    <span className="ml-1 px-1.5 py-0.5 text-[10px] rounded-full bg-mustard/20 text-mustard-dark font-bold">
                      {t('Premium')}
                    </span>
                  )}
                </>
              )}
            </button>
          </div>

          {showScanOptions && isEntitled && (
            <div className="p-2.5 rounded-xl border border-paper-mist2 bg-paper-mist space-y-2">
              <div className="flex items-center justify-between text-[11px] text-ink/70">
                <span className="font-semibold">{t('Scan language')}</span>
                <div className="flex gap-1">
                  {(['auto', 'en', 'bn'] as ScanLanguage[]).map((lang) => (
                    <button
                      key={lang}
                      type="button"
                      onClick={() => setScanLang(lang)}
                      className={cx(
                        'px-2 py-0.5 rounded-md text-[10px] font-semibold border transition-all',
                        scanLang === lang
                          ? 'bg-ink text-white border-ink'
                          : 'bg-white border-paper-mist2 text-ink/70',
                      )}
                    >
                      {lang === 'auto' ? t('Auto') : lang === 'en' ? t('English') : t('Bengali')}
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => startScan('camera', scanLang)}
                  className="flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg bg-terra text-white text-xs font-semibold"
                >
                  <Camera size={14} />
                  <span>{t('Scan from Camera')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => startScan('gallery', scanLang)}
                  className="flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg border border-paper-mist2 bg-white text-ink text-xs font-semibold"
                >
                  <ImageIcon size={14} />
                  <span>{t('Choose from Gallery')}</span>
                </button>
              </div>
            </div>
          )}

          {scanBanner && (
            <div className="p-2.5 rounded-xl border border-mustard/40 bg-mustard/10 text-xs text-ink space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <p className="font-semibold">{t('Review before saving')}</p>
                {lastParsedReceipt && (lastParsedReceipt.items.length > 0 || lastParsedReceipt.rawText) && (
                  <button
                    type="button"
                    onClick={() => setShowScanDetails((v) => !v)}
                    className="text-[11px] font-semibold text-terra hover:underline"
                  >
                    {showScanDetails
                      ? t('Hide scan details')
                      : lastParsedReceipt.items.length > 0
                        ? t('View {{count}} items', { count: lastParsedReceipt.items.length })
                        : t('View raw text')}
                  </button>
                )}
              </div>
              <p className="text-[11px] text-ink/70">
                {t('Auto-filled from bill scan. Please verify all fields before saving.')}
              </p>

              {lastParsedReceipt && (
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {lastParsedReceipt.merchant && (
                    <span className="px-2 py-0.5 rounded-md bg-white/80 border border-paper-mist2 text-[10px] font-medium">
                      {lastParsedReceipt.merchant.value}
                    </span>
                  )}
                  {lastParsedReceipt.ticketInfo && (lastParsedReceipt.ticketInfo.from || lastParsedReceipt.ticketInfo.to) && (
                    <span className="px-2 py-0.5 rounded-md bg-white/80 border border-paper-mist2 text-[10px] font-medium">
                      {[lastParsedReceipt.ticketInfo.from, lastParsedReceipt.ticketInfo.to].filter(Boolean).join(' → ')}
                      {lastParsedReceipt.ticketInfo.seats ? ` (${lastParsedReceipt.ticketInfo.seats})` : ''}
                    </span>
                  )}
                  {lastParsedReceipt.breakdown.subtotal !== undefined && (
                    <span className="px-2 py-0.5 rounded-md bg-white/80 border border-paper-mist2 text-[10px]">
                      {t('Subtotal')}: {formatBDT(lastParsedReceipt.breakdown.subtotal)}
                    </span>
                  )}
                  {lastParsedReceipt.breakdown.discount !== undefined && lastParsedReceipt.breakdown.discount > 0 && (
                    <span className="px-2 py-0.5 rounded-md bg-sage/15 border border-sage/30 text-sage-dark text-[10px] font-medium">
                      {t('Discount')}: -{formatBDT(lastParsedReceipt.breakdown.discount)}
                    </span>
                  )}
                  {lastParsedReceipt.breakdown.vat !== undefined && lastParsedReceipt.breakdown.vat > 0 && (
                    <span className="px-2 py-0.5 rounded-md bg-white/80 border border-paper-mist2 text-[10px]">
                      {t('VAT')}: {formatBDT(lastParsedReceipt.breakdown.vat)}
                    </span>
                  )}
                </div>
              )}

              {showScanDetails && lastParsedReceipt && (
                <div className="pt-1.5 border-t border-mustard/25 space-y-1.5">
                  {lastParsedReceipt.items.length > 0 && (
                    <div className="max-h-32 overflow-y-auto space-y-0.5 text-[11px]">
                      {lastParsedReceipt.items.map((item, idx) => (
                        <div key={idx} className="flex justify-between gap-2 text-ink/80">
                          <span className="truncate">
                            {item.qty && item.qty > 1 ? `${item.qty}× ` : ''}
                            {item.name}
                          </span>
                          <span className="font-mono shrink-0">{formatBDT(item.total)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                  {lastParsedReceipt.rawText && (
                    <pre className="max-h-24 overflow-y-auto whitespace-pre-wrap text-[10px] text-ink/60 bg-white/70 p-1.5 rounded-lg border border-paper-mist2">
                      {lastParsedReceipt.rawText}
                    </pre>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}
      {/* Budget Line Selector & Sub-items (for expense type) */}
      {budget && budget.lines.length > 0 && type === 'expense' && (
        <div className="space-y-2 pb-2.5 border-b border-paper-mist">
          <div className="flex items-center justify-between">
            <label className="label mb-0">{t('Budget Line')}</label>
            {selectedLine && (
              <span className="text-xs font-semibold text-sage">
                {selectedLine.icon} {selectedLine.name}
              </span>
            )}
          </div>

          <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
            <button
              type="button"
              onClick={() => setSelectedLineId(null)}
              className={cx(
                'px-2.5 py-1 rounded-lg text-xs font-semibold whitespace-nowrap transition-all border',
                !selectedLineId
                  ? 'bg-ink text-white border-ink'
                  : 'border-paper-mist2 bg-paper-mist text-ink/60 hover:text-ink',
              )}
            >
              {t('All')}
            </button>
            {budget.lines
              .filter((l) => l.isActive)
              .map((l) => (
                <button
                  key={l._id}
                  type="button"
                  onClick={() => {
                    setSelectedLineId(l._id);
                    if (l.linkedCategoryIds.length > 0) {
                      setValue('categoryId', l.linkedCategoryIds[0]);
                    }
                  }}
                  className={cx(
                    'px-2.5 py-1 rounded-lg text-xs font-semibold whitespace-nowrap transition-all flex items-center gap-1.5 border',
                    selectedLineId === l._id
                      ? 'bg-terra text-white border-terra shadow-sm'
                      : 'border-paper-mist2 bg-paper-mist text-ink/70 hover:border-terra/30',
                  )}
                >
                  <span>{l.icon}</span>
                  <span>{l.name}</span>
                </button>
              ))}
          </div>

          {/* Quick Sub-items row */}
          {selectedLine && (selectedLine.subItems?.length ?? 0) > 0 && (
            <div className="pt-1">
              <p className="text-[10px] font-semibold text-ink/40 uppercase tracking-wider mb-1">
                {t('Budget Sub-items')}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {selectedLine.subItems.map((sub) => (
                  <button
                    key={sub.name}
                    type="button"
                    onClick={() => {
                      setValue('note', sub.name);
                      if (sub.expectedAmount > 0) {
                        setValue('amount', String(sub.expectedAmount));
                      }
                    }}
                    className="text-xs px-2.5 py-1 rounded-md bg-paper-mist2/60 hover:bg-paper-mist2 text-ink/80 hover:text-ink font-medium border border-paper-mist2 transition-all flex items-center gap-1"
                  >
                    <span>{sub.name}</span>
                    {sub.expectedAmount > 0 && (
                      <span className="text-[10px] text-ink/50">({formatBDT(sub.expectedAmount)})</span>
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Category grid */}
      <div>
        <div className="flex items-center justify-between mb-1">
          <label className="label mb-0">{t('category')}</label>
          {selectedLine && selectedLine.linkedCategoryIds.length > 0 && (
            <button
              type="button"
              onClick={() => setShowAllCategories((v) => !v)}
              className="text-[11px] text-terra font-semibold hover:underline"
            >
              {showAllCategories ? t('Show line categories') : t('Show all categories')}
            </button>
          )}
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          {displayCategories.map((cat) => (
            <button key={cat._id} type="button"
              onClick={() => setValue('categoryId', cat._id)}
              className={cx(
                'flex flex-col items-center gap-1 py-2.5 px-1 rounded-xl border text-xs font-semibold transition-all duration-150',
                selectedCat === cat._id
                  ? 'bg-terra text-white border-terra shadow-sm scale-95'
                  : 'border-paper-mist2 bg-paper-mist hover:border-terra/40 text-ink/70',
              )}>
              <span className="text-lg leading-none">{cat.icon}</span>
              <span className="truncate w-full text-center text-[10px]">{cat.name}</span>
            </button>
          ))}
          <button type="button"
            onClick={() => setShowAddCat(true)}
            className="flex flex-col items-center justify-center gap-1 py-2.5 px-1 rounded-xl border border-dashed border-paper-mist2 bg-paper-mist hover:border-terra/40 text-ink/70 text-xs font-semibold transition-all duration-150">
            <span className="text-lg leading-none">＋</span>
            <span className="truncate w-full text-center text-[10px]">{t('Add New')}</span>
          </button>
        </div>

        <Modal open={showAddCat} onClose={() => setShowAddCat(false)} title={t('Create New Category')}>
          <form onSubmit={handleCreateCategory} className="space-y-4">
            <div>
              <label className="label">{t('Category Name')}</label>
              <input
                type="text"
                required
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                placeholder={t('e.g. Subscriptions, Gifts')}
                className="input"
              />
            </div>
            
            <div>
              <label className="label">{t('Select Icon')}</label>
              <div className="grid grid-cols-6 gap-2">
                {['🏷️', '🍔', '🚗', '🏠', '🎮', '🏥', '🎓', '✈️', '🛒', '💰', '📈', '🎁'].map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => setNewCatIcon(emoji)}
                    className={cx(
                      "w-10 h-10 rounded-xl flex items-center justify-center text-xl border transition-all",
                      newCatIcon === emoji ? "border-terra bg-terra/10 shadow-sm" : "border-paper-mist2 hover:bg-paper-mist"
                    )}
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="label">{t('Select Color')}</label>
              <div className="flex flex-wrap gap-2">
                {['#BF6046', '#2E7D32', '#1565C0', '#E65100', '#6A1B9A', '#F57F17', '#37474F'].map((color) => (
                  <button
                    key={color}
                    type="button"
                    onClick={() => setNewCatColor(color)}
                    className={cx(
                      "w-8 h-8 rounded-full border-2 transition-all",
                      newCatColor === color ? "border-ink scale-110" : "border-transparent"
                    )}
                    style={{ backgroundColor: color }}
                  />
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={createCategory.isPending}
              className={cx('btn-primary w-full mt-2', createCategory.isPending && 'opacity-70')}
            >
              {createCategory.isPending ? <Spinner /> : t('createCategory')}
            </button>
          </form>
        </Modal>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="label mb-0">{t('Amount (BDT) *')}</label>
            {scanConfidence.amount && (
              <span
                className={cx(
                  'text-[10px] font-semibold px-1.5 py-0.5 rounded',
                  scanConfidence.amount === 'low'
                    ? 'bg-mustard/20 text-mustard-dark'
                    : 'bg-sage/15 text-sage',
                )}
              >
                {scanConfidence.amount === 'low' ? t('low confidence') : t('from scan')}
              </span>
            )}
          </div>
          <input {...register('amount', { required: true })} type="number" step="0.01" min="0.01"
            placeholder="0" className={cx('input', scanHighlightClass('amount'))} />
        </div>
        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="label mb-0">{t('date')}</label>
            {scanConfidence.date && (
              <span
                className={cx(
                  'text-[10px] font-semibold px-1.5 py-0.5 rounded',
                  scanConfidence.date === 'low'
                    ? 'bg-mustard/20 text-mustard-dark'
                    : 'bg-sage/15 text-sage',
                )}
              >
                {scanConfidence.date === 'low' ? t('low confidence') : t('from scan')}
              </span>
            )}
          </div>
          <input {...register('date')} type="date" className={cx('input', scanHighlightClass('date'))} />
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between mb-1">
          <label className="label mb-0">{t('Description')}</label>
          {scanConfidence.note && (
            <span
              className={cx(
                'text-[10px] font-semibold px-1.5 py-0.5 rounded',
                scanConfidence.note === 'low'
                  ? 'bg-mustard/20 text-mustard-dark'
                  : 'bg-sage/15 text-sage',
              )}
            >
              {scanConfidence.note === 'low' ? t('low confidence') : t('from scan')}
            </span>
          )}
        </div>
        <input {...register('note')} placeholder={t('House rent, groceries...')} className={cx('input', scanHighlightClass('note'))} />
      </div>

      {type === 'investment' && (
        <div>
          <label className="label">{t('Sector')}</label>
          <input {...register('sector')} placeholder={t('Stock, Real estate, Crypto...')} className="input" />
        </div>
      )}

      <div>
        <label className="label">{t('Paid Via')}</label>
        <div className="grid grid-cols-3 gap-1.5">
          {(Object.entries(sourceLabel) as [PaymentSource, string][]).slice(0, 6).map(([v, l]) => (
            <button key={v} type="button"
              onClick={() => setValue('source', v)}
              className={cx(
                'py-2 px-1 rounded-lg border text-xs font-medium transition-all',
                watch('source') === v
                  ? 'bg-ink text-white border-ink'
                  : 'border-paper-mist2 hover:bg-paper-mist text-ink/60',
              )}>
              {l.split(' ').slice(0, 1).join(' ')} {t(v)}
            </button>
          ))}
        </div>
      </div>

      {/* Account selection - only for savings type */}
      {type === 'savings' && (
        <div>
          <label className="label">{t('account')}</label>
          <select {...register('accountId')} className="input">
            <option value="">{accounts.length ? t('— Select account —') : t('No accounts available')}</option>
            {accounts.map((acc) => (
              <option key={acc._id} value={acc._id}>
                {acc.name} ({acc.balance} BDT)
              </option>
            ))}
          </select>
        </div>
      )}

      <button type="submit" disabled={createEntry.isPending}
        className={cx('btn-primary w-full mt-1', createEntry.isPending && 'opacity-70')}>
        {createEntry.isPending ? <Spinner /> : 
          type === 'expense' ? `− ${t('addExpense')}` :
          type === 'savings' ? `💰 ${t('addSavings')}` :
          type === 'payable' ? `📤 ${t('addPayable')}` :
          type === 'receivable' ? `📥 ${t('addReceivable')}` :
          `− ${t('add')}`
        }
      </button>
    </form>
  );
}
