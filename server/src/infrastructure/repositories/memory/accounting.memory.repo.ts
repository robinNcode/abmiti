import { v4 as uuid } from 'uuid';
import { defaultNormalSide } from '../../../modules/accounting/domain/seed-accounts';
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
} from '../../../modules/accounting/domain/types';
import {
  IJournalEntryFilters,
  IJournalRepository,
  ILedgerAccountRepository,
  IPeriodRepository,
  IRecurringIncomeRuleRepository,
  ISourceEventRepository,
} from '../../../shared/types/accounting.repositories';

export class InMemoryLedgerAccountRepository implements ILedgerAccountRepository {
  private accounts: ILedgerAccount[] = [];

  async create(input: ICreateLedgerAccountInput): Promise<ILedgerAccount> {
    if (this.accounts.some((a) => a.userId === input.userId && a.code === input.code)) {
      throw new Error(`Duplicate account code ${input.code}`);
    }
    const now = new Date();
    const acc: ILedgerAccount = {
      id: uuid(),
      userId: input.userId,
      code: input.code,
      name: input.name,
      type: input.type,
      parentId: input.parentId ?? null,
      normalSide: input.normalSide ?? defaultNormalSide(input.type),
      isSystem: Boolean(input.isSystem),
      isActive: input.isActive !== false,
      currency: input.currency ?? 'BDT',
      meta: input.meta ?? {},
      createdAt: now,
      updatedAt: now,
    };
    this.accounts.push(acc);
    return { ...acc };
  }

  async createMany(inputs: ICreateLedgerAccountInput[]): Promise<ILedgerAccount[]> {
    const res: ILedgerAccount[] = [];
    for (const input of inputs) res.push(await this.create(input));
    return res;
  }

  async findByUser(userId: string, includeInactive = false): Promise<ILedgerAccount[]> {
    return this.accounts
      .filter((a) => a.userId === userId && (includeInactive || a.isActive))
      .sort((a, b) => a.code.localeCompare(b.code));
  }

  async findById(userId: string, id: string): Promise<ILedgerAccount | null> {
    return this.accounts.find((a) => a.id === id && a.userId === userId) ?? null;
  }

  async findByCode(userId: string, code: string): Promise<ILedgerAccount | null> {
    return this.accounts.find((a) => a.userId === userId && a.code === code) ?? null;
  }

  async update(
    userId: string,
    id: string,
    data: Partial<Pick<ILedgerAccount, 'name' | 'parentId' | 'isActive' | 'meta'>>,
  ): Promise<ILedgerAccount | null> {
    const idx = this.accounts.findIndex((a) => a.id === id && a.userId === userId);
    if (idx < 0) return null;
    this.accounts[idx] = { ...this.accounts[idx], ...data, updatedAt: new Date() };
    return { ...this.accounts[idx] };
  }
}

export class InMemoryJournalRepository implements IJournalRepository {
  private entries: IJournalEntry[] = [];

  async postEntry(entry: IJournalEntry): Promise<{ entry: IJournalEntry; deduplicated: boolean }> {
    const existing = this.entries.find(
      (e) => e.userId === entry.userId && e.idempotencyKey === entry.idempotencyKey,
    );
    if (existing) {
      return { entry: structuredClone(existing), deduplicated: true };
    }
    const copy = structuredClone(entry);
    this.entries.push(copy);
    return { entry: structuredClone(copy), deduplicated: false };
  }

  async findById(userId: string, id: string): Promise<IJournalEntry | null> {
    const found = this.entries.find((e) => e.id === id && e.userId === userId);
    return found ? structuredClone(found) : null;
  }

  async findByIdempotencyKey(userId: string, key: string): Promise<IJournalEntry | null> {
    const found = this.entries.find((e) => e.userId === userId && e.idempotencyKey === key);
    return found ? structuredClone(found) : null;
  }

