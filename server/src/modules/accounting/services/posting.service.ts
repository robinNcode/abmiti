import { AppError, NotFoundError } from '../../../shared/utils/errors';
import {
  IJournalRepository,
  ILedgerAccountRepository,
  IPeriodRepository,
} from '../../../shared/types/accounting.repositories';
import { JournalEntryAggregate, JournalLineDraft, normalizeEntryDate } from '../domain/journal-entry';
import { buildSeedChartOfAccounts } from '../domain/seed-accounts';
import { IJournalEntry, ILedgerAccount, SourceType } from '../domain/types';

export interface PostJournalInput {
  userId: string;
  entryDate: string | Date;
  description: string;
  sourceType: SourceType;
  sourceEventId?: string | null;
  transferGroupId?: string | null;
  idempotencyKey: string;
  createdBy: string;
  lines: JournalLineDraft[];
}

export class PostingService {
  constructor(
    private readonly accountRepo: ILedgerAccountRepository,
    private readonly journalRepo: IJournalRepository,
    private readonly periodRepo: IPeriodRepository,
  ) {}

  async ensureAccountsSeeded(userId: string): Promise<ILedgerAccount[]> {
    const existing = await this.accountRepo.findByUser(userId, true);
    if (existing.length > 0) return existing;
    return this.accountRepo.createMany(buildSeedChartOfAccounts(userId));
  }

  private async assertPeriodNotLocked(userId: string, entryDate: string): Promise<string | null> {
    const periods = await this.periodRepo.findCoveringDate(userId, entryDate);
    const locked = periods.find((p) => p.status === 'LOCKED');
    if (locked) {
      throw new AppError(
        `Period ${locked.label} (${locked.mode}) is LOCKED; cannot post or reverse on ${entryDate}`,
        409,
      );
    }
    return periods[0]?.id ?? null;
  }

  async post(input: PostJournalInput): Promise<{ entry: IJournalEntry; deduplicated: boolean }> {
    const entryDate = normalizeEntryDate(input.entryDate);
    const existing = await this.journalRepo.findByIdempotencyKey(input.userId, input.idempotencyKey);
    if (existing) {
      return { entry: existing, deduplicated: true };
    }

    const periodId = await this.assertPeriodNotLocked(input.userId, entryDate);

    // Validate all referenced accounts belong to user and are active
    const userAccounts = await this.accountRepo.findByUser(input.userId, false);
    const accountSet = new Set(userAccounts.map((a) => a.id));
    for (const line of input.lines) {
      if (!accountSet.has(line.accountId)) {
        throw new NotFoundError(`Ledger account (${line.accountId})`);
      }
    }

    const agg = JournalEntryAggregate.create({
      userId: input.userId,
      entryDate,
      description: input.description,
      sourceType: input.sourceType,
      sourceEventId: input.sourceEventId ?? null,
      transferGroupId: input.transferGroupId ?? null,
      idempotencyKey: input.idempotencyKey,
      periodId,
      createdBy: input.createdBy,
      lines: input.lines,
    });

    return this.journalRepo.postEntry(agg.entry);
  }

  async reverse(
    userId: string,
    entryId: string,
    reason: string,
    actorUserId: string,
    reversalDate?: string,
  ): Promise<IJournalEntry> {
    const original = await this.journalRepo.findById(userId, entryId);
    if (!original) throw new NotFoundError('Journal entry');

    const alreadyReversed = await this.journalRepo.findReversalOf(userId, entryId);
    if (alreadyReversed) {
      throw new AppError('Journal entry has already been reversed', 409);
    }

    const targetDate = normalizeEntryDate(reversalDate ?? original.entryDate);
    await this.assertPeriodNotLocked(userId, targetDate);

    const reversalAgg = JournalEntryAggregate.createReversal(
      original,
      reason,
      actorUserId,
      targetDate,
    );
    const { entry } = await this.journalRepo.postEntry(reversalAgg.entry);
    return entry;
  }

  async reclassify(
    userId: string,
    entryId: string,
    fromAccountId: string,
    toAccountId: string,
    reason: string,
    actorUserId: string,
  ): Promise<{ reversal: IJournalEntry; replacement: IJournalEntry }> {
    const original = await this.journalRepo.findById(userId, entryId);
    if (!original) throw new NotFoundError('Journal entry');

    const toAccount = await this.accountRepo.findById(userId, toAccountId);
    if (!toAccount || !toAccount.isActive) throw new NotFoundError('Target ledger account');

    const reversal = await this.reverse(userId, entryId, `Reclassify: ${reason}`, actorUserId);

    const newLines: JournalLineDraft[] = original.lines.map((l) => ({
      accountId: l.accountId === fromAccountId ? toAccountId : l.accountId,
      debitPaisa: l.debitPaisa,
      creditPaisa: l.creditPaisa,
      memo: l.memo,
    }));

    const { entry: replacement } = await this.post({
      userId,
      entryDate: original.entryDate,
      description: `${original.description} [${toAccount.name}]`,
      sourceType: original.sourceType,
      sourceEventId: original.sourceEventId,
      transferGroupId: original.transferGroupId,
      idempotencyKey: `reclassify:${original.id}:${toAccountId}`,
      createdBy: actorUserId,
      lines: newLines,
    });

    return { reversal, replacement };
  }
}
