import { v4 as uuid } from 'uuid';
import { getMySQLPool } from '../../database/mysql/connection';
import { Money } from '../../../modules/accounting/domain/money';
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

const parseJson = <T>(val: unknown, fallback: T): T => {
  if (val === null || val === undefined) return fallback;
  if (typeof val === 'string') {
    try { return JSON.parse(val) as T; } catch { return fallback; }
  }
  return val as T;
};

const toDateStr = (val: unknown): string => {
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  return String(val).slice(0, 10);
};

export class MySQLLedgerAccountRepository implements ILedgerAccountRepository {
  private get pool() { return getMySQLPool(); }

  private mapRow(row: any): ILedgerAccount {
    return {
      id: row.id,
      userId: row.user_id,
      code: row.code,
      name: row.name,
      type: row.type,
      parentId: row.parent_id ?? null,
      normalSide: row.normal_side,
      isSystem: Boolean(row.is_system),
      isActive: Boolean(row.is_active),
      currency: row.currency,
      meta: parseJson(row.meta, {}),
      createdAt: new Date(row.created_at),
      updatedAt: new Date(row.updated_at),
    };
  }

  async create(input: ICreateLedgerAccountInput): Promise<ILedgerAccount> {
    const id = uuid();
    const normalSide = input.normalSide ?? defaultNormalSide(input.type);
    await this.pool.execute(
      `INSERT INTO ledger_accounts
       (id, user_id, code, name, type, parent_id, normal_side, is_system, is_active, currency, meta)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id, input.userId, input.code, input.name, input.type,
        input.parentId ?? null, normalSide,
        input.isSystem ? 1 : 0, input.isActive === false ? 0 : 1,
        input.currency ?? 'BDT', JSON.stringify(input.meta ?? {}),
      ],
    );
    return (await this.findById(input.userId, id))!;
  }

  async createMany(inputs: ICreateLedgerAccountInput[]): Promise<ILedgerAccount[]> {
    const conn = await this.pool.getConnection();
    try {
      await conn.beginTransaction();
      const ids: string[] = [];
      for (const input of inputs) {
        const id = uuid();
        ids.push(id);
        const normalSide = input.normalSide ?? defaultNormalSide(input.type);
        await conn.execute(
          `INSERT INTO ledger_accounts
           (id, user_id, code, name, type, parent_id, normal_side, is_system, is_active, currency, meta)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            id, input.userId, input.code, input.name, input.type,
            input.parentId ?? null, normalSide,
            input.isSystem ? 1 : 0, input.isActive === false ? 0 : 1,
            input.currency ?? 'BDT', JSON.stringify(input.meta ?? {}),
          ],
        );
      }
      await conn.commit();
      if (inputs.length === 0) return [];
      return this.findByUser(inputs[0].userId, true);
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  }

  async findByUser(userId: string, includeInactive = false): Promise<ILedgerAccount[]> {
    const sql = includeInactive
      ? 'SELECT * FROM ledger_accounts WHERE user_id = ? ORDER BY code ASC'
      : 'SELECT * FROM ledger_accounts WHERE user_id = ? AND is_active = 1 ORDER BY code ASC';
    const [rows] = await this.pool.execute<any[]>(sql, [userId]);
    return rows.map((r) => this.mapRow(r));
  }

  async findById(userId: string, id: string): Promise<ILedgerAccount | null> {
    const [rows] = await this.pool.execute<any[]>(
      'SELECT * FROM ledger_accounts WHERE id = ? AND user_id = ? LIMIT 1',
      [id, userId],
    );
    return rows[0] ? this.mapRow(rows[0]) : null;
  }

  async findByCode(userId: string, code: string): Promise<ILedgerAccount | null> {
    const [rows] = await this.pool.execute<any[]>(
      'SELECT * FROM ledger_accounts WHERE user_id = ? AND code = ? LIMIT 1',
      [userId, code],
    );
    return rows[0] ? this.mapRow(rows[0]) : null;
  }

  async update(
    userId: string,
    id: string,
    data: Partial<Pick<ILedgerAccount, 'name' | 'parentId' | 'isActive' | 'meta'>>,
  ): Promise<ILedgerAccount | null> {
    const fields: string[] = [];
    const vals: any[] = [];
    if (data.name !== undefined) { fields.push('name = ?'); vals.push(data.name); }
    if (data.parentId !== undefined) { fields.push('parent_id = ?'); vals.push(data.parentId); }
    if (data.isActive !== undefined) { fields.push('is_active = ?'); vals.push(data.isActive ? 1 : 0); }
    if (data.meta !== undefined) { fields.push('meta = ?'); vals.push(JSON.stringify(data.meta)); }
    if (!fields.length) return this.findById(userId, id);
    vals.push(id, userId);
    await this.pool.execute(
      `UPDATE ledger_accounts SET ${fields.join(', ')} WHERE id = ? AND user_id = ?`,
      vals,
    );
    return this.findById(userId, id);
  }
}