  async findReversalOf(userId: string, originalEntryId: string): Promise<IJournalEntry | null> {
    const found = this.entries.find(
      (e) => e.userId === userId && e.reversesEntryId === originalEntryId,
    );
    return found ? structuredClone(found) : null;
  }

  async findEntries(
    userId: string,
    filters: IJournalEntryFilters,
  ): Promise<{ data: IJournalEntry[]; total: number }> {
    const filtered = this.entries
      .filter((e) => {
        if (e.userId !== userId) return false;
        if (filters.startDate && e.entryDate < filters.startDate) return false;
        if (filters.endDate && e.entryDate > filters.endDate) return false;
        if (filters.status && e.status !== filters.status) return false;
        if (filters.sourceType && e.sourceType !== filters.sourceType) return false;
        if (filters.accountId && !e.lines.some((l) => l.accountId === filters.accountId)) return false;
        return true;
      })
      .sort((a, b) => a.entryDate.localeCompare(b.entryDate) || a.postedAt.getTime() - b.postedAt.getTime());

    const page = Math.max(1, filters.page ?? 1);
    const limit = Math.min(200, Math.max(1, filters.limit ?? 50));
    const slice = filtered.slice((page - 1) * limit, page * limit);
    return { data: structuredClone(slice), total: filtered.length };
  }

  async findLines(
    userId: string,
    filters: {
      startDate?: string;
      endDate?: string;
      accountId?: string;
      status?: JournalEntryStatus;
    },
  ): Promise<IJournalLine[]> {
    const lines: IJournalLine[] = [];
    const sorted = this.entries
      .filter((e) => e.userId === userId && (!filters.status || e.status === filters.status))
      .sort((a, b) => a.entryDate.localeCompare(b.entryDate) || a.postedAt.getTime() - b.postedAt.getTime());

    for (const entry of sorted) {
      if (filters.startDate && entry.entryDate < filters.startDate) continue;
      if (filters.endDate && entry.entryDate > filters.endDate) continue;
      for (const line of entry.lines) {
        if (filters.accountId && line.accountId !== filters.accountId) continue;
        lines.push(structuredClone(line));
      }
    }
    return lines;
  }

  async getAccountTotalsAsOf(
    userId: string,
    asOfDate: string,
    inclusive = true,
  ): Promise<Map<string, { debitPaisa: number; creditPaisa: number }>> {
    const map = new Map<string, { debitPaisa: number; creditPaisa: number }>();
    for (const entry of this.entries) {
      if (entry.userId !== userId || entry.status !== 'POSTED') continue;
      if (inclusive ? entry.entryDate > asOfDate : entry.entryDate >= asOfDate) continue;
      for (const line of entry.lines) {
        const cur = map.get(line.accountId) ?? { debitPaisa: 0, creditPaisa: 0 };
        cur.debitPaisa += line.debitPaisa;
        cur.creditPaisa += line.creditPaisa;
        map.set(line.accountId, cur);
      }
    }
    return map;
  }
}

export class InMemorySourceEventRepository implements ISourceEventRepository {
  private events: ISourceEvent[] = [];

  async createOrGetByHash(
    event: Omit<ISourceEvent, 'id' | 'createdAt'>,
  ): Promise<{ event: ISourceEvent; deduplicated: boolean }> {
    const existing = this.events.find(
      (e) => e.userId === event.userId && e.payloadHash === event.payloadHash,
    );
    if (existing) return { event: structuredClone(existing), deduplicated: true };
    const created: ISourceEvent = { ...structuredClone(event), id: uuid(), createdAt: new Date() };
    this.events.push(created);
    return { event: structuredClone(created), deduplicated: false };
  }

  async findById(userId: string, id: string): Promise<ISourceEvent | null> {
    const found = this.events.find((e) => e.id === id && e.userId === userId);
    return found ? structuredClone(found) : null;
  }

  async findByStatus(userId: string, status: ParseStatus): Promise<ISourceEvent[]> {
    return structuredClone(
      this.events
        .filter((e) => e.userId === userId && e.parseStatus === status)
        .sort((a, b) => b.eventTimestamp.getTime() - a.eventTimestamp.getTime()),
    );
  }

