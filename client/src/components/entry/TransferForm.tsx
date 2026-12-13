import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ArrowRightLeft } from 'lucide-react';
import { accountingApi } from '@/api/accounting.api';
import { useAccountingMutations, useLedgerAccounts } from '@/hooks/accounting.hooks';
import { Spinner } from '@/components/ui';
import { formatBDTSigned } from '@/utils';

interface Props {
  onSuccess?: () => void;
  onCancel?: () => void;
}

export default function TransferForm({ onSuccess, onCancel }: Props) {
  const { t } = useTranslation();
  const today = new Date().toISOString().slice(0, 10);

  const { data: ledgerAccounts = [], isLoading: accountsLoading } = useLedgerAccounts(true);
  const { data: balanceSheet } = useQuery({
    queryKey: ['balance-sheet-today', today],
    queryFn: () => accountingApi.getBalanceSheet(today),
  });

  const { postTransfer } = useAccountingMutations();

  const assetAccounts = useMemo(
    () =>
      ledgerAccounts.filter(
        (a) => a.type === 'ASSET' && a.isActive && a.code !== '1400' && a.code !== '1900',
      ),
    [ledgerAccounts],
  );

  const balanceById = useMemo(() => {
    const map = new Map<string, number>();
    for (const row of balanceSheet?.assets ?? []) {
      map.set(row.accountId, row.balancePaisa / 100);
    }
    return map;
  }, [balanceSheet]);

  const [fromAccountId, setFromAccountId] = useState('');
  const [toAccountId, setToAccountId] = useState('');
  const [amount, setAmount] = useState('');
  const [fee, setFee] = useState('');
  const [entryDate, setEntryDate] = useState(today);
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!fromAccountId || !toAccountId) {
      setError(t('Please select both source and destination accounts'));
      return;
    }
    if (fromAccountId === toAccountId) {
      setError(t('Source and destination accounts must be different'));
      return;
    }
    const amtNum = Number(amount);
    if (!Number.isFinite(amtNum) || amtNum <= 0) {
      setError(t('Please enter a valid transfer amount'));
      return;
    }
    const feeNum = fee.trim() ? Number(fee) : 0;
    if (!Number.isFinite(feeNum) || feeNum < 0) {
      setError(t('Transfer fee cannot be negative'));
      return;
    }

    await postTransfer.mutateAsync({
      fromAccountId,
      toAccountId,
      amount: amtNum.toFixed(2),
      fee: feeNum > 0 ? feeNum.toFixed(2) : undefined,
      entryDate,
      description: description.trim() || undefined,
    });

    onSuccess?.();
  };

  if (accountsLoading) {
    return (
      <div className="flex justify-center py-10">
        <Spinner className="text-terra" />
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="flex items-center gap-2 text-xs text-ink/60 bg-paper-mist rounded-xl px-3 py-2.5">
        <ArrowRightLeft size={14} className="text-terra shrink-0" />
        <span>{t('Transfer funds between your bank, mobile wallet, cash, or DPS accounts.')}</span>
      </div>

      {error && (
        <div className="text-xs text-terra bg-terra/10 border border-terra/20 rounded-xl px-3 py-2">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="label">{t('From Account')}</label>
          <select
            value={fromAccountId}
            onChange={(e) => setFromAccountId(e.target.value)}
            className="input"
            required
          >
            <option value="">{t('— Select source —')}</option>
            {assetAccounts.map((acc) => {
              const bal = balanceById.get(acc.id) ?? 0;
              return (
                <option key={acc.id} value={acc.id}>
                  {acc.code} · {acc.name} ({formatBDTSigned(bal)})
                </option>
              );
            })}
          </select>
        </div>

        <div>
          <label className="label">{t('To Account')}</label>
          <select
            value={toAccountId}
            onChange={(e) => setToAccountId(e.target.value)}
            className="input"
            required
          >
            <option value="">{t('— Select destination —')}</option>
            {assetAccounts
              .filter((acc) => acc.id !== fromAccountId)
              .map((acc) => {
                const bal = balanceById.get(acc.id) ?? 0;
                return (
                  <option key={acc.id} value={acc.id}>
                    {acc.code} · {acc.name} ({formatBDTSigned(bal)})
                  </option>
                );
              })}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label className="label">{t('Amount (BDT)')}</label>
          <input
            type="number"
            step="0.01"
            min="0.01"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="0.00"
            className="input"
            required
          />
        </div>

        <div>
          <label className="label">{t('Transfer Fee (Optional)')}</label>
          <input
            type="number"
            step="0.01"
            min="0"
            value={fee}
            onChange={(e) => setFee(e.target.value)}
            placeholder="0.00"
            className="input"
          />
        </div>

        <div>
          <label className="label">{t('Date')}</label>
          <input
            type="date"
            value={entryDate}
            onChange={(e) => setEntryDate(e.target.value)}
            className="input"
            required
          />
        </div>
      </div>

      <div>
        <label className="label">{t('Note / Description (Optional)')}</label>
        <input
          type="text"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder={t('e.g., ATM withdrawal, bKash top-up, DPS installment')}
          className="input"
          maxLength={200}
        />
      </div>

      <div className="flex justify-end gap-2 pt-2">
        {onCancel && (
          <button type="button" onClick={onCancel} className="btn-ghost text-sm">
            {t('cancel')}
          </button>
        )}
        <button
          type="submit"
          disabled={postTransfer.isPending}
          className="btn-primary text-sm flex items-center gap-2"
        >
          {postTransfer.isPending && <Spinner className="w-4 h-4" />}
          <span>{t('Record Transfer')}</span>
        </button>
      </div>
    </form>
  );
}
