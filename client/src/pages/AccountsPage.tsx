import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowRightLeft, Building2, Pencil, Plus, Smartphone, Trash2, Wallet } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  useAccounts,
  useCreateAccount,
  useDeleteAccount,
  useUpdateAccount,
} from '@/hooks';
import { useLedgerAccounts } from '@/hooks/accounting.hooks';
import { accountingApi } from '@/api/accounting.api';
import { Account } from '@/types';
import { EmptyState, Modal, PageHeader, Spinner } from '@/components/ui';
import TransferForm from '@/components/entry/TransferForm';
import { formatBDTSigned } from '@/utils';

type AccountFormState = {
  name: string;
  type: 'bank' | 'mobile';
  bankName: string;
  provider: 'bkash' | 'nagad' | 'rocket';
  accountNumber: string;
  balance: string;
};

const EMPTY_FORM: AccountFormState = {
  name: '',
  type: 'bank',
  bankName: '',
  provider: 'bkash',
  accountNumber: '',
  balance: '0',
};

export default function AccountsPage() {
  const { t } = useTranslation();
  const today = new Date().toISOString().slice(0, 10);

  const { data: accounts = [], isLoading } = useAccounts();
  const { data: ledgerAccounts = [] } = useLedgerAccounts(true);
  const { data: balanceSheet } = useQuery({
    queryKey: ['balance-sheet-today', today],
    queryFn: () => accountingApi.getBalanceSheet(today),
  });

  const createAccount = useCreateAccount();
  const updateAccount = useUpdateAccount();
  const deleteAccount = useDeleteAccount();

  const [modalOpen, setModalOpen] = useState(false);
  const [transferOpen, setTransferOpen] = useState(false);
  const [editing, setEditing] = useState<Account | null>(null);
  const [form, setForm] = useState<AccountFormState>(EMPTY_FORM);

  const ledgerBalanceById = useMemo(() => {
    const map = new Map<string, number>();
    for (const row of balanceSheet?.assets ?? []) {
      map.set(row.accountId, row.balancePaisa / 100);
    }
    return map;
  }, [balanceSheet]);

  const linkedLedgerByAccountId = useMemo(() => {
    const map = new Map<string, { code: string; balance: number }>();
    for (const la of ledgerAccounts) {
      const legacyId = la.meta?.legacyAccountId;
      if (typeof legacyId === 'string') {
        map.set(legacyId, {
          code: la.code,
          balance: ledgerBalanceById.get(la.id) ?? 0,
        });
      }
    }
    return map;
  }, [ledgerAccounts, ledgerBalanceById]);

  const assetLedgerRows = useMemo(() => {
    return ledgerAccounts
      .filter((a) => a.type === 'ASSET' && a.isActive && a.code !== '1400' && a.code !== '1900')
      .map((a) => ({
        id: a.id,
        code: a.code,
        name: a.name,
        balance: ledgerBalanceById.get(a.id) ?? 0,
      }));
  }, [ledgerAccounts, ledgerBalanceById]);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEdit = (acc: Account) => {
    setEditing(acc);
    setForm({
      name: acc.name,
      type: acc.type,
      bankName: acc.bankName ?? '',
      provider: acc.provider ?? 'bkash',
      accountNumber: acc.accountNumber ?? '',
      balance: String(acc.balance ?? 0),
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return;

    const payload = {
      name: form.name.trim(),
      type: form.type,
      bankName: form.type === 'bank' ? form.bankName.trim() || form.name.trim() : undefined,
      provider: form.type === 'mobile' ? form.provider : undefined,
      accountNumber: form.accountNumber.trim() || undefined,
      balance: Number(form.balance) || 0,
      isActive: true,
    };

    if (editing) {
      await updateAccount.mutateAsync({
        id: editing._id,
        dto: {
          name: payload.name,
          type: payload.type,
          bankName: payload.bankName,
          provider: payload.provider,
          accountNumber: payload.accountNumber,
        },
      });
    } else {
      await createAccount.mutateAsync(payload);
    }

    setModalOpen(false);
  };

  const handleDelete = async (acc: Account) => {
    if (!window.confirm(t('Remove this account?'))) return;
    await deleteAccount.mutateAsync(acc._id);
  };

  return (
    <div className="min-h-full">
      <PageHeader
        title={t('Bank & Wallet Accounts')}
        subtitle={t('Configure your bank accounts, mobile wallets, and view live balances')}
        action={
          <div className="flex gap-2">
            <button
              onClick={() => setTransferOpen(true)}
              className="btn-ghost border border-paper-mist2 text-sm min-h-[44px] flex items-center gap-1.5"
            >
              <ArrowRightLeft size={15} />
              <span>{t('Transfer')}</span>
            </button>
            <button
              onClick={openCreate}
              className="btn-primary text-sm min-h-[44px] flex items-center gap-1.5"
            >
              <Plus size={15} />
              <span>{t('Add Account')}</span>
            </button>
          </div>
        }
      />

      <div className="px-4 md:px-8 pb-10 space-y-6">
        {/* Configured Bank & Mobile Accounts */}
        <div className="card p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display font-bold text-base text-ink">
              {t('Configured Accounts')}
            </h2>
            <span className="text-xs text-ink/45">
              {accounts.length} {t('active')}
            </span>
          </div>

          {isLoading ? (
            <div className="flex justify-center py-12">
              <Spinner className="text-terra" />
            </div>
          ) : accounts.length === 0 ? (
            <EmptyState
              icon="🏦"
              title={t('No bank accounts configured yet')}
              subtitle={t('Add your Bank Asia, BRAC Bank, bKash, or other accounts to track balances and select them in entries.')}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {accounts.map((acc) => {
                const linked = linkedLedgerByAccountId.get(acc._id);
                const displayBalance = linked ? linked.balance : acc.balance;
                return (
                  <div
                    key={acc._id}
                    className="rounded-2xl border border-paper-mist2 bg-paper p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-terra/10 text-terra flex items-center justify-center shrink-0">
                          {acc.type === 'bank' ? <Building2 size={18} /> : <Smartphone size={18} />}
                        </div>
                        <div className="min-w-0">
                          <p className="font-semibold text-sm text-ink truncate">{acc.name}</p>
                          <p className="text-xs text-ink/45 truncate">
                            {acc.type === 'bank'
                              ? acc.bankName || t('Bank Account')
                              : (acc.provider ?? 'mobile').toUpperCase()}
                            {acc.accountNumber ? ` · ${acc.accountNumber}` : ''}
                            {linked ? ` · #${linked.code}` : ''}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          onClick={() => openEdit(acc)}
                          className="p-1.5 rounded-lg text-ink/45 hover:text-ink hover:bg-paper-mist"
                          title={t('Edit')}
                        >
                          <Pencil size={14} />
                        </button>
                        <button
                          onClick={() => handleDelete(acc)}
                          className="p-1.5 rounded-lg text-ink/45 hover:text-terra hover:bg-terra/10"
                          title={t('Delete')}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-paper-mist2 flex items-baseline justify-between">
                      <span className="text-[11px] uppercase tracking-wider text-ink/40">
                        {t('Current Balance')}
                      </span>
                      <span
                        className={`font-display text-lg font-bold ${
                          displayBalance < 0 ? 'text-terra' : 'text-sage'
                        }`}
                      >
                        {formatBDTSigned(displayBalance)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Double-Entry Ledger Asset Accounts Overview */}
        {assetLedgerRows.length > 0 && (
          <div className="card p-5">
            <div className="flex items-center gap-2 mb-4">
              <Wallet size={16} className="text-sage" />
              <h2 className="font-display font-bold text-base text-ink">
                {t('Ledger Account Balances (Double-Entry)')}
              </h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {assetLedgerRows.map((row) => (
                <div
                  key={row.id}
                  className="flex items-center justify-between rounded-xl border border-paper-mist2 px-3.5 py-2.5 bg-paper-mist/40"
                >
                  <div className="min-w-0">
                    <p className="text-xs text-ink/45 font-mono">{row.code}</p>
                    <p className="text-sm font-medium text-ink truncate">{row.name}</p>
                  </div>
                  <span
                    className={`font-display font-bold text-sm ${
                      row.balance < 0 ? 'text-terra' : 'text-ink'
                    }`}
                  >
                    {formatBDTSigned(row.balance)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Add / Edit Account Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? t('Edit Account') : t('Add Bank / Wallet Account')}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="label">{t('Account Name')}</label>
            <input
              type="text"
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              placeholder={t('e.g., Bank Asia, BRAC Bank, bKash')}
              className="input"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">{t('Account Type')}</label>
              <select
                value={form.type}
                onChange={(e) =>
                  setForm((f) => ({ ...f, type: e.target.value as 'bank' | 'mobile' }))
                }
                className="input"
              >
                <option value="bank">{t('Bank Account')}</option>
                <option value="mobile">{t('Mobile Wallet')}</option>
              </select>
            </div>

            {form.type === 'bank' ? (
              <div>
                <label className="label">{t('Bank Name')}</label>
                <input
                  type="text"
                  value={form.bankName}
                  onChange={(e) => setForm((f) => ({ ...f, bankName: e.target.value }))}
                  placeholder={t('e.g., Bank Asia')}
                  className="input"
                />
              </div>
            ) : (
              <div>
                <label className="label">{t('Provider')}</label>
                <select
                  value={form.provider}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      provider: e.target.value as 'bkash' | 'nagad' | 'rocket',
                    }))
                  }
                  className="input"
                >
                  <option value="bkash">bKash</option>
                  <option value="nagad">Nagad</option>
                  <option value="rocket">Rocket</option>
                </select>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="label">{t('Account Number (Optional)')}</label>
              <input
                type="text"
                value={form.accountNumber}
                onChange={(e) => setForm((f) => ({ ...f, accountNumber: e.target.value }))}
                placeholder="e.g., ***8323"
                className="input"
              />
            </div>

            {!editing && (
              <div>
                <label className="label">{t('Opening Balance (BDT)')}</label>
                <input
                  type="number"
                  step="0.01"
                  value={form.balance}
                  onChange={(e) => setForm((f) => ({ ...f, balance: e.target.value }))}
                  placeholder="0.00"
                  className="input"
                />
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="btn-ghost text-sm"
            >
              {t('cancel')}
            </button>
            <button
              type="submit"
              disabled={createAccount.isPending || updateAccount.isPending}
              className="btn-primary text-sm"
            >
              {editing ? t('Save Changes') : t('Create Account')}
            </button>
          </div>
        </form>
      </Modal>

      {/* Transfer Modal */}
      <Modal
        open={transferOpen}
        onClose={() => setTransferOpen(false)}
        title={t('Account Transfer')}
      >
        <TransferForm
          onSuccess={() => setTransferOpen(false)}
          onCancel={() => setTransferOpen(false)}
        />
      </Modal>
    </div>
  );
}
