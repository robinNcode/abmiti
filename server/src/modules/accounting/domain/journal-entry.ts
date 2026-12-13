import { v4 as uuid } from 'uuid';
import { Money } from './money';
import { IJournalEntry, IJournalLine, JournalEntryStatus, SourceType } from './types';

export interface JournalLineDraft {
  accountId: string;
  debitPaisa: number;
  creditPaisa: number;
  memo?: string;
}

export interface CreateJournalEntryProps {
  id?: string;
  userId: string;
  entryDate: string; // YYYY-MM-DD
  postedAt?: Date;
  description: string;
  status?: JournalEntryStatus;
  sourceType: SourceType;
  sourceEventId?: string | null;
  reversesEntryId?: string | null;
  transferGroupId?: string | null;
  idempotencyKey: string;
  periodId?: string | null;
  createdBy: string;
  lines: JournalLineDraft[];
}

export class DomainInvariantError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DomainInvariantError';
  }
}

export function normalizeEntryDate(date: string | Date): string {
  if (date instanceof Date) {
    if (Number.isNaN(date.getTime())) {
      throw new DomainInvariantError('Invalid entryDate');
    }
    return date.toISOString().slice(0, 10);
  }
  const trimmed = date.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const parsed = new Date(trimmed);
    if (Number.isNaN(parsed.getTime())) {
      throw new DomainInvariantError(`Invalid entryDate format: "${date}"`);
    }
    return parsed.toISOString().slice(0, 10);
  }
  return trimmed;
}

export class JournalEntryAggregate {
  readonly entry: IJournalEntry;

  private constructor(entry: IJournalEntry) {
    this.entry = entry;
  }

  static create(props: CreateJournalEntryProps): JournalEntryAggregate {
    if (!props.userId?.trim()) {
      throw new DomainInvariantError('userId is required');
    }
    if (!props.idempotencyKey?.trim()) {
      throw new DomainInvariantError('idempotencyKey is required');
    }
    if (!props.description?.trim()) {
      throw new DomainInvariantError('description is required');
    }
    if (!Array.isArray(props.lines) || props.lines.length < 2) {
      throw new DomainInvariantError('A journal entry must have at least 2 lines');
    }

    const entryId = props.id ?? uuid();
    const entryDate = normalizeEntryDate(props.entryDate);
    let totalDebit = 0;
    let totalCredit = 0;

    const lines: IJournalLine[] = props.lines.map((line, index) => {
      if (!line.accountId?.trim()) {
        throw new DomainInvariantError(`Line ${index + 1}: accountId is required`);
      }
      if (!Number.isSafeInteger(line.debitPaisa) || !Number.isSafeInteger(line.creditPaisa)) {
        throw new DomainInvariantError(`Line ${index + 1}: debitPaisa and creditPaisa must be safe integers`);
      }
      if (line.debitPaisa < 0 || line.creditPaisa < 0) {
        throw new DomainInvariantError(`Line ${index + 1}: amounts cannot be negative`);
      }
      const hasDebit = line.debitPaisa > 0;
      const hasCredit = line.creditPaisa > 0;
      if (hasDebit === hasCredit) {
        throw new DomainInvariantError(
          `Line ${index + 1}: exactly one of debit or credit must be > 0 (got debit=${line.debitPaisa}, credit=${line.creditPaisa})`,
        );
      }
      totalDebit += line.debitPaisa;
      totalCredit += line.creditPaisa;

      return {
        id: uuid(),
        entryId,
        userId: props.userId,
        accountId: line.accountId,
        entryDate,
        debitPaisa: line.debitPaisa,
        creditPaisa: line.creditPaisa,
        memo: line.memo?.trim() ?? '',
      };
    });

    if (!Money.fromPaisa(totalDebit).equals(Money.fromPaisa(totalCredit))) {
      throw new DomainInvariantError(
        `Unbalanced journal entry: totalDebit=${totalDebit} != totalCredit=${totalCredit}`,
      );
    }

    return new JournalEntryAggregate({
      id: entryId,
      userId: props.userId,
      entryDate,
      postedAt: props.postedAt ?? new Date(),
      description: props.description.trim(),
      status: props.status ?? 'POSTED',
      sourceType: props.sourceType,
      sourceEventId: props.sourceEventId ?? null,
      reversesEntryId: props.reversesEntryId ?? null,
      transferGroupId: props.transferGroupId ?? null,
      idempotencyKey: props.idempotencyKey.trim(),
      periodId: props.periodId ?? null,
      createdBy: props.createdBy,
      lines,
    });
  }

  static createReversal(
    original: IJournalEntry,
    reason: string,
    actorUserId: string,
    entryDate?: string,
    idempotencyKey?: string,
  ): JournalEntryAggregate {
    if (original.reversesEntryId) {
      throw new DomainInvariantError('Cannot reverse an entry that is itself a reversal');
    }
    return JournalEntryAggregate.create({
      userId: original.userId,
      entryDate: entryDate ?? original.entryDate,
      description: `Reversal of [${original.description}]: ${reason}`,
      status: 'POSTED',
      sourceType: original.sourceType,
      sourceEventId: original.sourceEventId,
      reversesEntryId: original.id,
      transferGroupId: original.transferGroupId,
      idempotencyKey: idempotencyKey ?? `reverse:${original.id}`,
      periodId: null,
      createdBy: actorUserId,
      lines: original.lines.map((l) => ({
        accountId: l.accountId,
        debitPaisa: l.creditPaisa,
        creditPaisa: l.debitPaisa,
        memo: `Reversal: ${l.memo}`.trim(),
      })),
    });
  }
}
