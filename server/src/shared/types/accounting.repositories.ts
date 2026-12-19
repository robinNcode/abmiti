import {
  ICreateLedgerAccountInput,
  IJournalEntry,
  IJournalLine,
  ILedgerAccount,
  IPeriod,
  IRecurringIncomeRule,
  ISourceEvent,
  JournalEntryStatus,
  ParsedEvent,
  ParseStatus,
  PeriodMode,
  PeriodStatus,
  SourceType,
} from '../../modules/accounting/domain/types';

export interface ILedgerAccountRepository {
  create(input: ICreateLedgerAccountInput): Promise<ILedgerAccount>;
  createMany(inputs: ICreateLedgerAccountInput[]): Promise<ILedgerAccount[]>;
  findByUser(userId: string, includeInactive?: boolean): Promise<ILedgerAccount[]>;
  findById(userId: string, id: string): Promise<ILedgerAccount | null>;
  findByCode(userId: string, code: string): Promise<ILedgerAccount | null>;
  update(
    userId: string,
    id: string,
    data: Partial<Pick<ILedgerAccount, 'name' | 'parentId' | 'isActive' | 'meta'>>,
  ): Promise<ILedgerAccount | null>;
}

export interface IJournalEntryFilters {
  startDate?: string;
  endDate?: string;
  accountId?: string;
  status?: JournalEntryStatus;
  sourceType?: SourceType;
  page?: number;
  limit?: number;
}

export interface IJournalRepository {
  postEntry(entry: IJournalEntry): Promise<{ entry: IJournalEntry; deduplicated: boolean }>;
  findById(userId: string, id: string): Promise<IJournalEntry | null>;
  findByIdempotencyKey(userId: string, key: string): Promise<IJournalEntry | null>;
  findReversalOf(userId: string, originalEntryId: string): Promise<IJournalEntry | null>;
  findEntries(
    userId: string,
    filters: IJournalEntryFilters,
  ): Promise<{ data: IJournalEntry[]; total: number }>;
  findLines(
    userId: string,
    filters: {
      startDate?: string;
      endDate?: string;
      accountId?: string;
      status?: JournalEntryStatus;
    },
  ): Promise<IJournalLine[]>;
  getAccountTotalsAsOf(
    userId: string,
    asOfDate: string,
    inclusive?: boolean,
  ): Promise<Map<string, { debitPaisa: number; creditPaisa: number }>>;
}

export interface ISourceEventRepository {
  createOrGetByHash(
    event: Omit<ISourceEvent, 'id' | 'createdAt'>,
  ): Promise<{ event: ISourceEvent; deduplicated: boolean }>;
  findById(userId: string, id: string): Promise<ISourceEvent | null>;
  findByStatus(userId: string, status: ParseStatus): Promise<ISourceEvent[]>;
  findByUserInRange(userId: string, startDate: Date, endDate: Date): Promise<ISourceEvent[]>;
  updateParseOutcome(
    userId: string,
    id: string,
    update: {
      parseStatus: ParseStatus;
      linkedEntryIds?: string[];
      parsedJson?: ParsedEvent | null;
    },
  ): Promise<ISourceEvent | null>;
}

export interface IPeriodRepository {
  upsertPeriod(input: Omit<IPeriod, 'id' | 'createdAt'>): Promise<IPeriod>;
  findById(userId: string, id: string): Promise<IPeriod | null>;
  findCoveringDate(userId: string, date: string, mode?: PeriodMode): Promise<IPeriod[]>;
  findByUser(userId: string, mode?: PeriodMode): Promise<IPeriod[]>;
  setStatus(userId: string, id: string, status: PeriodStatus): Promise<IPeriod | null>;
}

export interface IRecurringIncomeRuleRepository {
  upsert(
    userId: string,
    rule: Omit<IRecurringIncomeRule, 'id' | 'userId' | 'createdAt' | 'updatedAt'>,
  ): Promise<IRecurringIncomeRule>;
  findActiveByUser(userId: string): Promise<IRecurringIncomeRule[]>;
}
