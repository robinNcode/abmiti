import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, ScanLine } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useEntries } from '@/hooks';
import { useMonthStore } from '@/store/monthStore';
import { PageHeader, Modal, EmptyState, Spinner } from '@/components/ui';
import SmsEntryForm from '@/components/entry/SmsEntryForm';
import ExpenseForm from '@/components/entry/ExpenseForm';
import EntryRow from '@/components/entry/EntryRow';
import TransferForm from '@/components/entry/TransferForm';
import { cx } from '@/utils';
import { formatNumber } from '@/utils';

type TypeFilter = 'all' | 'income' | 'expense' | 'investment' | 'savings' | 'payable' | 'receivable';

export default function EntriesPage() {
  const { month, year } = useMonthStore();
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [page, setPage] = useState(1);
  const [modal, setModal] = useState<'income' | 'expense' | 'investment' | 'savings' | 'payable' | 'receivable' | 'transfer' | 'add_menu' | null>(null);
  const { t } = useTranslation();

  const { data, isLoading } = useEntries({
    month, year,
    type: typeFilter === 'all' ? undefined : typeFilter,
    page,
    limit: 15,
  });

  const entries = data?.data ?? [];
  const totalPages = data?.meta?.totalPages ?? 1;
  const total = data?.meta?.total ?? 0;

  const filterBtns: { key: TypeFilter; transKey: string }[] = [
    { key: 'all', transKey: 'all' },
    { key: 'income', transKey: 'income' },
    { key: 'expense', transKey: 'expense' },
    { key: 'investment', transKey: 'investment' },
    { key: 'savings', transKey: 'savings' },
    { key: 'payable', transKey: 'payable' },
    { key: 'receivable', transKey: 'receivable' },
  ];

  return (
    <div className="min-h-full">
      <PageHeader
        title={t('entriesTitle')}
        subtitle={`${formatNumber(total)} ${t('monthlyEntries')}`}
        action={
          <>
            {/* Desktop: 7 buttons + Scan Bill */}
            <div className="hidden xl:flex flex-wrap flex-wrap gap-2">
              <Link to="/bill-scanner" className="btn-ghost border border-terra/30 text-terra text-sm min-h-[44px] gap-1.5">
                <ScanLine size={15} />
                <span>{t('Scan Bill')}</span>
              </Link>
              <button onClick={() => setModal('income')}     className="btn-sage text-sm min-h-[44px]">↑ {t('addIncome')}</button>
              <button onClick={() => setModal('expense')}    className="btn-primary text-sm min-h-[44px]">↓ {t('addExpense')}</button>
              <button onClick={() => setModal('transfer')}   className="btn-ghost border border-paper-mist2 text-sm min-h-[44px]">⇄ {t('Transfer')}</button>
              <button onClick={() => setModal('investment')} className="btn-sage text-sm min-h-[44px]">💼 {t('addInvestments')}</button>
              <button onClick={() => setModal('savings')}    className="btn-sage text-sm min-h-[44px]">💰 {t('addSavings')}</button>
              <button onClick={() => setModal('payable')}    className="btn-primary text-sm min-h-[44px]">📤 {t('addPayable')}</button>
              <button onClick={() => setModal('receivable')} className="btn-sage text-sm min-h-[44px]">📥 {t('addReceivable')}</button>
            </div>
            {/* Mobile/Tablet: single Add Entry button */}
            <div className="xl:hidden">
              <button onClick={() => setModal('add_menu')} className="btn-primary text-sm min-h-[44px] w-full">{t('Add Entry +')}</button>
            </div>
          </>
        }
      />

      <div className="px-4 md:px-8 pb-10 space-y-4">
        {/* Filters */}
        <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide md:flex-wrap">
          {filterBtns.map(({ key, transKey }) => (
            <button key={key} onClick={() => { setTypeFilter(key); setPage(1); }}
              className={cx(
                'px-4 py-2 rounded-xl text-sm font-medium border transition-all',
                typeFilter === key && key === 'all' ? 'bg-ink text-white border-ink' :
                  typeFilter === key && key === 'income' ? 'bg-sage text-white border-sage' :
                    typeFilter === key && key === 'expense' ? 'bg-terra text-white border-terra' :
                      typeFilter === key && key === 'savings' ? 'bg-yellow-500 text-white border-yellow-500' :
                        typeFilter === key && key === 'payable' ? 'bg-red-500 text-white border-red-500' :
                          typeFilter === key && key === 'receivable' ? 'bg-blue-500 text-white border-blue-500' :
                            'border-paper-mist2 text-ink/60 hover:bg-paper-mist',
              )}>
              <span className="whitespace-nowrap">{t(transKey)}</span>
            </button>
          ))}
        </div>

        {/* List */}
        <div className="card p-4">
          {isLoading ? (
            <div className="flex justify-center py-16"><Spinner className="text-terra" /></div>
          ) : entries.length ? (
            <>
              <div className="space-y-2">
                {entries.map((entry, i) => (
                  <EntryRow key={entry._id} entry={entry} style={{ animationDelay: `${i * 30}ms` }} />
                ))}
              </div>

              {/* Pagination */}
              {totalPages > 1 && (
                <div className="flex items-center justify-between pt-4 mt-4 border-t border-paper-mist2">
                  <p className="text-xs text-ink/40">{t('Page {{page}} of {{totalPages}}', { page, totalPages })}</p>
                  <div className="flex gap-2">
                    <button onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1}
                      className="btn-ghost px-3 py-2 disabled:opacity-30">
                      <ChevronLeft size={15} />
                    </button>
                    <button onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={page === totalPages}
                      className="btn-ghost px-3 py-2 disabled:opacity-30">
                      <ChevronRight size={15} />
                    </button>
                  </div>
                </div>
              )}
            </>
          ) : (
            <EmptyState icon="📒" title={t('noEntries')} subtitle={t('noEntriesSubtitle')} />
          )}
        </div>
      </div>

      <Modal open={modal === 'add_menu'} onClose={() => setModal(null)} title={t('Select Entry Type')}>
        <div className="flex flex-col gap-3 pb-2">
          <Link to="/bill-scanner" onClick={() => setModal(null)} className="btn-ghost border border-terra/35 text-terra w-full min-h-[44px] justify-start px-4 gap-2">
            <ScanLine size={16} />
            <span>{t('Scan Bill')}</span>
          </Link>
          <button onClick={() => setModal('income')} className="btn-sage w-full min-h-[44px] text-left px-4">↑ {t('addIncome')}</button>
          <button onClick={() => setModal('expense')} className="btn-primary w-full min-h-[44px] text-left px-4">↓ {t('addExpense')}</button>
          <button onClick={() => setModal('transfer')} className="btn-ghost border border-paper-mist2 w-full min-h-[44px] text-left px-4">⇄ {t('Account Transfer')}</button>
          <button onClick={() => setModal('investment')} className="btn-sage w-full min-h-[44px] text-left px-4">💼 {t('addInvestments')}</button>
          <button onClick={() => setModal('savings')} className="btn-sage w-full min-h-[44px] text-left px-4">💰 {t('addSavings')}</button>
          <button onClick={() => setModal('payable')} className="btn-primary w-full min-h-[44px] text-left px-4">📤 {t('addPayable')}</button>
          <button onClick={() => setModal('receivable')} className="btn-sage w-full min-h-[44px] text-left px-4">📥 {t('addReceivable')}</button>
        </div>
      </Modal>
      <Modal open={modal === 'income'} onClose={() => setModal(null)} title={t('addIncomeTitle')}>
        <SmsEntryForm onSuccess={() => setModal(null)} />
      </Modal>
      <Modal open={modal === 'expense'} onClose={() => setModal(null)} title={t('addExpenseTitle')}>
        <ExpenseForm onSuccess={() => setModal(null)} />
      </Modal>
      <Modal open={modal === 'savings'} onClose={() => setModal(null)} title={t('addSavingsTitle')}>
        <ExpenseForm type="savings" onSuccess={() => setModal(null)} />
      </Modal>
      <Modal open={modal === 'investment'} onClose={() => setModal(null)} title={t('addInvestment')}>
        <ExpenseForm type="investment" onSuccess={() => setModal(null)} />
      </Modal>
      <Modal open={modal === 'payable'} onClose={() => setModal(null)} title={t('addPayableTitle')}>
        <ExpenseForm type="payable" onSuccess={() => setModal(null)} />
      </Modal>
      <Modal open={modal === 'receivable'} onClose={() => setModal(null)} title={`${t('addReceivableTitle')} — প্রাপ্তযোগ্য`}>
        <ExpenseForm type="receivable" onSuccess={() => setModal(null)} />
      </Modal>
      <Modal open={modal === 'transfer'} onClose={() => setModal(null)} title={t('Account Transfer')}>
        <TransferForm onSuccess={() => setModal(null)} onCancel={() => setModal(null)} />
      </Modal>
    </div>
  );
}
