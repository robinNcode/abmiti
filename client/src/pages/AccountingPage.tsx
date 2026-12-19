import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  BookOpen,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Plus,
  RotateCcw,
  Download,
  RefreshCw,
  FileSpreadsheet,
} from 'lucide-react';
import { PageHeader, Spinner, Modal, EmptyState } from '@/components/ui';
import { useAccountingStore } from '@/store/accountingStore';
import {
  useAccountingStatus,
  useLedgerAccounts,
  useJournalEntries,
  useSalaryAllocation,
  useTrialBalance,
  useFinancialStatements,
  useGeneralLedger,
  useReviewQueue,
  useAccountingMutations,
} from '@/hooks/accounting.hooks';
import { accountingApi } from '@/api/accounting.api';
import { formatBDT } from '@/utils';

type Tab =
  | 'salary'
  | 'journal'
  | 'ledger'
  | 'trial'
  | 'statements'
  | 'accounts'
  | 'ingest'
  | 'migrate';

const fmtPaisa = (paisa: number) => formatBDT((paisa ?? 0) / 100);

export default function AccountingPage() {
  const { t } = useTranslation();
  const [tab, setTab] = useState<Tab>('salary');
  const [showPostModal, setShowPostModal] = useState(false);
  const [smsText, setSmsText] = useState('');
  const [smsSender, setSmsSender] = useState('BankAsia');
  const [smsChannel, setSmsChannel] = useState<'SMS' | 'SCREENSHOT'>('SMS');
  const [dryRunReport, setDryRunReport] = useState<any>(null);

  // Simple Transfer modal state (no Dr/Cr required)
  const [entryDate, setEntryDate] = useState(new Date().toISOString().slice(0, 10));
  const [description, setDescription] = useState('');
  const [fromAccountId, setFromAccountId] = useState('');
  const [toAccountId, setToAccountId] = useState('');
  const [amount, setAmount] = useState('');
  const [fee, setFee] = useState('');

  const {
    periodMode,
    startDate,
    endDate,
    asOfDate,
    selectedAccountId,
    setPeriodMode,
    setDateRange,
    setAsOfDate,
    setSelectedAccountId,
  } = useAccountingStore();

  const { data: statusData, isLoading: statusLoading } = useAccountingStatus();
  const enabled = Boolean(statusData?.enabled);

  const {
    data: accounts = [],
    isLoading: accountsLoading,
    error: accountsError,
    refetch: refetchAccounts,
  } = useLedgerAccounts(enabled);
  const { data: journalRes, isLoading: journalLoading } = useJournalEntries(enabled && tab === 'journal');
  const { data: salaryAlloc, isLoading: saLoading, error: saError } = useSalaryAllocation(enabled && tab === 'salary');
  const { data: trialBal, isLoading: tbLoading } = useTrialBalance(enabled && tab === 'trial');
  const { data: statements, isLoading: stmtLoading } = useFinancialStatements(enabled && tab === 'statements');
  const activeLedgerId = selectedAccountId || accounts[0]?.id || '';
  const { data: ledgerData, isLoading: ledgerLoading } = useGeneralLedger(enabled && tab === 'ledger' ? activeLedgerId : '');
  const { data: reviewQueue = [] } = useReviewQueue(enabled && tab === 'ingest');

  const { reverseJournal, ingestSms, classifyReview, postTransfer } = useAccountingMutations();

  if (statusLoading) {
    return (
      <div className="min-h-full flex items-center justify-center py-20">
        <Spinner className="text-terra" />
      </div>
    );
  }

  if (!enabled) {
    return (
      <div className="min-h-full">
        <PageHeader title={t('Accounting V2')} subtitle={t('Double-entry ledger & salary allocation')} />
        <div className="px-4 md:px-8">
          <div className="card p-6 border border-mustard/40 bg-mustard/5">
            <p className="font-display font-bold text-ink">{t('Accounting V2 is disabled on the server')}</p>
            <p className="text-sm text-ink/60 mt-1">
              {t('Set ACCOUNTING_V2=true in server/.env to enable the double-entry ledger, reports, and migration tools.')}
            </p>
          </div>
        </div>
      </div>
    );
  }

  const accName = (id: string) => accounts.find((a) => a.id === id)?.name ?? id;

  const handleTransferSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fromAccountId || !toAccountId || !amount || fromAccountId === toAccountId) return;
    await postTransfer.mutateAsync({
      fromAccountId,
      toAccountId,
      amount,
      fee: fee || undefined,
      entryDate,
      description: description || undefined,
    });
    setShowPostModal(false);
    setDescription('');
    setAmount('');
    setFee('');
  };

  const handleIngest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!smsText.trim()) return;
    await ingestSms.mutateAsync({
      channel: smsChannel,
      sender: smsSender,
      rawPayload: smsText,
      timestamp: new Date().toISOString(),
    });
    setSmsText('');
  };

  const tabs: { id: Tab; label: string }[] = [
    { id: 'salary', label: t('Salary Allocation') },
    { id: 'journal', label: t('Journal') },
    { id: 'ledger', label: t('General Ledger') },
    { id: 'trial', label: t('Trial Balance') },
    { id: 'statements', label: t('P&L & Balance Sheet') },
    { id: 'accounts', label: t('Chart of Accounts') },
    { id: 'ingest', label: t('SMS & Review Queue') },
    { id: 'migrate', label: t('Migration') },
  ];

  return (
    <div className="min-h-full pb-12">
      <PageHeader
        title={t('Double-Entry Ledger')}
        subtitle={t('Auto-generated from your daily entries & admin ledger rules')}
        action={
          <button onClick={() => setShowPostModal(true)} className="btn-primary text-sm">
            <Plus size={14} /> {t('Account Transfer')}
          </button>
        }
      />

      <div className="px-4 md:px-8 space-y-4">
        {/* Controls Bar */}
        <div className="card p-3 md:p-4 flex flex-wrap items-center gap-3 justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              value={startDate}
              onChange={(e) => setDateRange(e.target.value, endDate)}
              className="input py-1.5 text-xs w-36"
            />
            <span className="text-xs text-ink/40">→</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setDateRange(startDate, e.target.value)}
              className="input py-1.5 text-xs w-36"
            />
            <input
              type="date"
              value={asOfDate}
              onChange={(e) => setAsOfDate(e.target.value)}
              title={t('As of Date')}
              className="input py-1.5 text-xs w-36"
            />
          </div>
          <div className="flex items-center gap-1 bg-paper-mist p-1 rounded-xl">
            {(['SALARY_CYCLE', 'CALENDAR'] as const).map((m) => (
              <button
                key={m}
                onClick={() => setPeriodMode(m)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition ${
                  periodMode === m ? 'bg-terra text-white' : 'text-ink/60 hover:text-ink'
                }`}
              >
                {m === 'SALARY_CYCLE' ? t('Salary Cycle') : t('Calendar')}
              </button>
            ))}
          </div>
        </div>

        {/* Accounts error / empty banner */}
        {accountsError && (
          <div className="card p-4 border border-red-300 bg-red-50 text-red-700 text-xs flex items-center justify-between gap-3">
            <span>
              {(accountsError as any)?.response?.data?.message ??
                (accountsError as Error).message ??
                t('Failed to load ledger accounts')}
            </span>
            <button type="button" onClick={() => refetchAccounts()} className="btn-ghost text-xs px-3 py-1">
              <RefreshCw size={12} /> {t('Retry')}
            </button>
          </div>
        )}

        {/* Navigation Tabs */}
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {tabs.map((tb) => (
            <button
              key={tb.id}
              onClick={() => setTab(tb.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition ${
                tab === tb.id
                  ? 'bg-ink text-white'
                  : 'bg-white border border-paper-mist2 text-ink/65 hover:text-ink'
              }`}
            >
              {tb.label}
            </button>
          ))}
        </div>

        {/* Tab 1: Salary Allocation + C1-C5 */}
        {tab === 'salary' && (
          <div className="space-y-4">
            {saLoading ? (
              <div className="flex justify-center py-12"><Spinner className="text-terra" /></div>
            ) : saError ? (
              <div className="card p-5 border border-red-300 bg-red-50 text-red-700 text-sm">
                {(saError as any)?.response?.data?.message ?? (saError as Error).message ?? t('Failed to load salary allocation')}
              </div>
            ) : salaryAlloc ? (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                  {salaryAlloc.controls.checks.map((c: any) => (
                    <div
                      key={c.code}
                      className={`card p-3 border ${
                        c.status === 'PASS'
                          ? 'border-sage/30 bg-sage/5'
                          : c.status === 'WARN'
                          ? 'border-mustard/40 bg-mustard/5'
                          : 'border-red-300 bg-red-50'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-ink">{c.code}: {c.name}</span>
                        {c.status === 'PASS' ? (
                          <CheckCircle2 size={15} className="text-sage" />
                        ) : c.status === 'WARN' ? (
                          <AlertTriangle size={15} className="text-mustard" />
                        ) : (
                          <XCircle size={15} className="text-red-600" />
                        )}
                      </div>
                      <p className="text-[11px] text-ink/60 mt-1">{c.message}</p>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div className="card p-5 space-y-3">
                    <h3 className="font-display font-bold text-base">{t('Sources of Funds')}</h3>
                    <div className="flex justify-between text-sm">
                      <span className="text-ink/60">{t('Opening Asset Balances')}</span>
                      <span className="font-semibold">{fmtPaisa(salaryAlloc.sources.openingAssetsPaisa)}</span>
                    </div>
                    {salaryAlloc.sources.incomeBreakdown.map((inc: any) => (
                      <div key={inc.accountId} className="flex justify-between text-sm">
                        <span>{inc.name}</span>
                        <span className="font-semibold text-sage">
                          {fmtPaisa(inc.amountPaisa)}
                          {inc.pctOfSalary !== null && (
                            <span className="text-xs text-ink/45 ml-1.5">({inc.pctOfSalary}%)</span>
                          )}
                        </span>
                      </div>
                    ))}
                    <div className="pt-2 border-t border-paper-mist2 flex justify-between font-bold">
                      <span>{t('Total Sources')}</span>
                      <span>{fmtPaisa(salaryAlloc.sources.totalSourcesPaisa)}</span>
                    </div>
                  </div>

                  <div className="card p-5 space-y-3">
                    <h3 className="font-display font-bold text-base">{t('Uses of Funds')}</h3>
                    {salaryAlloc.uses.expenseBreakdown.map((exp: any) => (
                      <div key={exp.accountId} className="flex justify-between text-sm">
                        <span>{exp.name}</span>
                        <span className="font-semibold text-terra">
                          {fmtPaisa(exp.amountPaisa)}
                          {exp.pctOfSalary !== null && (
                            <span className="text-xs text-ink/45 ml-1.5">({exp.pctOfSalary}%)</span>
                          )}
                        </span>
                      </div>
                    ))}
                    <div className="flex justify-between text-sm">
                      <span>{t('DPS / Savings')}</span>
                      <span className="font-semibold">{fmtPaisa(salaryAlloc.uses.closingDpsPaisa)}</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span>{t('Cash in Hand')}</span>
                      <span className="font-semibold">{fmtPaisa(salaryAlloc.uses.closingCashPaisa)}</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span>{t('Bank & Wallet Carry-Forward')}</span>
                      <span className="font-semibold">{fmtPaisa(salaryAlloc.uses.closingBankWalletPaisa)}</span>
                    </div>
                    <div className="pt-2 border-t border-paper-mist2 flex justify-between font-bold">
                      <span>{t('Total Uses')}</span>
                      <span>{fmtPaisa(salaryAlloc.uses.totalUsesPaisa)}</span>
                    </div>
                  </div>
                </div>
              </>
            ) : null}
          </div>
        )}

        {/* Tab 2: Journal */}
        {tab === 'journal' && (
          <div className="card p-4 space-y-3">
            {journalLoading ? (
              <div className="flex justify-center py-12"><Spinner className="text-terra" /></div>
            ) : journalRes?.data?.length ? (
              journalRes.data.map((entry) => (
                <div key={entry.id} className="border border-paper-mist2 rounded-xl p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <span className="text-xs font-mono text-ink/45 mr-2">{entry.entryDate}</span>
                      <span className="font-semibold text-sm text-ink">{entry.description}</span>
                      <span className="ml-2 text-[10px] px-2 py-0.5 rounded-full bg-paper-mist text-ink/60">
                        {entry.sourceType}
                      </span>
                    </div>
                    {!entry.reversesEntryId && (
                      <button
                        onClick={() => reverseJournal.mutate({ id: entry.id, reason: 'Manual reversal' })}
                        className="btn-ghost text-xs px-2 py-1"
                        title={t('Reverse Entry')}
                      >
                        <RotateCcw size={12} /> {t('Reverse')}
                      </button>
                    )}
                  </div>
                  <div className="space-y-1 text-xs">
                    {entry.lines.map((l) => (
                      <div key={l.id} className="flex justify-between text-ink/75 pl-3">
                        <span>{accName(l.accountId)}</span>
                        <span className="font-mono">
                          {l.debitPaisa > 0 ? `Dr ${fmtPaisa(l.debitPaisa)}` : `Cr ${fmtPaisa(l.creditPaisa)}`}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))
            ) : (
              <EmptyState icon="📒" title={t('No journal entries')} subtitle={t('Post an entry or ingest SMS events to begin')} />
            )}
          </div>
        )}

        {/* Tab 3: General Ledger */}
        {tab === 'ledger' && (
          <div className="card p-4 space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <select
                value={activeLedgerId}
                onChange={(e) => setSelectedAccountId(e.target.value)}
                disabled={accountsLoading || accounts.length === 0}
                className="input max-w-xs text-sm"
              >
                {accounts.length === 0 && (
                  <option value="">
                    {accountsLoading ? t('Loading accounts...') : t('No accounts available')}
                  </option>
                )}
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.code} — {a.name} ({a.type})
                  </option>
                ))}
              </select>
              {ledgerData && (
                <div className="text-xs text-ink/65 flex gap-4">
                  <span>{t('Opening')}: <strong>{fmtPaisa(ledgerData.openingBalancePaisa)}</strong></span>
                  <span>{t('Closing')}: <strong>{fmtPaisa(ledgerData.closingBalancePaisa)}</strong></span>
                </div>
              )}
            </div>
            {ledgerLoading ? (
              <div className="flex justify-center py-10"><Spinner className="text-terra" /></div>
            ) : ledgerData?.lines?.length ? (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-paper-mist2 text-left text-ink/50">
                      <th className="py-2">{t('Date')}</th>
                      <th className="py-2">{t('Memo')}</th>
                      <th className="py-2 text-right">{t('Dr')}</th>
                      <th className="py-2 text-right">{t('Cr')}</th>
                      <th className="py-2 text-right">{t('Balance')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ledgerData.lines.map((l: any) => (
                      <tr key={l.id} className="border-b border-paper-mist">
                        <td className="py-2 font-mono">{l.entryDate}</td>
                        <td className="py-2">{l.memo || '—'}</td>
                        <td className="py-2 text-right font-mono">{l.debitPaisa > 0 ? fmtPaisa(l.debitPaisa) : '—'}</td>
                        <td className="py-2 text-right font-mono">{l.creditPaisa > 0 ? fmtPaisa(l.creditPaisa) : '—'}</td>
                        <td className="py-2 text-right font-mono font-semibold">{fmtPaisa(l.runningBalancePaisa)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyState icon="📖" title={t('No ledger activity')} subtitle={t('No posted lines for this account in range')} />
            )}
          </div>
        )}

        {/* Tab 4: Trial Balance */}
        {tab === 'trial' && (
          <div className="card p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base">{t('Trial Balance')} ({asOfDate})</h3>
              <a
                href={`/api/v1/accounting/reports/trial-balance?asOfDate=${asOfDate}&format=csv`}
                className="btn-ghost text-xs"
              >
                <Download size={13} /> CSV
              </a>
            </div>
            {tbLoading ? (
              <div className="flex justify-center py-10"><Spinner className="text-terra" /></div>
            ) : trialBal ? (
              <>
                {!trialBal.isBalanced && (
                  <div className="p-3 rounded-xl bg-red-50 border border-red-300 text-red-700 text-xs font-semibold">
                    {t('ERROR: Trial Balance is out of balance!')}
                  </div>
                )}
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-paper-mist2 text-left text-ink/50">
                        <th className="py-2">{t('Code')}</th>
                        <th className="py-2">{t('Account')}</th>
                        <th className="py-2 text-right">{t('Debit')}</th>
                        <th className="py-2 text-right">{t('Credit')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {trialBal.rows.map((r: any) => (
                        <tr key={r.accountId} className="border-b border-paper-mist">
                          <td className="py-2 font-mono">{r.code}</td>
                          <td className="py-2">{r.name}</td>
                          <td className="py-2 text-right font-mono">{r.debitPaisa > 0 ? fmtPaisa(r.debitPaisa) : '—'}</td>
                          <td className="py-2 text-right font-mono">{r.creditPaisa > 0 ? fmtPaisa(r.creditPaisa) : '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="font-bold border-t-2 border-ink/20">
                        <td colSpan={2} className="py-2">{t('Totals')}</td>
                        <td className="py-2 text-right font-mono">{fmtPaisa(trialBal.totalDebitsPaisa)}</td>
                        <td className="py-2 text-right font-mono">{fmtPaisa(trialBal.totalCreditsPaisa)}</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </>
            ) : null}
          </div>
        )}

        {/* Tab 5: P&L & Balance Sheet */}
        {tab === 'statements' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {stmtLoading ? (
              <div className="col-span-2 flex justify-center py-12"><Spinner className="text-terra" /></div>
            ) : statements ? (
              <>
                <div className="card p-5 space-y-3">
                  <h3 className="font-display font-bold text-base">{t('Income Statement (P&L)')}</h3>
                  <p className="text-xs font-semibold text-sage uppercase">{t('Income')}</p>
                  {statements.pnl.income.map((i: any) => (
                    <div key={i.accountId} className="flex justify-between text-sm">
                      <span>{i.name}</span>
                      <span className="font-mono">{fmtPaisa(i.amountPaisa)}</span>
                    </div>
                  ))}
                  <p className="text-xs font-semibold text-terra uppercase pt-2">{t('Expenses')}</p>
                  {statements.pnl.expenses.map((e: any) => (
                    <div key={e.accountId} className="flex justify-between text-sm">
                      <span>{e.name}</span>
                      <span className="font-mono">{fmtPaisa(e.amountPaisa)}</span>
                    </div>
                  ))}
                  <div className="pt-2 border-t border-paper-mist2 flex justify-between font-bold">
                    <span>{t('Net Income')}</span>
                    <span className="font-mono text-sage">{fmtPaisa(statements.pnl.netIncomePaisa)}</span>
                  </div>
                </div>

                <div className="card p-5 space-y-3">
                  <h3 className="font-display font-bold text-base">{t('Balance Sheet')} ({asOfDate})</h3>
                  <p className="text-xs font-semibold text-ink/50 uppercase">{t('Assets')}</p>
                  {statements.bs.assets.map((a: any) => (
                    <div key={a.accountId} className="flex justify-between text-sm">
                      <span>{a.name}</span>
                      <span className="font-mono">{fmtPaisa(a.balancePaisa)}</span>
                    </div>
                  ))}
                  <div className="flex justify-between font-bold text-sm border-t border-paper-mist pt-1">
                    <span>{t('Total Assets')}</span>
                    <span className="font-mono">{fmtPaisa(statements.bs.totalAssetsPaisa)}</span>
                  </div>
                  <p className="text-xs font-semibold text-ink/50 uppercase pt-2">{t('Equity & Liabilities')}</p>
                  {statements.bs.liabilities.map((l: any) => (
                    <div key={l.accountId} className="flex justify-between text-sm">
                      <span>{l.name}</span>
                      <span className="font-mono">{fmtPaisa(l.balancePaisa)}</span>
                    </div>
                  ))}
                  {statements.bs.equity.map((eq: any) => (
                    <div key={eq.accountId} className="flex justify-between text-sm">
                      <span>{eq.name}</span>
                      <span className="font-mono">{fmtPaisa(eq.balancePaisa)}</span>
                    </div>
                  ))}
                  <div className="flex justify-between text-sm">
                    <span>{t('Current Period Net Income')}</span>
                    <span className="font-mono">{fmtPaisa(statements.bs.currentPeriodNetIncomePaisa)}</span>
                  </div>
                  <div className="flex justify-between font-bold text-sm border-t border-paper-mist2 pt-2">
                    <span>{t('Total Liabilities + Equity')}</span>
                    <span className="font-mono">
                      {fmtPaisa(statements.bs.totalLiabilitiesPaisa + statements.bs.totalEquityPaisa)}
                    </span>
                  </div>
                </div>
              </>
            ) : null}
          </div>
        )}

        {/* Tab 6: Chart of Accounts */}
        {tab === 'accounts' && (
          <div className="card p-4 overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-paper-mist2 text-left text-ink/50">
                  <th className="py-2">{t('Code')}</th>
                  <th className="py-2">{t('Name')}</th>
                  <th className="py-2">{t('Type')}</th>
                  <th className="py-2">{t('Normal Side')}</th>
                </tr>
              </thead>
              <tbody>
                {accounts.map((a) => (
                  <tr key={a.id} className="border-b border-paper-mist">
                    <td className="py-2 font-mono">{a.code}</td>
                    <td className="py-2 font-medium">{a.name}</td>
                    <td className="py-2">{a.type}</td>
                    <td className="py-2">{a.normalSide}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Tab 7: SMS / OCR Ingestion & Review Queue */}
        {tab === 'ingest' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <form onSubmit={handleIngest} className="card p-5 space-y-3">
              <h3 className="font-display font-bold text-base">{t('Ingest SMS / Receipt Text')}</h3>
              <div className="flex gap-2">
                <select
                  value={smsChannel}
                  onChange={(e) => setSmsChannel(e.target.value as any)}
                  className="input text-xs w-40 shrink-0"
                >
                  <option value="SMS">SMS</option>
                  <option value="SCREENSHOT">OCR Screenshot</option>
                </select>
                <input
                  value={smsSender}
                  onChange={(e) => setSmsSender(e.target.value)}
                  placeholder="Sender (BankAsia, BRACBANK, bKash)"
                  className="input text-xs flex-1"
                />
              </div>
              <textarea
                rows={4}
                value={smsText}
                onChange={(e) => setSmsText(e.target.value)}
                placeholder={t('Paste Bank Asia / BRAC / bKash SMS or receipt text...')}
                className="input text-xs font-mono"
              />
              <button type="submit" disabled={ingestSms.isPending} className="btn-sage text-sm w-full">
                {ingestSms.isPending ? <Spinner /> : <BookOpen size={14} />} {t('Ingest & Post')}
              </button>
            </form>

            <div className="card p-5 space-y-3">
              <h3 className="font-display font-bold text-base">
                {t('Review Queue')} ({reviewQueue.length})
              </h3>
              {reviewQueue.length === 0 ? (
                <p className="text-xs text-ink/50">{t('No unclassified items waiting for review.')}</p>
              ) : (
                reviewQueue.map((ev: any) => (
                  <div key={ev.id} className="border border-paper-mist2 rounded-xl p-3 space-y-2 text-xs">
                    <p className="font-mono text-ink/80">{ev.rawPayload}</p>
                    <div className="flex flex-wrap gap-2">
                      {accounts
                        .filter((a) => a.type === 'EXPENSE' || a.type === 'INCOME')
                        .slice(0, 6)
                        .map((a) => (
                          <button
                            key={a.id}
                            onClick={() => classifyReview.mutate({ eventId: ev.id, body: { targetAccountId: a.id } })}
                            className="px-2 py-1 rounded-lg bg-paper-mist hover:bg-terra hover:text-white transition"
                          >
                            {a.code} {a.name}
                          </button>
                        ))}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* Tab 8: Legacy Migration */}
        {tab === 'migrate' && (
          <div className="card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display font-bold text-base">{t('Legacy Data Migration')}</h3>
                <p className="text-xs text-ink/55">
                  {t('Dry-run first to inspect collapsed transfer pairs and before/after monthly totals.')}
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={async () => setDryRunReport(await accountingApi.migrateDryRun())}
                  className="btn-ghost text-xs"
                >
                  <RefreshCw size={13} /> {t('Run Dry-Run')}
                </button>
                <button
                  onClick={async () => setDryRunReport(await accountingApi.migrateApply())}
                  className="btn-primary text-xs"
                >
                  <FileSpreadsheet size={13} /> {t('Apply Migration')}
                </button>
              </div>
            </div>
            {dryRunReport && (
              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-3 bg-paper-mist rounded-xl">
                    <p className="text-ink/50">{t('Legacy Entries')}</p>
                    <p className="font-bold text-base">{dryRunReport.totalLegacyEntries}</p>
                  </div>
                  <div className="p-3 bg-paper-mist rounded-xl">
                    <p className="text-ink/50">{t('Collapsed Transfers')}</p>
                    <p className="font-bold text-base text-sage">{dryRunReport.collapsedTransferPairs}</p>
                  </div>
                  <div className="p-3 bg-paper-mist rounded-xl">
                    <p className="text-ink/50">{t('Suspense Items')}</p>
                    <p className="font-bold text-base text-mustard">{dryRunReport.suspenseItems}</p>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Simple Account Transfer Modal (no Dr/Cr required) */}
      <Modal open={showPostModal} onClose={() => setShowPostModal(false)} title={t('Account Transfer')}>
        <form onSubmit={handleTransferSubmit} className="space-y-3">
          <div>
            <label className="label">{t('Date')}</label>
            <input type="date" value={entryDate} onChange={(e) => setEntryDate(e.target.value)} className="input" required />
          </div>
          <div>
            <label className="label">{t('From Account')}</label>
            <select
              value={fromAccountId}
              onChange={(e) => setFromAccountId(e.target.value)}
              disabled={accountsLoading}
              className="input"
              required
            >
              <option value="">{accountsLoading ? t('Loading accounts...') : t('Select source account')}</option>
              {accounts.filter((a) => a.type === 'ASSET').map((a) => (
                <option key={a.id} value={a.id}>{a.code} — {a.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">{t('To Account')}</label>
            <select
              value={toAccountId}
              onChange={(e) => setToAccountId(e.target.value)}
              disabled={accountsLoading}
              className="input"
              required
            >
              <option value="">{accountsLoading ? t('Loading accounts...') : t('Select destination account')}</option>
              {accounts.filter((a) => a.type === 'ASSET').map((a) => (
                <option key={a.id} value={a.id}>{a.code} — {a.name}</option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="label">{t('Amount (BDT)')}</label>
              <input type="number" step="0.01" min="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} className="input" required />
            </div>
            <div>
              <label className="label">{t('Fee (Optional)')}</label>
              <input type="number" step="0.01" min="0" value={fee} onChange={(e) => setFee(e.target.value)} placeholder="0.00" className="input" />
            </div>
          </div>
          <div>
            <label className="label">{t('Note (Optional)')}</label>
            <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder={t('e.g. ATM withdrawal or bKash top-up')} className="input" />
          </div>
          <button type="submit" disabled={postTransfer.isPending || fromAccountId === toAccountId} className="btn-primary w-full">
            {postTransfer.isPending ? <Spinner /> : t('Record Transfer')}
          </button>
        </form>
      </Modal>
    </div>
  );
}
