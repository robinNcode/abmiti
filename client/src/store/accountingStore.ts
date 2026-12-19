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

function formatLocalYmd(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

const now = new Date();
const firstOfMonth = formatLocalYmd(new Date(now.getFullYear(), now.getMonth(), 1));
const endOfMonth = formatLocalYmd(new Date(now.getFullYear(), now.getMonth() + 1, 0));
const today = formatLocalYmd(now);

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
