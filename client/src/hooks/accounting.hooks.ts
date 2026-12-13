import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { accountingApi } from '@/api/accounting.api';
import { useAccountingStore } from '@/store/accountingStore';

export const useAccountingStatus = () =>
  useQuery({ queryKey: ['accounting-status'], queryFn: accountingApi.getStatus });

export const useLedgerAccounts = (enabled = true) =>
  useQuery({ queryKey: ['ledger-accounts'], queryFn: accountingApi.getAccounts, enabled });

export const useJournalEntries = (enabled = true) => {
  const { startDate, endDate } = useAccountingStore();
  return useQuery({
    queryKey: ['journal-entries', startDate, endDate],
    queryFn: () => accountingApi.getJournal({ startDate, endDate, limit: 100 }),
    enabled,
  });
};

export const useSalaryAllocation = (enabled = true) => {
  const { periodMode, startDate, endDate } = useAccountingStore();
  return useQuery({
    queryKey: ['salary-allocation', periodMode, startDate, endDate],
    queryFn: () => accountingApi.getSalaryAllocation(periodMode, startDate, endDate),
    enabled,
  });
};

export const useTrialBalance = (enabled = true) => {
  const { asOfDate } = useAccountingStore();
  return useQuery({
    queryKey: ['trial-balance', asOfDate],
    queryFn: () => accountingApi.getTrialBalance(asOfDate),
    enabled,
  });
};

export const useFinancialStatements = (enabled = true) => {
  const { startDate, endDate, asOfDate } = useAccountingStore();
  return useQuery({
    queryKey: ['financial-statements', startDate, endDate, asOfDate],
    queryFn: async () => {
      const [pnl, bs] = await Promise.all([
        accountingApi.getIncomeStatement(startDate, endDate),
        accountingApi.getBalanceSheet(asOfDate),
      ]);
      return { pnl, bs };
    },
    enabled,
  });
};

export const useGeneralLedger = (accountId: string) => {
  const { startDate, endDate } = useAccountingStore();
  return useQuery({
    queryKey: ['general-ledger', accountId, startDate, endDate],
    queryFn: () => accountingApi.getLedger(accountId, startDate, endDate),
    enabled: Boolean(accountId),
  });
};

export const useReviewQueue = (enabled = true) =>
  useQuery({ queryKey: ['accounting-review-queue'], queryFn: accountingApi.getReviewQueue, enabled });

export const useAccountingMutations = () => {
  const qc = useQueryClient();
  const invalidateAll = () => {
    void qc.invalidateQueries({ queryKey: ['ledger-accounts'] });
    void qc.invalidateQueries({ queryKey: ['journal-entries'] });
    void qc.invalidateQueries({ queryKey: ['salary-allocation'] });
    void qc.invalidateQueries({ queryKey: ['trial-balance'] });
    void qc.invalidateQueries({ queryKey: ['financial-statements'] });
    void qc.invalidateQueries({ queryKey: ['general-ledger'] });
    void qc.invalidateQueries({ queryKey: ['accounting-review-queue'] });
    void qc.invalidateQueries({ queryKey: ['accounts'] });
    void qc.invalidateQueries({ queryKey: ['net-worth'] });
  };

  const postJournal = useMutation({
    mutationFn: accountingApi.postJournal,
    onSuccess: () => {
      toast.success('Journal entry posted');
      invalidateAll();
    },
    onError: (err: any) => toast.error(err?.response?.data?.message ?? 'Failed to post entry'),
  });

  const reverseJournal = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => accountingApi.reverseJournal(id, reason),
    onSuccess: () => {
      toast.success('Reversing entry posted');
      invalidateAll();
    },
    onError: (err: any) => toast.error(err?.response?.data?.message ?? 'Failed to reverse entry'),
  });

  const ingestSms = useMutation({
    mutationFn: accountingApi.ingestSms,
    onSuccess: () => {
      toast.success('Event ingested');
      invalidateAll();
    },
    onError: (err: any) => toast.error(err?.response?.data?.message ?? 'Ingestion failed'),
  });

  const classifyReview = useMutation({
    mutationFn: ({ eventId, body }: { eventId: string; body: any }) =>
      accountingApi.classifyReview(eventId, body),
    onSuccess: () => {
      toast.success('Event classified');
      invalidateAll();
    },
    onError: (err: any) => toast.error(err?.response?.data?.message ?? 'Classification failed'),
  });

  const createAccount = useMutation({
    mutationFn: accountingApi.createAccount,
    onSuccess: () => {
      toast.success('Account created');
      invalidateAll();
    },
    onError: (err: any) => toast.error(err?.response?.data?.message ?? 'Failed to create account'),
  });

  const postTransfer = useMutation({
    mutationFn: accountingApi.postTransfer,
    onSuccess: () => {
      toast.success('Transfer recorded');
      invalidateAll();
    },
    onError: (err: any) => toast.error(err?.response?.data?.message ?? 'Transfer failed'),
  });

  return { postJournal, reverseJournal, ingestSms, classifyReview, createAccount, postTransfer };
};
