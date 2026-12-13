import { apiClient } from './client';
import { PeriodMode } from '@/store/accountingStore';

export interface LedgerAccountDto {
  id: string;
  code: string;
  name: string;
  type: 'ASSET' | 'LIABILITY' | 'EQUITY' | 'INCOME' | 'EXPENSE';
  normalSide: 'DEBIT' | 'CREDIT';
  isSystem: boolean;
  isActive: boolean;
  meta?: Record<string, unknown>;
}

export interface JournalLineDto {
  id: string;
  entryId: string;
  accountId: string;
  entryDate: string;
  debitPaisa: number;
  creditPaisa: number;
  memo: string;
}

export interface JournalEntryDto {
  id: string;
  entryDate: string;
  postedAt: string;
  description: string;
  status: 'POSTED' | 'VOID';
  sourceType: string;
  reversesEntryId: string | null;
  transferGroupId: string | null;
  lines: JournalLineDto[];
}

export const accountingApi = {
  getStatus: () =>
    apiClient.get<{ data: { enabled: boolean } }>('/accounting/status').then((r) => r.data.data),

  getAccounts: () =>
    apiClient.get<{ data: LedgerAccountDto[] }>('/accounting/accounts').then((r) => r.data.data),

  seedAccounts: () =>
    apiClient.post<{ data: LedgerAccountDto[] }>('/accounting/accounts/seed').then((r) => r.data.data),

  createAccount: (body: { code: string; name: string; type: LedgerAccountDto['type'] }) =>
    apiClient.post<{ data: LedgerAccountDto }>('/accounting/accounts', body).then((r) => r.data.data),

  getJournal: (params: { startDate?: string; endDate?: string; page?: number; limit?: number }) =>
    apiClient
      .get<{ data: { data: JournalEntryDto[]; total: number } }>('/accounting/journal', { params })
      .then((r) => r.data.data),

  postJournal: (body: {
    entryDate: string;
    description: string;
    idempotencyKey: string;
    lines: { accountId: string; debit?: string; credit?: string; memo?: string }[];
  }) => apiClient.post('/accounting/journal', body).then((r) => r.data.data),

  reverseJournal: (id: string, reason: string) =>
    apiClient.post(`/accounting/journal/${id}/reverse`, { reason }).then((r) => r.data.data),

  ingestSms: (body: { channel: 'SMS' | 'SCREENSHOT'; sender: string; rawPayload: string; timestamp?: string }) =>
    apiClient.post('/accounting/ingest', body).then((r) => r.data.data),

  getReviewQueue: () =>
    apiClient.get<{ data: any[] }>('/accounting/review-queue').then((r) => r.data.data),

  classifyReview: (eventId: string, body: { targetAccountId: string; assetAccountId?: string; amount?: string; direction?: string; reason?: string }) =>
    apiClient.post(`/accounting/review-queue/${eventId}/classify`, body).then((r) => r.data.data),

  getTrialBalance: (asOfDate: string) =>
    apiClient.get('/accounting/reports/trial-balance', { params: { asOfDate } }).then((r) => r.data.data),

  getIncomeStatement: (startDate: string, endDate: string) =>
    apiClient.get('/accounting/reports/income-statement', { params: { startDate, endDate } }).then((r) => r.data.data),

  getBalanceSheet: (asOfDate: string) =>
    apiClient.get('/accounting/reports/balance-sheet', { params: { asOfDate } }).then((r) => r.data.data),

  getLedger: (accountId: string, startDate: string, endDate: string) =>
    apiClient
      .get(`/accounting/reports/ledger/${accountId}`, { params: { startDate, endDate } })
      .then((r) => r.data.data),

  getDayBook: (startDate: string, endDate: string) =>
    apiClient.get('/accounting/reports/day-book', { params: { startDate, endDate } }).then((r) => r.data.data),

  getSalaryAllocation: (mode: PeriodMode, startDate: string, endDate: string) =>
    apiClient
      .get('/accounting/reports/salary-allocation', { params: { mode, startDate, endDate } })
      .then((r) => r.data.data),

  migrateDryRun: () =>
    apiClient.post('/accounting/migrate/dry-run').then((r) => r.data.data),

  migrateApply: () =>
    apiClient.post('/accounting/migrate/apply').then((r) => r.data.data),

  postTransfer: (body: {
    fromAccountId: string;
    toAccountId: string;
    amount: string;
    fee?: string;
    entryDate: string;
    description?: string;
  }) => apiClient.post('/accounting/transfer', body).then((r) => r.data.data),

  getAdminConfig: () =>
    apiClient.get('/admin/accounting-config').then((r) => r.data.data),

  saveAdminConfig: (body: any) =>
    apiClient.put('/admin/accounting-config', body).then((r) => r.data.data),
};