export class MySQLJournalRepository implements IJournalRepository {
  private get pool() { return getMySQLPool(); }

  private mapLine(row: any): IJournalLine {
    return {
      id: row.id,
      entryId: row.entry_id,
      userId: row.user_id,
      accountId: row.account_id,
      entryDate: toDateStr(row.entry_date),
      debitPaisa: Money.fromStorage(row.debit).paisa,
      creditPaisa: Money.fromStorage(row.credit).paisa,
      memo: row.memo ?? '',
    };
  }

  private mapEntry(row: any, lines: IJournalLine[]): IJournalEntry {
    return {
      id: row.id,
      userId: row.user_id,
      entryDate: toDateStr(row.entry_date),
      postedAt: new Date(row.posted_at),
      description: row.description,
      status: row.status,
      sourceType: row.source_type,
      sourceEventId: row.source_event_id ?? null,
      reversesEntryId: row.reverses_entry_id ?? null,
      transferGroupId: row.transfer_group_id ?? null,
      idempotencyKey: row.idempotency_key,
      periodId: row.period_id ?? null,
      createdBy: row.created_by,
      lines,
    };
  }

  async postEntry(entry: IJournalEntry): Promise<{ entry: IJournalEntry; deduplicated: boolean }> {
    const conn = await this.pool.getConnection();
    try {
      await conn.beginTransaction();
      try {
        await conn.execute(
          `INSERT INTO journal_entries
           (id, user_id, entry_date, posted_at, description, status, source_type,
            source_event_id, reverses_entry_id, transfer_group_id, idempotency_key, period_id, created_by)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            entry.id, entry.userId, entry.entryDate, entry.postedAt, entry.description,
            entry.status, entry.sourceType, entry.sourceEventId, entry.reversesEntryId,
            entry.transferGroupId, entry.idempotencyKey, entry.periodId, entry.createdBy,
          ],
        );
      } catch (err: any) {
        if (err?.code === 'ER_DUP_ENTRY' && String(err?.message ?? '').includes('uq_journal_entries_user_idem')) {
          await conn.rollback();
          const existing = await this.findByIdempotencyKey(entry.userId, entry.idempotencyKey);
          if (existing) return { entry: existing, deduplicated: true };
        }
        throw err;
      }

      for (const line of entry.lines) {
        await conn.execute(
          `INSERT INTO journal_lines
           (id, entry_id, user_id, account_id, entry_date, debit, credit, memo)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            line.id, entry.id, entry.userId, line.accountId, entry.entryDate,
            Money.fromPaisa(line.debitPaisa).toDecimalString(),
            Money.fromPaisa(line.creditPaisa).toDecimalString(),
            line.memo,
          ],
        );
      }
      await conn.commit();
      return { entry, deduplicated: false };
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  }

