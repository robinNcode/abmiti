import mongoose, { Types } from 'mongoose';
import { v4 as uuid } from 'uuid';
import {
  JournalEntryModel,
  JournalLineModel,
  LedgerAccountModel,
  PeriodModel,
  RecurringIncomeRuleModel,
  SourceEventModel,
} from '../../../modules/accounting/accounting.models';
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

const toDecimal128 = (paisa: number) =>
  Types.Decimal128.fromString(Money.fromPaisa(paisa).toDecimalString());

export class MongoLedgerAccountRepository implements ILedgerAccountRepository {
  private mapDoc(doc: any): ILedgerAccount {
    return {
      id: doc._id,
      userId: doc.userId,
      code: doc.code,
      name: doc.name,
      type: doc.type,
      parentId: doc.parentId ?? null,
      normalSide: doc.normalSide,
      isSystem: Boolean(doc.isSystem),
      isActive: Boolean(doc.isActive),
      currency: doc.currency ?? 'BDT',
      meta: doc.meta ?? {},
      createdAt: doc.createdAt ?? new Date(),
      updatedAt: doc.updatedAt ?? new Date(),
    };
  }

  async create(input: ICreateLedgerAccountInput): Promise<ILedgerAccount> {
    const id = uuid();
    const doc = await LedgerAccountModel.create({
      _id: id,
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
    });
    return this.mapDoc(doc.toObject());
  }

  async createMany(inputs: ICreateLedgerAccountInput[]): Promise<ILedgerAccount[]> {
    if (inputs.length === 0) return [];
    const docs = await LedgerAccountModel.insertMany(
      inputs.map((input) => ({
        _id: uuid(),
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
      })),
    );
    return docs.map((d) => this.mapDoc(d.toObject()));
  }

  async findByUser(userId: string, includeInactive = false): Promise<ILedgerAccount[]> {
    const filter: any = { userId };
    if (!includeInactive) filter.isActive = true;
    const docs = await LedgerAccountModel.find(filter).sort({ code: 1 }).lean();
    return docs.map((d) => this.mapDoc(d));
  }

  async findById(userId: string, id: string): Promise<ILedgerAccount | null> {
    const doc = await LedgerAccountModel.findOne({ _id: id, userId }).lean();
    return doc ? this.mapDoc(doc) : null;
  }

  async findByCode(userId: string, code: string): Promise<ILedgerAccount | null> {
    const doc = await LedgerAccountModel.findOne({ userId, code }).lean();
    return doc ? this.mapDoc(doc) : null;
  }

  async update(
    userId: string,
    id: string,
    data: Partial<Pick<ILedgerAccount, 'name' | 'parentId' | 'isActive' | 'meta'>>,
  ): Promise<ILedgerAccount | null> {
    const doc = await LedgerAccountModel.findOneAndUpdate(
      { _id: id, userId },
      { $set: data },
      { new: true },
    ).lean();
    return doc ? this.mapDoc(doc) : null;
  }
}

export class MongoJournalRepository implements IJournalRepository {
  private mapLine(doc: any): IJournalLine {
    return {
      id: doc._id,
      entryId: doc.entryId,
      userId: doc.userId,
      accountId: doc.accountId,
      entryDate: doc.entryDate,
      debitPaisa: Money.fromStorage(doc.debit).paisa,
      creditPaisa: Money.fromStorage(doc.credit).paisa,
      memo: doc.memo ?? '',
    };
  }

  private mapEntry(doc: any, lines: IJournalLine[]): IJournalEntry {
    return {
      id: doc._id,
      userId: doc.userId,
      entryDate: doc.entryDate,
      postedAt: new Date(doc.postedAt),
      description: doc.description,
      status: doc.status,
      sourceType: doc.sourceType,
      sourceEventId: doc.sourceEventId ?? null,
      reversesEntryId: doc.reversesEntryId ?? null,
      transferGroupId: doc.transferGroupId ?? null,
      idempotencyKey: doc.idempotencyKey,
      periodId: doc.periodId ?? null,
      createdBy: doc.createdBy,
      lines,
    };
  }

  private async isReplicaSet(): Promise<boolean> {
    try {
      const admin = mongoose.connection.db?.admin();
      if (!admin) return false;
      const status = await admin.command({ hello: 1 });
      return Boolean(status.setName);
    } catch {
      return false;
    }
  }