  async findByUserInRange(userId: string, startDate: Date, endDate: Date): Promise<ISourceEvent[]> {
    return structuredClone(
      this.events
        .filter(
          (e) =>
            e.userId === userId &&
            e.eventTimestamp >= startDate &&
            e.eventTimestamp <= endDate,
        )
        .sort((a, b) => a.eventTimestamp.getTime() - b.eventTimestamp.getTime()),
    );
  }

  async updateParseOutcome(
    userId: string,
    id: string,
    update: { parseStatus: ParseStatus; linkedEntryIds?: string[]; parsedJson?: ParsedEvent | null },
  ): Promise<ISourceEvent | null> {
    const idx = this.events.findIndex((e) => e.id === id && e.userId === userId);
    if (idx < 0) return null;
    this.events[idx] = { ...this.events[idx], ...update };
    return structuredClone(this.events[idx]);
  }
}

export class InMemoryPeriodRepository implements IPeriodRepository {
  private periods: IPeriod[] = [];

  async upsertPeriod(input: Omit<IPeriod, 'id' | 'createdAt'>): Promise<IPeriod> {
    const idx = this.periods.findIndex(
      (p) => p.userId === input.userId && p.mode === input.mode && p.label === input.label,
    );
    if (idx >= 0) {
      this.periods[idx] = {
        ...this.periods[idx],
        startDate: input.startDate,
        endDate: input.endDate,
        salaryEntryId: input.salaryEntryId,
      };
      return structuredClone(this.periods[idx]);
    }
    const created: IPeriod = { ...input, id: uuid(), createdAt: new Date() };
    this.periods.push(created);
    return structuredClone(created);
  }

  async findById(userId: string, id: string): Promise<IPeriod | null> {
    const found = this.periods.find((p) => p.id === id && p.userId === userId);
    return found ? structuredClone(found) : null;
  }

  async findCoveringDate(userId: string, date: string, mode?: PeriodMode): Promise<IPeriod[]> {
    return structuredClone(
      this.periods.filter(
        (p) =>
          p.userId === userId &&
          (!mode || p.mode === mode) &&
          p.startDate <= date &&
          p.endDate >= date,
      ),
    );
  }

  async findByUser(userId: string, mode?: PeriodMode): Promise<IPeriod[]> {
    return structuredClone(
      this.periods
        .filter((p) => p.userId === userId && (!mode || p.mode === mode))
        .sort((a, b) => b.startDate.localeCompare(a.startDate)),
    );
  }

  async setStatus(userId: string, id: string, status: PeriodStatus): Promise<IPeriod | null> {
    const idx = this.periods.findIndex((p) => p.id === id && p.userId === userId);
    if (idx < 0) return null;
    this.periods[idx].status = status;
    return structuredClone(this.periods[idx]);
  }
}

export class InMemoryRecurringIncomeRuleRepository implements IRecurringIncomeRuleRepository {
  private rules: IRecurringIncomeRule[] = [];

  async upsert(
    userId: string,
    rule: Omit<IRecurringIncomeRule, 'id' | 'userId' | 'createdAt' | 'updatedAt'>,
  ): Promise<IRecurringIncomeRule> {
    const idx = this.rules.findIndex((r) => r.userId === userId && r.label === rule.label);
    const now = new Date();
    if (idx >= 0) {
      this.rules[idx] = { ...this.rules[idx], ...rule, updatedAt: now };
      return structuredClone(this.rules[idx]);
    }
    const created: IRecurringIncomeRule = {
      ...rule,
      id: uuid(),
      userId,
      createdAt: now,
      updatedAt: now,
    };
    this.rules.push(created);
    return structuredClone(created);
  }

  async findActiveByUser(userId: string): Promise<IRecurringIncomeRule[]> {
    return structuredClone(this.rules.filter((r) => r.userId === userId && r.isActive));
  }
}
