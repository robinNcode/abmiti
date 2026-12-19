import crypto from 'node:crypto';
import {
  ILedgerAccountRepository,
  ISourceEventRepository,
} from '../../../shared/types/accounting.repositories';
import { ILedgerAccount, ISourceEvent, ParsedEvent } from '../domain/types';
import { parseSmsOrReceiptEvent } from '../parsers/sms-v2.parser';
import { PostingService } from './posting.service';
import { SalaryAnchorService } from './salary-anchor.service';
import { TransferMatcher, TransferMatchCandidate } from './transfer-matcher.service';

export interface IngestInput {
  userId: string;
  channel: 'SMS' | 'SCREENSHOT' | 'IMPORT';
  sender: string;
  rawPayload: string;
  timestamp: string | Date;
  overrideParsed?: Partial<ParsedEvent>;
}

export class IngestionService {
  constructor(
    private readonly accountRepo: ILedgerAccountRepository,
    private readonly sourceEventRepo: ISourceEventRepository,
    private readonly postingService: PostingService,
    private readonly transferMatcher: TransferMatcher,
    private readonly salaryAnchorService: SalaryAnchorService,
  ) {}

  static computePayloadHash(sender: string, rawPayload: string, timestamp: Date): string {
    const normalized = rawPayload.trim().replace(/\s+/g, ' ').toLowerCase();
    return crypto
      .createHash('sha256')
      .update(`${sender.trim().toLowerCase()}|${normalized}|${timestamp.toISOString()}`)
      .digest('hex');
  }

  private resolveOwnAssetAccount(accounts: ILedgerAccount[], parsed: ParsedEvent): ILedgerAccount | undefined {
    return accounts.find(
      (a) =>
        a.type === 'ASSET' &&
        (a.meta?.institution === parsed.institution ||
          a.meta?.provider === parsed.institution.toLowerCase()),
    );
  }