  async postEntry(entry: IJournalEntry): Promise<{ entry: IJournalEntry; deduplicated: boolean }> {
    const useTx = await this.isReplicaSet();

    const insertDocs = async (session?: mongoose.ClientSession) => {
      await JournalEntryModel.create(
        [
          {
            _id: entry.id,
            userId: entry.userId,
            entryDate: entry.entryDate,
            postedAt: entry.postedAt,
            description: entry.description,
            status: entry.status,
            sourceType: entry.sourceType,
            sourceEventId: entry.sourceEventId,
            reversesEntryId: entry.reversesEntryId,
            transferGroupId: entry.transferGroupId,
            idempotencyKey: entry.idempotencyKey,
            periodId: entry.periodId,
            createdBy: entry.createdBy,
          },
        ],
        session ? { session } : {},
      );

      await JournalLineModel.insertMany(
        entry.lines.map((l) => ({
          _id: l.id,
          entryId: entry.id,
          userId: entry.userId,
          accountId: l.accountId,
          entryDate: entry.entryDate,
          debit: toDecimal128(l.debitPaisa),
          credit: toDecimal128(l.creditPaisa),
          memo: l.memo,
        })),
        session ? { session } : {},
      );
    };

    try {
      if (useTx) {
        const session = await mongoose.startSession();
        try {
          await session.withTransaction(async () => {
            await insertDocs(session);
          });
        } finally {
          await session.endSession();
        }
      } else {
        // Standalone Mongo fallback (ADR-003): compensating cleanup if lines fail
        await insertDocs();
      }
      return { entry, deduplicated: false };
    } catch (err: any) {
      if (err?.code === 11000) {
        const existing = await this.findByIdempotencyKey(entry.userId, entry.idempotencyKey);
        if (existing) return { entry: existing, deduplicated: true };
      }
      if (!useTx) {
        await JournalLineModel.deleteMany({ entryId: entry.id }).catch(() => undefined);
        await JournalEntryModel.deleteOne({ _id: entry.id }).catch(() => undefined);
      }
      throw err;
    }
  }

  async findById(userId: string, id: string): Promise<IJournalEntry | null> {
    const doc = await JournalEntryModel.findOne({ _id: id, userId }).lean();
    if (!doc) return null;
    const lineDocs = await JournalLineModel.find({ entryId: id, userId }).lean();
    return this.mapEntry(doc, lineDocs.map((l) => this.mapLine(l)));
  }

  async findByIdempotencyKey(userId: string, key: string): Promise<IJournalEntry | null> {
    const doc = await JournalEntryModel.findOne({ userId, idempotencyKey: key }).lean();
    if (!doc) return null;
    return this.findById(userId, doc._id);
  }

  async findReversalOf(userId: string, originalEntryId: string): Promise<IJournalEntry | null> {
    const doc = await JournalEntryModel.findOne({ userId, reversesEntryId: originalEntryId }).lean();
    if (!doc) return null;
    return this.findById(userId, doc._id);
  }

