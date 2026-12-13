import { NotFoundError } from '../../../shared/utils/errors';
import { ILedgerAccountRepository } from '../../../shared/types/accounting.repositories';
import { Money } from '../domain/money';
import { IJournalEntry } from '../domain/types';
import { PostingService } from './posting.service';

export interface OpeningBalanceItem {
  accountId: string;
  openingBalancePaisa: number;
  memo?: string;
}

export interface DerivedOpeningInput {
  accountId: string;
  firstBalanceAfterPaisa: number;
  firstDirection: 'CREDIT' | 'DEBIT';
  firstAmountPaisa: number;
  firstFeePaisa?: number;
}

export class OpeningBalanceService {
  constructor(
    private readonly accountRepo: ILedgerAccountRepository,
    private readonly postingService: PostingService,
  ) {}

  /**
   * Derives opening balance from the first SMS balance_after:
   * - If first txn was CREDIT (+A): opening = balance_after - A
   * - If first txn was DEBIT (-(A + fee)): opening = balance_after + A + fee
   */
  deriveFromFirstEvent(input: DerivedOpeningInput): number {
    if (input.firstDirection === 'CREDIT') {
      return input.firstBalanceAfterPaisa - input.firstAmountPaisa;
    }
    return input.firstBalanceAfterPaisa + input.firstAmountPaisa + (input.firstFeePaisa ?? 0);
  }

  async postOpeningBalances(
    userId: string,
    asOfDate: string,
    items: OpeningBalanceItem[],
    actorUserId: string,
  ): Promise<IJournalEntry> {
    const accounts = await this.postingService.ensureAccountsSeeded(userId);
    const equityAccount = accounts.find((a) => a.code === '3000' || a.meta?.role === 'OPENING_EQUITY');
    if (!equityAccount) throw new NotFoundError('Opening Balance Equity (3000)');

    const nonZero = items.filter((i) => i.openingBalancePaisa !== 0);
    if (nonZero.length === 0) {
      throw new Error('At least one non-zero opening balance is required');
    }

    let totalCreditPaisa = 0;
    const lines = nonZero.map((item) => {
      totalCreditPaisa += item.openingBalancePaisa;
      return {
        accountId: item.accountId,
        debitPaisa: item.openingBalancePaisa > 0 ? item.openingBalancePaisa : 0,
        creditPaisa: item.openingBalancePaisa < 0 ? Math.abs(item.openingBalancePaisa) : 0,
        memo: item.memo ?? `Opening balance as of ${asOfDate}`,
      };
    });

    lines.push({
      accountId: equityAccount.id,
      debitPaisa: totalCreditPaisa < 0 ? Math.abs(totalCreditPaisa) : 0,
      creditPaisa: totalCreditPaisa > 0 ? totalCreditPaisa : 0,
      memo: `Opening Balance Equity (${Money.fromPaisa(totalCreditPaisa).toDecimalString()})`,
    });

    const { entry } = await this.postingService.post({
      userId,
      entryDate: asOfDate,
      description: `Opening balances as of ${asOfDate}`,
      sourceType: 'SYSTEM',
      idempotencyKey: `opening:${userId}:${asOfDate}`,
      createdBy: actorUserId,
      lines,
    });

    return entry;
  }
}
