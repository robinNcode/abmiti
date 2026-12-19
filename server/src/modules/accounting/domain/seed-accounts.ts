import { AccountType, ICreateLedgerAccountInput, NormalSide } from './types';

export function defaultNormalSide(type: AccountType): NormalSide {
  return type === 'ASSET' || type === 'EXPENSE' ? 'DEBIT' : 'CREDIT';
}

export function buildSeedChartOfAccounts(userId: string): ICreateLedgerAccountInput[] {
  const accounts: Omit<ICreateLedgerAccountInput, 'userId'>[] = [
    // ASSETS
    { code: '1010', name: 'Cash in Hand', type: 'ASSET', isSystem: true, meta: { role: 'CASH' } },
    { code: '1100', name: 'Bank Asia', type: 'ASSET', isSystem: false, meta: { institution: 'BANK_ASIA', role: 'SALARY_ACCOUNT' } },
    { code: '1110', name: 'BRAC Bank', type: 'ASSET', isSystem: false, meta: { institution: 'BRAC_BANK', role: 'BANK' } },
    { code: '1200', name: 'bKash Wallet', type: 'ASSET', isSystem: false, meta: { institution: 'BKASH', provider: 'bkash', role: 'WALLET' } },
    { code: '1300', name: 'DPS Savings', type: 'ASSET', isSystem: false, meta: { institution: 'BRAC_BANK', role: 'DPS' } },
    { code: '1400', name: 'Receivables', type: 'ASSET', isSystem: true, meta: { role: 'RECEIVABLE' } },
    { code: '1900', name: 'Suspense / Unclassified', type: 'ASSET', isSystem: true, meta: { role: 'SUSPENSE' } },

    // LIABILITIES
    { code: '2000', name: 'Payables', type: 'LIABILITY', isSystem: true, meta: { role: 'PAYABLE' } },

    // EQUITY
    { code: '3000', name: 'Opening Balance Equity', type: 'EQUITY', isSystem: true, meta: { role: 'OPENING_EQUITY' } },
    { code: '3900', name: 'Retained Earnings', type: 'EQUITY', isSystem: true, meta: { role: 'RETAINED_EARNINGS' } },

    // INCOME
    { code: '4010', name: 'Salary', type: 'INCOME', isSystem: true, meta: { role: 'SALARY_INCOME' } },
    { code: '4020', name: 'Freelance Income', type: 'INCOME', isSystem: false, meta: {} },
    { code: '4030', name: 'Business Income', type: 'INCOME', isSystem: false, meta: {} },
    { code: '4040', name: 'Gifts & Grants', type: 'INCOME', isSystem: false, meta: {} },
    { code: '4080', name: 'Other Income', type: 'INCOME', isSystem: false, meta: {} },
    { code: '4090', name: 'Cashback & Rewards', type: 'INCOME', isSystem: false, meta: { role: 'CASHBACK_INCOME' } },

    // EXPENSES (halal-friendly categories + operational accounts)
    { code: '5010', name: 'Home & Living', type: 'EXPENSE', isSystem: false, meta: {} },
    { code: '5020', name: 'Food & Groceries', type: 'EXPENSE', isSystem: false, meta: {} },
    { code: '5030', name: 'Transport', type: 'EXPENSE', isSystem: false, meta: {} },
    { code: '5040', name: 'Education', type: 'EXPENSE', isSystem: false, meta: {} },
    { code: '5050', name: 'Healthcare', type: 'EXPENSE', isSystem: false, meta: {} },
    { code: '5060', name: 'Shopping & Family', type: 'EXPENSE', isSystem: false, meta: {} },
    { code: '5070', name: 'Entertainment & Leisure', type: 'EXPENSE', isSystem: false, meta: {} },
    { code: '5080', name: 'Travel', type: 'EXPENSE', isSystem: false, meta: {} },
    { code: '5090', name: 'Charity (Sadaqah)', type: 'EXPENSE', isSystem: false, meta: {} },
    { code: '5100', name: 'Bank Charges', type: 'EXPENSE', isSystem: true, meta: { role: 'BANK_CHARGES' } },
    { code: '5110', name: 'ATM Fees', type: 'EXPENSE', isSystem: true, meta: { role: 'ATM_FEES' } },
    { code: '5200', name: 'Mobile Recharge', type: 'EXPENSE', isSystem: false, meta: {} },
    { code: '5300', name: 'Utilities', type: 'EXPENSE', isSystem: false, meta: {} },
    { code: '5310', name: 'Utilities: Internet', type: 'EXPENSE', isSystem: false, meta: {} },
    { code: '5400', name: 'Personal: Dues Paid to Friends/Family', type: 'EXPENSE', isSystem: false, meta: {} },
    { code: '5900', name: 'Miscellaneous Expense', type: 'EXPENSE', isSystem: false, meta: {} },
  ];

  return accounts.map((a) => ({
    ...a,
    userId,
    normalSide: defaultNormalSide(a.type),
    currency: 'BDT',
    isActive: true,
    parentId: null,
  }));
}