  async findEntries(
    userId: string,
    filters: IJournalEntryFilters,
  ): Promise<{ data: IJournalEntry[]; total: number }> {
    const query: any = { userId };
    if (filters.startDate || filters.endDate) {
      query.entryDate = {};
      if (filters.startDate) query.entryDate.$gte = filters.startDate;
      if (filters.endDate) query.entryDate.$lte = filters.endDate;
    }
    if (filters.status) query.status = filters.status;
    if (filters.sourceType) query.sourceType = filters.sourceType;

    if (filters.accountId) {
      const lineEntryIds = await JournalLineModel.distinct('entryId', {
        userId,
        accountId: filters.accountId,
      });
      query._id = { $in: lineEntryIds };
    }

    const page = Math.max(1, filters.page ?? 1);
    const limit = Math.min(200, Math.max(1, filters.limit ?? 50));
    const [total, docs] = await Promise.all([
      JournalEntryModel.countDocuments(query),
      JournalEntryModel.find(query)
        .sort({ entryDate: 1, postedAt: 1, _id: 1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
    ]);

    if (docs.length === 0) return { data: [], total };
    const entryIds = docs.map((d) => d._id);
    const lineDocs = await JournalLineModel.find({ entryId: { $in: entryIds } }).lean();
    const linesByEntry = new Map<string, IJournalLine[]>();
    for (const ld of lineDocs) {
      const line = this.mapLine(ld);
      const list = linesByEntry.get(line.entryId) ?? [];
      list.push(line);
      linesByEntry.set(line.entryId, list);
    }
    return {
      data: docs.map((d) => this.mapEntry(d, linesByEntry.get(d._id) ?? [])),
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
    const query: any = { userId };
    if (filters.startDate || filters.endDate) {
      query.entryDate = {};
      if (filters.startDate) query.entryDate.$gte = filters.startDate;
      if (filters.endDate) query.entryDate.$lte = filters.endDate;
    }
    if (filters.accountId) query.accountId = filters.accountId;

    if (filters.status) {
      const entryIds = await JournalEntryModel.distinct('_id', { userId, status: filters.status });
      query.entryId = { $in: entryIds };
    }

    const docs = await JournalLineModel.find(query).sort({ entryDate: 1, _id: 1 }).lean();
    return docs.map((d) => this.mapLine(d));
  }

  async getAccountTotalsAsOf(
    userId: string,
    asOfDate: string,
    inclusive = true,
  ): Promise<Map<string, { debitPaisa: number; creditPaisa: number }>> {
    const postedIds = await JournalEntryModel.distinct('_id', { userId, status: 'POSTED' });
    const dateCond = inclusive ? { $lte: asOfDate } : { $lt: asOfDate };
    const rows = await JournalLineModel.aggregate([
      { $match: { userId, entryId: { $in: postedIds }, entryDate: dateCond } },
      {
        $group: {
          _id: '$accountId',
          totalDebit: { $sum: '$debit' },
          totalCredit: { $sum: '$credit' },
        },
      },
    ]);
    const map = new Map<string, { debitPaisa: number; creditPaisa: number }>();
    for (const r of rows) {
      map.set(r._id, {
        debitPaisa: Money.fromStorage(r.totalDebit).paisa,
        creditPaisa: Money.fromStorage(r.totalCredit).paisa,
      });
    }
    return map;
  }
}

export class MongoSourceEventRepository implements ISourceEventRepository {
  private mapDoc(doc: any): ISourceEvent {
    return {
      id: doc._id,
      userId: doc.userId,
      channel: doc.channel,
      sender: doc.sender,
      rawPayload: doc.rawPayload,
      payloadHash: doc.payloadHash,
      parsedJson: doc.parsedJson ?? null,
      parseStatus: doc.parseStatus,
      confidence: doc.confidence,
      linkedEntryIds: doc.linkedEntryIds ?? [],
      eventTimestamp: new Date(doc.eventTimestamp),
      createdAt: doc.createdAt ?? new Date(),
    };
  }

  async createOrGetByHash(
    event: Omit<ISourceEvent, 'id' | 'createdAt'>,
  ): Promise<{ event: ISourceEvent; deduplicated: boolean }> {
    try {
      const doc = await SourceEventModel.create({ _id: uuid(), ...event });
      return { event: this.mapDoc(doc.toObject()), deduplicated: false };
    } catch (err: any) {
      if (err?.code === 11000) {
        const existing = await SourceEventModel.findOne({
          userId: event.userId,
          payloadHash: event.payloadHash,
        }).lean();
        if (existing) return { event: this.mapDoc(existing), deduplicated: true };
      }
      throw err;
    }
  }

  async findById(userId: string, id: string): Promise<ISourceEvent | null> {
    const doc = await SourceEventModel.findOne({ _id: id, userId }).lean();
    return doc ? this.mapDoc(doc) : null;
  }

  async findByStatus(userId: string, status: ParseStatus): Promise<ISourceEvent[]> {
    const docs = await SourceEventModel.find({ userId, parseStatus: status })
      .sort({ eventTimestamp: -1 })
      .lean();
    return docs.map((d) => this.mapDoc(d));
  }

  async findByUserInRange(userId: string, startDate: Date, endDate: Date): Promise<ISourceEvent[]> {
    const docs = await SourceEventModel.find({
      userId,
      eventTimestamp: { $gte: startDate, $lte: endDate },
    })
      .sort({ eventTimestamp: 1 })
      .lean();
    return docs.map((d) => this.mapDoc(d));
  }

  async updateParseOutcome(
    userId: string,
    id: string,
    update: { parseStatus: ParseStatus; linkedEntryIds?: string[]; parsedJson?: ParsedEvent | null },
  ): Promise<ISourceEvent | null> {
    const doc = await SourceEventModel.findOneAndUpdate(
      { _id: id, userId },
      { $set: update },
      { new: true },
    ).lean();
    return doc ? this.mapDoc(doc) : null;
  }
}

export class MongoPeriodRepository implements IPeriodRepository {
  private mapDoc(doc: any): IPeriod {
    return {
      id: doc._id,
      userId: doc.userId,
      mode: doc.mode,
      label: doc.label,
      startDate: doc.startDate,
      endDate: doc.endDate,
      status: doc.status,
      salaryEntryId: doc.salaryEntryId ?? null,
      createdAt: doc.createdAt ?? new Date(),
    };
  }

  async upsertPeriod(input: Omit<IPeriod, 'id' | 'createdAt'>): Promise<IPeriod> {
    const doc = await PeriodModel.findOneAndUpdate(
      { userId: input.userId, mode: input.mode, label: input.label },
      {
        $set: {
          startDate: input.startDate,
          endDate: input.endDate,
          salaryEntryId: input.salaryEntryId,
        },
        $setOnInsert: { _id: uuid(), status: input.status },
      },
      { upsert: true, new: true },
    ).lean();
    return this.mapDoc(doc);
  }

  async findById(userId: string, id: string): Promise<IPeriod | null> {
    const doc = await PeriodModel.findOne({ _id: id, userId }).lean();
    return doc ? this.mapDoc(doc) : null;
  }

  async findCoveringDate(userId: string, date: string, mode?: PeriodMode): Promise<IPeriod[]> {
    const q: any = { userId, startDate: { $lte: date }, endDate: { $gte: date } };
    if (mode) q.mode = mode;
    const docs = await PeriodModel.find(q).lean();
    return docs.map((d) => this.mapDoc(d));
  }

  async findByUser(userId: string, mode?: PeriodMode): Promise<IPeriod[]> {
    const q: any = { userId };
    if (mode) q.mode = mode;
    const docs = await PeriodModel.find(q).sort({ startDate: -1 }).lean();
    return docs.map((d) => this.mapDoc(d));
  }

  async setStatus(userId: string, id: string, status: PeriodStatus): Promise<IPeriod | null> {
    const doc = await PeriodModel.findOneAndUpdate(
      { _id: id, userId },
      { $set: { status } },
      { new: true },
    ).lean();
    return doc ? this.mapDoc(doc) : null;
  }
}

export class MongoRecurringIncomeRuleRepository implements IRecurringIncomeRuleRepository {
  private mapDoc(doc: any): IRecurringIncomeRule {
    return {
      id: doc._id,
      userId: doc.userId,
      accountId: doc.accountId,
      incomeAccountId: doc.incomeAccountId,
      label: doc.label,
      expectedAmountPaisa: doc.expectedAmount ? Money.fromStorage(doc.expectedAmount).paisa : null,
      tolerancePct: doc.tolerancePct,
      windowStartDay: doc.windowStartDay,
      windowEndDay: doc.windowEndDay,
      detectionMode: doc.detectionMode,
      isActive: Boolean(doc.isActive),
      createdAt: doc.createdAt ?? new Date(),
      updatedAt: doc.updatedAt ?? new Date(),
    };
  }

  async upsert(
    userId: string,
    rule: Omit<IRecurringIncomeRule, 'id' | 'userId' | 'createdAt' | 'updatedAt'>,
  ): Promise<IRecurringIncomeRule> {
    const doc = await RecurringIncomeRuleModel.findOneAndUpdate(
      { userId, label: rule.label },
      {
        $set: {
          accountId: rule.accountId,
          incomeAccountId: rule.incomeAccountId,
          expectedAmount:
            rule.expectedAmountPaisa !== null ? toDecimal128(rule.expectedAmountPaisa) : null,
          tolerancePct: rule.tolerancePct,
          windowStartDay: rule.windowStartDay,
          windowEndDay: rule.windowEndDay,
          detectionMode: rule.detectionMode,
          isActive: rule.isActive,
        },
        $setOnInsert: { _id: uuid(), userId },
      },
      { upsert: true, new: true },
    ).lean();
    return this.mapDoc(doc);
  }

  async findActiveByUser(userId: string): Promise<IRecurringIncomeRule[]> {
    const docs = await RecurringIncomeRuleModel.find({ userId, isActive: true }).lean();
    return docs.map((d) => this.mapDoc(d));
  }
}