  async findById(userId: string, id: string): Promise<IJournalEntry | null> {
    const [rows] = await this.pool.execute<any[]>(
      'SELECT * FROM journal_entries WHERE id = ? AND user_id = ? LIMIT 1',
      [id, userId],
    );
    if (!rows[0]) return null;
    const [lineRows] = await this.pool.execute<any[]>(
      'SELECT * FROM journal_lines WHERE entry_id = ? AND user_id = ?',
      [id, userId],
    );
    return this.mapEntry(rows[0], lineRows.map((l) => this.mapLine(l)));
  }

  async findByIdempotencyKey(userId: string, key: string): Promise<IJournalEntry | null> {
    const [rows] = await this.pool.execute<any[]>(
      'SELECT * FROM journal_entries WHERE user_id = ? AND idempotency_key = ? LIMIT 1',
      [userId, key],
    );
    if (!rows[0]) return null;
    return this.findById(userId, rows[0].id);
  }

  async findReversalOf(userId: string, originalEntryId: string): Promise<IJournalEntry | null> {
    const [rows] = await this.pool.execute<any[]>(
      'SELECT * FROM journal_entries WHERE user_id = ? AND reverses_entry_id = ? LIMIT 1',
      [userId, originalEntryId],
    );
    if (!rows[0]) return null;
    return this.findById(userId, rows[0].id);
  }

  async findEntries(
    userId: string,
    filters: IJournalEntryFilters,
  ): Promise<{ data: IJournalEntry[]; total: number }> {
    const conds = ['je.user_id = ?'];
    const params: any[] = [userId];
    if (filters.startDate) { conds.push('je.entry_date >= ?'); params.push(filters.startDate); }
    if (filters.endDate) { conds.push('je.entry_date <= ?'); params.push(filters.endDate); }
    if (filters.status) { conds.push('je.status = ?'); params.push(filters.status); }
    if (filters.sourceType) { conds.push('je.source_type = ?'); params.push(filters.sourceType); }
    if (filters.accountId) {
      conds.push('EXISTS (SELECT 1 FROM journal_lines jl WHERE jl.entry_id = je.id AND jl.account_id = ?)');
      params.push(filters.accountId);
    }
    const where = conds.join(' AND ');
    const page = Math.max(1, filters.page ?? 1);
    const limit = Math.min(200, Math.max(1, filters.limit ?? 50));
    const offset = (page - 1) * limit;

    const [countRows] = await this.pool.execute<any[]>(
      `SELECT COUNT(*) AS total FROM journal_entries je WHERE ${where}`,
      params,
    );
    const total = Number(countRows[0]?.total ?? 0);
    if (total === 0) return { data: [], total: 0 };

    const [rows] = await this.pool.execute<any[]>(
      `SELECT je.* FROM journal_entries je WHERE ${where}
       ORDER BY je.entry_date ASC, je.posted_at ASC, je.id ASC
       LIMIT ${limit} OFFSET ${offset}`,
      params,
    );
    const entryIds = rows.map((r) => r.id);
    const placeholders = entryIds.map(() => '?').join(',');
    const [lineRows] = await this.pool.execute<any[]>(
      `SELECT * FROM journal_lines WHERE entry_id IN (${placeholders})`,
      entryIds,
    );
    const linesByEntry = new Map<string, IJournalLine[]>();
    for (const lr of lineRows) {
      const line = this.mapLine(lr);
      const list = linesByEntry.get(line.entryId) ?? [];
      list.push(line);
      linesByEntry.set(line.entryId, list);
    }
    return {
      data: rows.map((r) => this.mapEntry(r, linesByEntry.get(r.id) ?? [])),
      total,
    };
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
    const conds = ['jl.user_id = ?'];
    const params: any[] = [userId];
    if (filters.startDate) { conds.push('jl.entry_date >= ?'); params.push(filters.startDate); }
    if (filters.endDate) { conds.push('jl.entry_date <= ?'); params.push(filters.endDate); }
    if (filters.accountId) { conds.push('jl.account_id = ?'); params.push(filters.accountId); }
    if (filters.status) { conds.push('je.status = ?'); params.push(filters.status); }
    const [rows] = await this.pool.execute<any[]>(
      `SELECT jl.* FROM journal_lines jl
       JOIN journal_entries je ON jl.entry_id = je.id
       WHERE ${conds.join(' AND ')}
       ORDER BY jl.entry_date ASC, je.posted_at ASC, jl.id ASC`,
      params,
    );
    return rows.map((r) => this.mapLine(r));
  }

