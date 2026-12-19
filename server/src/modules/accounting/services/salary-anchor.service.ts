import {
  IJournalRepository,
  ILedgerAccountRepository,
  IRecurringIncomeRuleRepository,
} from '../../../shared/types/accounting.repositories';
import { IJournalEntry } from '../domain/types';

export interface SalaryAnchorResult {
  salaryEntry: IJournalEntry | null;
  salaryAmountPaisa: number;
  salaryDate: string | null;
  matchedBy: 'RULE' | 'LARGEST_SALARY_CREDIT' | 'NONE';
}

export class SalaryAnchorService {
  constructor(
    private readonly accountRepo: ILedgerAccountRepository,
    private readonly journalRepo: IJournalRepository,
    private readonly ruleRepo: IRecurringIncomeRuleRepository,
  ) {}

  async matchesSalaryRule(
    userId: string,
    targetAccountId: string,
    amountPaisa: number,
    entryDate: string,
  ): Promise<{ matched: boolean; incomeAccountId?: string }> {
    const rules = await this.ruleRepo.findActiveByUser(userId);
    const day = Number(entryDate.slice(8, 10));

    for (const rule of rules) {
      if (rule.accountId !== targetAccountId) continue;
      const inWindow = day >= rule.windowStartDay && day <= rule.windowEndDay;

      if (rule.detectionMode === 'LARGEST_CREDIT_IN_WINDOW' && inWindow) {
        return { matched: true, incomeAccountId: rule.incomeAccountId };
      }
      if (rule.expectedAmountPaisa !== null) {
        const diff = Math.abs(amountPaisa - rule.expectedAmountPaisa);
        const maxDiff = Math.round((rule.expectedAmountPaisa * rule.tolerancePct) / 100);
        const withinAmount = diff <= maxDiff;
        if (rule.detectionMode === 'AMOUNT_TOLERANCE' && withinAmount) {
          return { matched: true, incomeAccountId: rule.incomeAccountId };
        }
        if (rule.detectionMode === 'BOTH' && withinAmount && inWindow) {
          return { matched: true, incomeAccountId: rule.incomeAccountId };
        }
      }
    }
    return { matched: false };
  }

  async findAnchorForPeriod(
    userId: string,
    startDate: string,
    endDate: string,
  ): Promise<SalaryAnchorResult> {
    const accounts = await this.accountRepo.findByUser(userId, true);
    const salaryIncomeAcc = accounts.find(
      (a) => a.code === '4010' || a.meta?.role === 'SALARY_INCOME',
    );
    const salaryBankAcc = accounts.find((a) => a.meta?.role === 'SALARY_ACCOUNT');

    if (!salaryIncomeAcc) {
      return { salaryEntry: null, salaryAmountPaisa: 0, salaryDate: null, matchedBy: 'NONE' };
    }

    const { data: entries } = await this.journalRepo.findEntries(userId, {
      startDate,
      endDate,
      status: 'POSTED',
      accountId: salaryIncomeAcc.id,
      limit: 200,
    });

    // Exclude entries that have been reversed
    const candidates: { entry: IJournalEntry; amountPaisa: number }[] = [];
    for (const entry of entries) {
      if (entry.reversesEntryId) continue;
      const rev = await this.journalRepo.findReversalOf(userId, entry.id);
      if (rev) continue;
      const creditSum = entry.lines
        .filter((l) => l.accountId === salaryIncomeAcc.id)
        .reduce((s, l) => s + l.creditPaisa - l.debitPaisa, 0);
      if (creditSum > 0) {
        candidates.push({ entry, amountPaisa: creditSum });
      }
    }

    if (candidates.length > 0) {
      candidates.sort((a, b) => b.amountPaisa - a.amountPaisa);
      const top = candidates[0];
      return {
        salaryEntry: top.entry,
        salaryAmountPaisa: top.amountPaisa,
        salaryDate: top.entry.entryDate,
        matchedBy: 'RULE',
      };
    }

    // Fallback: largest credit into SALARY_ACCOUNT from any INCOME account
    if (salaryBankAcc) {
      const { data: bankEntries } = await this.journalRepo.findEntries(userId, {
        startDate,
        endDate,
        status: 'POSTED',
        accountId: salaryBankAcc.id,
        limit: 200,
      });
      const incomeIds = new Set(accounts.filter((a) => a.type === 'INCOME').map((a) => a.id));
      let best: { entry: IJournalEntry; amountPaisa: number } | null = null;
      for (const e of bankEntries) {
        const hasIncome = e.lines.some((l) => incomeIds.has(l.accountId) && l.creditPaisa > 0);
        if (!hasIncome) continue;
        const amt = e.lines
          .filter((l) => l.accountId === salaryBankAcc.id)
          .reduce((s, l) => s + l.debitPaisa, 0);
        if (amt > 0 && (!best || amt > best.amountPaisa)) {
          best = { entry: e, amountPaisa: amt };
        }
      }
      if (best) {
        return {
          salaryEntry: best.entry,
          salaryAmountPaisa: best.amountPaisa,
          salaryDate: best.entry.entryDate,
          matchedBy: 'LARGEST_SALARY_CREDIT',
        };
      }
    }

    return { salaryEntry: null, salaryAmountPaisa: 0, salaryDate: null, matchedBy: 'NONE' };
  }
}
