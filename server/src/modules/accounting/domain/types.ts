export type AccountType = 'ASSET' | 'LIABILITY' | 'EQUITY' | 'INCOME' | 'EXPENSE';
export type NormalSide = 'DEBIT' | 'CREDIT';
export type JournalEntryStatus = 'POSTED' | 'VOID';
export type SourceType = 'MANUAL' | 'SMS' | 'SCREENSHOT' | 'IMPORT' | 'MIGRATION' | 'SYSTEM';
export type ParseStatus = 'PARSED' | 'NEEDS_REVIEW' | 'IGNORED' | 'FAILED_REVERSED';
export type ParseConfidence = 'high' | 'medium' | 'low';
export type PeriodMode = 'CALENDAR' | 'SALARY_CYCLE';
export type PeriodStatus = 'OPEN' | 'LOCKED';
export type SalaryDetectionMode = 'LARGEST_CREDIT_IN_WINDOW' | 'AMOUNT_TOLERANCE' | 'BOTH';

export type AccountRole =
  | 'SALARY_ACCOUNT'
  | 'CASH'
  | 'BANK'
  | 'WALLET'
  | 'DPS'
  | 'RECEIVABLE'
  | 'PAYABLE'
  | 'SUSPENSE'
  | 'OPENING_EQUITY'
  | 'RETAINED_EARNINGS'
  | 'SALARY_INCOME'
  | 'CASHBACK_INCOME'
  | 'BANK_CHARGES'
  | 'ATM_FEES';

export interface ILedgerAccountMeta {
  institution?: string;
  maskedAccountNumber?: string;
  provider?: 'bkash' | 'nagad' | 'rocket';
  role?: AccountRole;
  legacyAccountId?: string;
  legacyCategoryId?: string;
}

export interface ILedgerAccount {
  id: string;
  userId: string;
  code: string;
  name: string;
  type: AccountType;
  parentId: string | null;
  normalSide: NormalSide;
  isSystem: boolean;
  isActive: boolean;
  currency: string;
  meta: ILedgerAccountMeta;
  createdAt: Date;
  updatedAt: Date;
}

export interface ICreateLedgerAccountInput {
  userId: string;
  code: string;
  name: string;
  type: AccountType;
  parentId?: string | null;
  normalSide?: NormalSide;
  isSystem?: boolean;
  isActive?: boolean;
  currency?: string;
  meta?: ILedgerAccountMeta;
}

export interface IJournalLine {
  id: string;
  entryId: string;
  userId: string;
  accountId: string;
  entryDate: string; // YYYY-MM-DD
  debitPaisa: number;
  creditPaisa: number;
  memo: string;
}

export interface IJournalEntry {
  id: string;
  userId: string;
  entryDate: string; // YYYY-MM-DD
  postedAt: Date;
  description: string;
  status: JournalEntryStatus;
  sourceType: SourceType;
  sourceEventId: string | null;
  reversesEntryId: string | null;
  transferGroupId: string | null;
  idempotencyKey: string;
  periodId: string | null;
  createdBy: string;
  lines: IJournalLine[];
}

export interface ISourceEvent {
  id: string;
  userId: string;
  channel: 'SMS' | 'SCREENSHOT' | 'IMPORT';
  sender: string;
  rawPayload: string;
  payloadHash: string;
  parsedJson: ParsedEvent | null;
  parseStatus: ParseStatus;
  confidence: ParseConfidence;
  linkedEntryIds: string[];
  eventTimestamp: Date;
  createdAt: Date;
}

export interface IPeriod {
  id: string;
  userId: string;
  mode: PeriodMode;
  label: string;
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
  status: PeriodStatus;
  salaryEntryId: string | null;
  createdAt: Date;
}

export interface IRecurringIncomeRule {
  id: string;
  userId: string;
  accountId: string;
  incomeAccountId: string;
  label: string;
  expectedAmountPaisa: number | null;
  tolerancePct: number;
  windowStartDay: number;
  windowEndDay: number;
  detectionMode: SalaryDetectionMode;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export type InstitutionCode = 'BANK_ASIA' | 'BRAC_BANK' | 'BKASH' | 'NAGAD' | 'ROCKET' | 'OTHER';

export interface ParsedEvent {
  institution: InstitutionCode;
  accountRef?: string;
  direction: 'CREDIT' | 'DEBIT' | 'REVERSAL';
  amountPaisa: number;
  feePaisa: number;
  balanceAfterPaisa?: number;
  timestamp: string; // ISO string
  counterparty?: string;
  reference?: string;
  trxId?: string;
  rawText: string;
  isAtmHint?: boolean;
  isDpsHint?: boolean;
  isCashbackHint?: boolean;
  isFailedReversed?: boolean;
  suggestedCategoryCode?: string;
}

export type ControlStatus = 'PASS' | 'WARN' | 'FAIL';

export interface ControlCheckResult {
  code: 'C1' | 'C2' | 'C3' | 'C4' | 'C5';
  name: string;
  status: ControlStatus;
  message: string;
  details?: Record<string, unknown>;
}

export interface PeriodControlReport {
  periodLabel: string;
  mode: PeriodMode;
  startDate: string;
  endDate: string;
  checks: ControlCheckResult[];
  allPassed: boolean;
}