  async getAccountTotalsAsOf(
    userId: string,
    asOfDate: string,
    inclusive = true,
  ): Promise<Map<string, { debitPaisa: number; creditPaisa: number }>> {
    const op = inclusive ? '<=' : '<';
    const [rows] = await this.pool.execute<any[]>(
      `SELECT jl.account_id,
              COALESCE(SUM(jl.debit), 0) AS total_debit,
              COALESCE(SUM(jl.credit), 0) AS total_credit
       FROM journal_lines jl
       JOIN journal_entries je ON jl.entry_id = je.id
       WHERE jl.user_id = ? AND je.status = 'POSTED' AND jl.entry_date ${op} ?
       GROUP BY jl.account_id`,
      [userId, asOfDate],
    );
    const map = new Map<string, { debitPaisa: number; creditPaisa: number }>();
    for (const r of rows) {
      map.set(r.account_id, {
        debitPaisa: Money.fromStorage(r.total_debit).paisa,
        creditPaisa: Money.fromStorage(r.total_credit).paisa,
      });
    }
    return map;
  }
}

export class MySQLSourceEventRepository implements ISourceEventRepository {
  private get pool() { return getMySQLPool(); }

  private mapRow(row: any): ISourceEvent {
    return {
      id: row.id,
      userId: row.user_id,
      channel: row.channel,
      sender: row.sender,
      rawPayload: row.raw_payload,
      payloadHash: row.payload_hash,
      parsedJson: parseJson<ParsedEvent | null>(row.parsed_json, null),
      parseStatus: row.parse_status,
      confidence: row.confidence,
      linkedEntryIds: parseJson<string[]>(row.linked_entry_ids, []),
      eventTimestamp: new Date(row.event_timestamp),
      createdAt: new Date(row.created_at),
    };
  }

