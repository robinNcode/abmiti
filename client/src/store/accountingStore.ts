import { create } from 'zustand';

export type PeriodMode = 'CALENDAR' | 'SALARY_CYCLE';

interface AccountingState {
  periodMode: PeriodMode;
  startDate: string;
  endDate: string;
  asOfDate: string;
  selectedAccountId: string;
  setPeriodMode: (mode: PeriodMode) => void;
  setDateRange: (startDate: string, endDate: string) => void;
  setAsOfDate: (asOfDate: string) => void;
  setSelectedAccountId: (accountId: string) => void;
}

const now = new Date();
const firstOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10);
const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).toISOString().slice(0, 10);
const today = now.toISOString().slice(0, 10);

export const useAccountingStore = create<AccountingState>((set) => ({
  periodMode: 'SALARY_CYCLE',
  startDate: firstOfMonth,
  endDate: endOfMonth,
  asOfDate: today,
  selectedAccountId: '',
  setPeriodMode: (periodMode) => set({ periodMode }),
  setDateRange: (startDate, endDate) => set({ startDate, endDate }),
  setAsOfDate: (asOfDate) => set({ asOfDate }),
  setSelectedAccountId: (selectedAccountId) => set({ selectedAccountId }),
}));
