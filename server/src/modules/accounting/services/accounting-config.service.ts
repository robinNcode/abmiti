import { env } from '../../../config/env';
import { getMySQLPool } from '../../../infrastructure/database/mysql/connection';
import { SiteConfig } from '../../admin/admin.model';
import { buildSeedChartOfAccounts } from '../domain/seed-accounts';
import { AccountRole, AccountType, SalaryDetectionMode } from '../domain/types';

export interface AdminLedgerHeadTemplate {
  code: string;
  name: string;
  type: AccountType;
  role?: AccountRole;
  isSystem?: boolean;
}

export interface AdminCategoryMappingRule {
  keyword: string;
  entryType: 'income' | 'expense' | 'savings' | 'investment' | 'payable' | 'receivable';
  accountCode: string;
}

export interface AccountingConfig {
  ledgerHeads: AdminLedgerHeadTemplate[];
  sourceMappings: Record<string, string>; // PaymentSource -> accountCode
  categoryMappings: AdminCategoryMappingRule[];
  defaultSalaryRule: {
    accountCode: string;
    incomeAccountCode: string;
    windowStartDay: number;
    windowEndDay: number;
    tolerancePct: number;
    detectionMode: SalaryDetectionMode;
  };
}

const CONFIG_KEY = 'accounting_config';

export function getDefaultAccountingConfig(): AccountingConfig {
  const seed = buildSeedChartOfAccounts('template');
  return {
    ledgerHeads: seed.map((s) => ({
      code: s.code,
      name: s.name,
      type: s.type,
      role: s.meta?.role,
      isSystem: s.isSystem,
    })),
    sourceMappings: {
      cash: '1010',
      bank: '1100',
      bkash: '1200',
      nagad: '1200',
      card: '1100',
      other: '1900',
    },
    categoryMappings: [
      { keyword: 'salary', entryType: 'income', accountCode: '4010' },
      { keyword: 'freelance', entryType: 'income', accountCode: '4020' },
      { keyword: 'business', entryType: 'income', accountCode: '4030' },
      { keyword: 'gift', entryType: 'income', accountCode: '4040' },
      { keyword: 'cashback', entryType: 'income', accountCode: '4090' },
      { keyword: 'home', entryType: 'expense', accountCode: '5010' },
      { keyword: 'rent', entryType: 'expense', accountCode: '5010' },
      { keyword: 'food', entryType: 'expense', accountCode: '5020' },
      { keyword: 'grocer', entryType: 'expense', accountCode: '5020' },
      { keyword: 'transport', entryType: 'expense', accountCode: '5030' },
      { keyword: 'education', entryType: 'expense', accountCode: '5040' },
      { keyword: 'health', entryType: 'expense', accountCode: '5050' },
      { keyword: 'shopping', entryType: 'expense', accountCode: '5060' },
      { keyword: 'entertain', entryType: 'expense', accountCode: '5070' },
      { keyword: 'travel', entryType: 'expense', accountCode: '5080' },
      { keyword: 'charity', entryType: 'expense', accountCode: '5090' },
      { keyword: 'sadaqah', entryType: 'expense', accountCode: '5090' },
      { keyword: 'recharge', entryType: 'expense', accountCode: '5200' },
      { keyword: 'internet', entryType: 'expense', accountCode: '5310' },
      { keyword: 'wifi', entryType: 'expense', accountCode: '5310' },
      { keyword: 'utility', entryType: 'expense', accountCode: '5300' },
      { keyword: 'loan', entryType: 'expense', accountCode: '5400' },
      { keyword: 'due', entryType: 'expense', accountCode: '5400' },
      { keyword: 'savings', entryType: 'savings', accountCode: '1300' },
      { keyword: 'dps', entryType: 'savings', accountCode: '1300' },
      { keyword: 'investment', entryType: 'investment', accountCode: '1300' },
      { keyword: 'payable', entryType: 'payable', accountCode: '2000' },
      { keyword: 'receivable', entryType: 'receivable', accountCode: '1400' },
    ],
    defaultSalaryRule: {
      accountCode: '1100',
      incomeAccountCode: '4010',
      windowStartDay: 1,
      windowEndDay: 15,
      tolerancePct: 15,
      detectionMode: 'LARGEST_CREDIT_IN_WINDOW',
    },
  };
}

export const accountingConfigService = {
  async getConfig(): Promise<AccountingConfig> {
    const defaults = getDefaultAccountingConfig();
    try {
      if (env.DB_PROVIDER === 'mongodb') {
        const row: any = await SiteConfig.findOne({ key: CONFIG_KEY }).lean();
        if (!row?.value) return defaults;
        return { ...defaults, ...row.value };
      }
      const [rows] = await getMySQLPool().query<any[]>(
        'SELECT config_value FROM site_config WHERE config_key = ? LIMIT 1',
        [CONFIG_KEY],
      );
      if (!rows[0]?.config_value) return defaults;
      const parsed =
        typeof rows[0].config_value === 'string'
          ? JSON.parse(rows[0].config_value)
          : rows[0].config_value;
      return { ...defaults, ...parsed };
    } catch {
      return defaults;
    }
  },

  async saveConfig(next: AccountingConfig): Promise<AccountingConfig> {
    if (env.DB_PROVIDER === 'mongodb') {
      await SiteConfig.findOneAndUpdate(
        { key: CONFIG_KEY },
        { key: CONFIG_KEY, value: next },
        { upsert: true },
      );
    } else {
      await getMySQLPool().execute(
        'INSERT INTO site_config (config_key, config_value) VALUES (?, ?) ON DUPLICATE KEY UPDATE config_value = VALUES(config_value)',
        [CONFIG_KEY, JSON.stringify(next)],
      );
    }
    return this.getConfig();
  },
};