  async createOrGetByHash(
    event: Omit<ISourceEvent, 'id' | 'createdAt'>,
  ): Promise<{ event: ISourceEvent; deduplicated: boolean }> {
    const id = uuid();
    try {
      await this.pool.execute(
        `INSERT INTO source_events
         (id, user_id, channel, sender, raw_payload, payload_hash, parsed_json,
          parse_status, confidence, linked_entry_ids, event_timestamp)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id, event.userId, event.channel, event.sender, event.rawPayload,
          event.payloadHash, event.parsedJson ? JSON.stringify(event.parsedJson) : null,
          event.parseStatus, event.confidence, JSON.stringify(event.linkedEntryIds),
          event.eventTimestamp,
        ],
      );
      return { event: (await this.findById(event.userId, id))!, deduplicated: false };
    } catch (err: any) {
      if (err?.code === 'ER_DUP_ENTRY') {
        const [rows] = await this.pool.execute<any[]>(
          'SELECT * FROM source_events WHERE user_id = ? AND payload_hash = ? LIMIT 1',
          [event.userId, event.payloadHash],
        );
        if (rows[0]) return { event: this.mapRow(rows[0]), deduplicated: true };
      }
      throw err;
    }
  }

  async findById(userId: string, id: string): Promise<ISourceEvent | null> {
    const [rows] = await this.pool.execute<any[]>(
      'SELECT * FROM source_events WHERE id = ? AND user_id = ? LIMIT 1',
      [id, userId],
    );
    return rows[0] ? this.mapRow(rows[0]) : null;
  }

  async findByStatus(userId: string, status: ParseStatus): Promise<ISourceEvent[]> {
    const [rows] = await this.pool.execute<any[]>(
      'SELECT * FROM source_events WHERE user_id = ? AND parse_status = ? ORDER BY event_timestamp DESC',
      [userId, status],
    );
    return rows.map((r) => this.mapRow(r));
  }

  async findByUserInRange(userId: string, startDate: Date, endDate: Date): Promise<ISourceEvent[]> {
    const [rows] = await this.pool.execute<any[]>(
      'SELECT * FROM source_events WHERE user_id = ? AND event_timestamp >= ? AND event_timestamp <= ? ORDER BY event_timestamp ASC',
      [userId, startDate, endDate],
    );
    return rows.map((r) => this.mapRow(r));
  }

  async updateParseOutcome(
    userId: string,
    id: string,
    update: { parseStatus: ParseStatus; linkedEntryIds?: string[]; parsedJson?: ParsedEvent | null },
  ): Promise<ISourceEvent | null> {
    const fields = ['parse_status = ?'];
    const vals: any[] = [update.parseStatus];
    if (update.linkedEntryIds !== undefined) {
      fields.push('linked_entry_ids = ?');
      vals.push(JSON.stringify(update.linkedEntryIds));
    }
    if (update.parsedJson !== undefined) {
      fields.push('parsed_json = ?');
      vals.push(update.parsedJson ? JSON.stringify(update.parsedJson) : null);
    }
    vals.push(id, userId);
    await this.pool.execute(
      `UPDATE source_events SET ${fields.join(', ')} WHERE id = ? AND user_id = ?`,
      vals,
    );
    return this.findById(userId, id);
  }
}

export class MySQLPeriodRepository implements IPeriodRepository {
  private get pool() { return getMySQLPool(); }

  private mapRow(row: any): IPeriod {
    return {
      id: row.id,
      userId: row.user_id,
      mode: row.mode,
      label: row.label,
      startDate: toDateStr(row.start_date),
      endDate: toDateStr(row.end_date),
      status: row.status,
      salaryEntryId: row.salary_entry_id ?? null,
      createdAt: new Date(row.created_at),
    };
  }

  async upsertPeriod(input: Omit<IPeriod, 'id' | 'createdAt'>): Promise<IPeriod> {
    const id = uuid();
    await this.pool.execute(
      `INSERT INTO periods (id, user_id, mode, label, start_date, end_date, status, salary_entry_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE start_date = VALUES(start_date), end_date = VALUES(end_date), salary_entry_id = VALUES(salary_entry_id)`,
      [id, input.userId, input.mode, input.label, input.startDate, input.endDate, input.status, input.salaryEntryId],
    );
    const [rows] = await this.pool.execute<any[]>(
      'SELECT * FROM periods WHERE user_id = ? AND mode = ? AND label = ? LIMIT 1',
      [input.userId, input.mode, input.label],
    );
    return this.mapRow(rows[0]);
  }

  async findById(userId: string, id: string): Promise<IPeriod | null> {
    const [rows] = await this.pool.execute<any[]>(
      'SELECT * FROM periods WHERE id = ? AND user_id = ? LIMIT 1',
      [id, userId],
    );
    return rows[0] ? this.mapRow(rows[0]) : null;
  }

  async findCoveringDate(userId: string, date: string, mode?: PeriodMode): Promise<IPeriod[]> {
    const sql = mode
      ? 'SELECT * FROM periods WHERE user_id = ? AND mode = ? AND start_date <= ? AND end_date >= ?'
      : 'SELECT * FROM periods WHERE user_id = ? AND start_date <= ? AND end_date >= ?';
    const params = mode ? [userId, mode, date, date] : [userId, date, date];
    const [rows] = await this.pool.execute<any[]>(sql, params);
    return rows.map((r) => this.mapRow(r));
  }

  async findByUser(userId: string, mode?: PeriodMode): Promise<IPeriod[]> {
    const sql = mode
      ? 'SELECT * FROM periods WHERE user_id = ? AND mode = ? ORDER BY start_date DESC'
      : 'SELECT * FROM periods WHERE user_id = ? ORDER BY start_date DESC';
    const params = mode ? [userId, mode] : [userId];
    const [rows] = await this.pool.execute<any[]>(sql, params);
    return rows.map((r) => this.mapRow(r));
  }

  async setStatus(userId: string, id: string, status: PeriodStatus): Promise<IPeriod | null> {
    await this.pool.execute(
      'UPDATE periods SET status = ? WHERE id = ? AND user_id = ?',
      [status, id, userId],
    );
    return this.findById(userId, id);
  }
}

export class MySQLRecurringIncomeRuleRepository implements IRecurringIncomeRuleRepository {
  private get pool() { return getMySQLPool(); }

  private mapRow(row: any): IRecurringIncomeRule {
    return {
      id: row.id,
      userId: row.user_id,
      accountId: row.account_id,
      incomeAccountId: row.income_account_id,
      label: row.label,
      expectedAmountPaisa: row.expected_amount !== null ? Money.fromStorage(row.expected_amount).paisa : null,
      tolerancePct: Number(row.tolerance_pct),
      windowStartDay: Number(row.window_start_day),
      windowEndDay: Number(row.window_end_day),
      detectionMode: row.detection_mode,
      isActive: Boolean(row.is_active),
      createdAt: new Date(row.created_at),
      updatedAt: new Date(row.updated_at),
    };
  }

  async upsert(
    userId: string,
    rule: Omit<IRecurringIncomeRule, 'id' | 'userId' | 'createdAt' | 'updatedAt'>,
  ): Promise<IRecurringIncomeRule> {
    const [existing] = await this.pool.execute<any[]>(
      'SELECT id FROM recurring_income_rules WHERE user_id = ? AND label = ? LIMIT 1',
      [userId, rule.label],
    );
    const expStr = rule.expectedAmountPaisa !== null ? Money.fromPaisa(rule.expectedAmountPaisa).toDecimalString() : null;
    if (existing[0]) {
      await this.pool.execute(
        `UPDATE recurring_income_rules
         SET account_id = ?, income_account_id = ?, expected_amount = ?, tolerance_pct = ?,
             window_start_day = ?, window_end_day = ?, detection_mode = ?, is_active = ?
         WHERE id = ? AND user_id = ?`,
        [
          rule.accountId, rule.incomeAccountId, expStr, rule.tolerancePct,
          rule.windowStartDay, rule.windowEndDay, rule.detectionMode, rule.isActive ? 1 : 0,
          existing[0].id, userId,
        ],
      );
      const [rows] = await this.pool.execute<any[]>('SELECT * FROM recurring_income_rules WHERE id = ?', [existing[0].id]);
      return this.mapRow(rows[0]);
    }
    const id = uuid();
    await this.pool.execute(
      `INSERT INTO recurring_income_rules
       (id, user_id, account_id, income_account_id, label, expected_amount, tolerance_pct,
        window_start_day, window_end_day, detection_mode, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id, userId, rule.accountId, rule.incomeAccountId, rule.label, expStr,
        rule.tolerancePct, rule.windowStartDay, rule.windowEndDay, rule.detectionMode,
        rule.isActive ? 1 : 0,
      ],
    );
    const [rows] = await this.pool.execute<any[]>('SELECT * FROM recurring_income_rules WHERE id = ?', [id]);
    return this.mapRow(rows[0]);
  }

  async findActiveByUser(userId: string): Promise<IRecurringIncomeRule[]> {
    const [rows] = await this.pool.execute<any[]>(
      'SELECT * FROM recurring_income_rules WHERE user_id = ? AND is_active = 1',
      [userId],
    );
    return rows.map((r) => this.mapRow(r));
  }
}