  async ingestBatch(inputs: IngestInput[]): Promise<{
    events: ISourceEvent[];
    postedEntryIds: string[];
    reviewQueueCount: number;
  }> {
    if (inputs.length === 0) return { events: [], postedEntryIds: [], reviewQueueCount: 0 };
    const userId = inputs[0].userId;
    const accounts = await this.postingService.ensureAccountsSeeded(userId);
    const byCode = new Map(accounts.map((a) => [a.code, a]));

    const storedEvents: { record: ISourceEvent; parsed: ParsedEvent | null; ownAccount?: ILedgerAccount }[] = [];
    const postedEntryIds: string[] = [];

    for (const inp of inputs) {
      const ts = new Date(inp.timestamp);
      const payloadHash = IngestionService.computePayloadHash(inp.sender, inp.rawPayload, ts);
      const parsedBase = parseSmsOrReceiptEvent(inp.rawPayload, {
        sender: inp.sender,
        timestamp: ts,
      });
      const parsed = parsedBase
        ? ({ ...parsedBase, ...(inp.overrideParsed ?? {}) } as ParsedEvent)
        : null;

      if (parsed?.isFailedReversed) {
        const { event } = await this.sourceEventRepo.createOrGetByHash({
          userId,
          channel: inp.channel,
          sender: inp.sender,
          rawPayload: inp.rawPayload,
          payloadHash,
          parsedJson: parsed,
          parseStatus: 'FAILED_REVERSED',
          confidence: 'high',
          linkedEntryIds: [],
          eventTimestamp: ts,
        });
        storedEvents.push({ record: event, parsed });
        continue;
      }

      const { event, deduplicated } = await this.sourceEventRepo.createOrGetByHash({
        userId,
        channel: inp.channel,
        sender: inp.sender,
        rawPayload: inp.rawPayload,
        payloadHash,
        parsedJson: parsed,
        parseStatus: parsed ? 'PARSED' : 'NEEDS_REVIEW',
        confidence: parsed ? 'high' : 'low',
        linkedEntryIds: [],
        eventTimestamp: ts,
      });

      if (deduplicated && event.linkedEntryIds.length > 0) {
        storedEvents.push({ record: event, parsed });
        continue;
      }

      const ownAccount = parsed ? this.resolveOwnAssetAccount(accounts, parsed) : undefined;
      storedEvents.push({ record: event, parsed, ownAccount });
    }

    // 1. Run TransferMatcher across all newly parsed events with an ownAccount
    const candidates: TransferMatchCandidate[] = [];
    const candidateMap = new Map<string, { record: ISourceEvent; parsed: ParsedEvent; ownAccount: ILedgerAccount }>();
    for (const item of storedEvents) {
      if (
        item.parsed &&
        !item.parsed.isFailedReversed &&
        !item.parsed.isCashbackHint &&
        !item.parsed.isDpsHint &&
        !item.parsed.suggestedCategoryCode &&
        item.ownAccount &&
        item.record.linkedEntryIds.length === 0
      ) {
        candidates.push({
          eventId: item.record.id,
          accountId: item.ownAccount.id,
          parsed: item.parsed,
        });
        candidateMap.set(item.record.id, {
          record: item.record,
          parsed: item.parsed,
          ownAccount: item.ownAccount,
        });
      }
    }

    const { matched, unmatched } = this.transferMatcher.matchBatch(candidates);

    for (const pair of matched) {
      const entryDate = pair.debitEvent.parsed.timestamp.slice(0, 10);
      const { entry } = await this.postingService.post({
        userId,
        entryDate,
        description: `Transfer: ${pair.debitEvent.parsed.institution} → ${pair.creditEvent.parsed.institution}`,
        sourceType: 'SMS',
        sourceEventId: pair.debitEvent.eventId,
        transferGroupId: pair.transferGroupId,
        idempotencyKey: `transfer:${pair.debitEvent.eventId}:${pair.creditEvent.eventId}`,
        createdBy: userId,
        lines: [
          { accountId: pair.creditEvent.accountId, debitPaisa: pair.amountPaisa, creditPaisa: 0, memo: 'Transfer in' },
          { accountId: pair.debitEvent.accountId, debitPaisa: 0, creditPaisa: pair.amountPaisa, memo: 'Transfer out' },
        ],
      });
      postedEntryIds.push(entry.id);

      const debitIds = [entry.id];
      if (pair.debitEvent.parsed.feePaisa > 0) {
        const feeAcc = byCode.get('5100')!;
        const { entry: feeEntry } = await this.postingService.post({
          userId,
          entryDate,
          description: `Transfer fee (${pair.debitEvent.parsed.institution})`,
          sourceType: 'SMS',
          sourceEventId: pair.debitEvent.eventId,
          transferGroupId: pair.transferGroupId,
          idempotencyKey: `fee:${pair.debitEvent.eventId}`,
          createdBy: userId,
          lines: [
            { accountId: feeAcc.id, debitPaisa: pair.debitEvent.parsed.feePaisa, creditPaisa: 0, memo: 'Transfer charge' },
            { accountId: pair.debitEvent.accountId, debitPaisa: 0, creditPaisa: pair.debitEvent.parsed.feePaisa, memo: 'Fee deducted' },
          ],
        });
        postedEntryIds.push(feeEntry.id);
        debitIds.push(feeEntry.id);
      }

      await this.sourceEventRepo.updateParseOutcome(userId, pair.debitEvent.eventId, {
        parseStatus: 'PARSED',
        linkedEntryIds: debitIds,
      });
      await this.sourceEventRepo.updateParseOutcome(userId, pair.creditEvent.eventId, {
        parseStatus: 'PARSED',
        linkedEntryIds: [entry.id],
      });
    }

    const matchedIds = new Set<string>();
    for (const p of matched) {
      matchedIds.add(p.debitEvent.eventId);
      matchedIds.add(p.creditEvent.eventId);
    }

    // 2. Process remaining events (non-transfer)
    let reviewQueueCount = 0;
    const suspenseAcc = byCode.get('1900')!;
    const cashAcc = byCode.get('1010')!;
    const dpsAcc = byCode.get('1300')!;
    const cashbackAcc = byCode.get('4090')!;
    const atmFeeAcc = byCode.get('5110')!;
    const salaryAcc = byCode.get('4010')!;

    for (const item of storedEvents) {
      if (matchedIds.has(item.record.id)) continue;
      if (item.record.parseStatus === 'FAILED_REVERSED') continue;
      if (item.record.linkedEntryIds.length > 0) continue;

      if (!item.parsed || !item.ownAccount) {
        await this.sourceEventRepo.updateParseOutcome(userId, item.record.id, {
          parseStatus: 'NEEDS_REVIEW',
        });
        reviewQueueCount++;
        continue;
      }

      const p = item.parsed;
      const entryDate = p.timestamp.slice(0, 10);
      let targetAccountId: string | null = null;
      let description = p.rawText.slice(0, 120);
      let needsReview = false;

      if (p.direction === 'CREDIT') {
        if (p.isCashbackHint) {
          targetAccountId = cashbackAcc.id;
          description = 'Cashback & Rewards';
        } else {
          const salaryMatch = await this.salaryAnchorService.matchesSalaryRule(
            userId,
            item.ownAccount.id,
            p.amountPaisa,
            entryDate,
          );
          if (salaryMatch.matched && salaryMatch.incomeAccountId) {
            targetAccountId = salaryMatch.incomeAccountId;
            description = 'Salary Credit';
          } else if (item.ownAccount.meta?.role === 'SALARY_ACCOUNT' && p.amountPaisa >= 1000000) {
            // Large credit (>= 10,000 BDT) into SALARY_ACCOUNT defaults to Salary if no rule exists
            targetAccountId = salaryAcc.id;
            description = 'Salary Credit';
          } else {
            targetAccountId = suspenseAcc.id;
            needsReview = true;
          }
        }

        const { entry } = await this.postingService.post({
          userId,
          entryDate,
          description,
          sourceType: item.record.channel === 'SCREENSHOT' ? 'SCREENSHOT' : 'SMS',
          sourceEventId: item.record.id,
          idempotencyKey: `event:${item.record.id}`,
          createdBy: userId,
          lines: [
            { accountId: item.ownAccount.id, debitPaisa: p.amountPaisa, creditPaisa: 0, memo: description },
            { accountId: targetAccountId, debitPaisa: 0, creditPaisa: p.amountPaisa, memo: description },
          ],
        });
        postedEntryIds.push(entry.id);
        await this.sourceEventRepo.updateParseOutcome(userId, item.record.id, {
          parseStatus: needsReview ? 'NEEDS_REVIEW' : 'PARSED',
          linkedEntryIds: [entry.id],
        });
        if (needsReview) reviewQueueCount++;
      } else if (p.direction === 'DEBIT') {
        if (p.isDpsHint) {
          targetAccountId = dpsAcc.id;
          description = 'DPS Savings Installment';
        } else if (p.suggestedCategoryCode && byCode.has(p.suggestedCategoryCode)) {
          targetAccountId = byCode.get(p.suggestedCategoryCode)!.id;
          description = p.reference || byCode.get(p.suggestedCategoryCode)!.name;
        } else if (p.isAtmHint || (p.institution === 'BANK_ASIA' && p.amountPaisa >= 50000 && p.amountPaisa % 50000 === 0 && !p.counterparty)) {
          // Multiples of 500 BDT from Bank Asia "উত্তোলন" without transfer match or counterparty → Cash in Hand
          targetAccountId = cashAcc.id;
          description = 'ATM / Cash Withdrawal';
        } else if (p.institution === 'BANK_ASIA' && p.amountPaisa === 1500) {
          // Known 15 BDT ATM fee pattern
          targetAccountId = atmFeeAcc.id;
          description = 'ATM Withdrawal Fee';
        } else {
          targetAccountId = suspenseAcc.id;
          needsReview = true;
        }

        const { entry } = await this.postingService.post({
          userId,
          entryDate,
          description,
          sourceType: item.record.channel === 'SCREENSHOT' ? 'SCREENSHOT' : 'SMS',
          sourceEventId: item.record.id,
          idempotencyKey: `event:${item.record.id}`,
          createdBy: userId,
          lines: [
            { accountId: targetAccountId, debitPaisa: p.amountPaisa, creditPaisa: 0, memo: description },
            { accountId: item.ownAccount.id, debitPaisa: 0, creditPaisa: p.amountPaisa, memo: description },
          ],
        });
        postedEntryIds.push(entry.id);
        await this.sourceEventRepo.updateParseOutcome(userId, item.record.id, {
          parseStatus: needsReview ? 'NEEDS_REVIEW' : 'PARSED',
          linkedEntryIds: [entry.id],
        });
        if (needsReview) reviewQueueCount++;
      }
    }

    return {
      events: storedEvents.map((s) => s.record),
      postedEntryIds,
      reviewQueueCount,
    };
  }
}
