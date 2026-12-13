import {
  IJournalRepository,
  ILedgerAccountRepository,
  ISourceEventRepository,
} from '../../../shared/types/accounting.repositories';
import { Money } from '../domain/money';
import { ControlCheckResult, PeriodControlReport, PeriodMode } from '../domain/types';
import { SalaryAnchorService } from './salary-anchor.service';

export class PeriodControlService {
  constructor(
    private readonly accountRepo: ILedgerAccountRepository,
    private readonly journalRepo: IJournalRepository,
    private readonly sourceEventRepo: ISourceEventRepository,
    private readonly salaryAnchorService: SalaryAnchorService,
  ) {}

  async evaluate(
    userId: string,
    periodLabel: string,
    mode: PeriodMode,
    startDate: string,
    endDate: string,
  ): Promise<PeriodControlReport> {
    const accounts = await this.accountRepo.findByUser(userId, true);
    const accById = new Map(accounts.map((a) => [a.id, a]));

    const periodLines = await this.journalRepo.findLines(userId, {
      startDate,
      endDate,
      status: 'POSTED',
    });

    const openingTotals = await this.journalRepo.getAccountTotalsAsOf(userId, startDate, false);
    const closingTotals = await this.journalRepo.getAccountTotalsAsOf(userId, endDate, true);

    // ── C1: Debits == Credits ────────────────────────────────────
    let periodDebits = 0;
    let periodCredits = 0;
    for (const l of periodLines) {
      periodDebits += l.debitPaisa;
      periodCredits += l.creditPaisa;
    }
    const c1: ControlCheckResult = {
      code: 'C1',
      name: 'Double-Entry Balance',
      status: periodDebits === periodCredits ? 'PASS' : 'FAIL',
      message:
        periodDebits === periodCredits
          ? `Total debits equal total credits (${Money.fromPaisa(periodDebits).toDecimalString()})`
          : `Imbalance detected: debits=${Money.fromPaisa(periodDebits).toDecimalString()}, credits=${Money.fromPaisa(periodCredits).toDecimalString()}`,
      details: { totalDebitsPaisa: periodDebits, totalCreditsPaisa: periodCredits },
    };

    // ── C2: Salary Anchor ────────────────────────────────────────
    const anchor = await this.salaryAnchorService.findAnchorForPeriod(userId, startDate, endDate);
    const c2: ControlCheckResult = {
      code: 'C2',
      name: 'Salary Anchor',
      status: anchor.salaryAmountPaisa > 0 ? 'PASS' : 'WARN',
      message:
        anchor.salaryAmountPaisa > 0
          ? `Anchored on ${Money.fromPaisa(anchor.salaryAmountPaisa).toDecimalString()} (${anchor.salaryDate})`
          : 'No salary credit found in period; percentages marked N/A',
      details: {
        salaryAmountPaisa: anchor.salaryAmountPaisa,
        salaryDate: anchor.salaryDate,
        salaryEntryId: anchor.salaryEntry?.id ?? null,
        matchedBy: anchor.matchedBy,
      },
    };

    // ── C3: Funds Conservation (Sources == Uses) ─────────────────
    let openingAssetsPaisa = 0;
    let closingAssetsPaisa = 0;
    const negativeAssets: { accountId: string; code: string; name: string; balancePaisa: number }[] = [];

    for (const acc of accounts) {
      if (acc.type !== 'ASSET') continue;
      const op = openingTotals.get(acc.id);
      const cl = closingTotals.get(acc.id);
      const opBal = (op?.debitPaisa ?? 0) - (op?.creditPaisa ?? 0);
      const clBal = (cl?.debitPaisa ?? 0) - (cl?.creditPaisa ?? 0);
      openingAssetsPaisa += opBal;
      closingAssetsPaisa += clBal;
      if (clBal < 0) {
        negativeAssets.push({ accountId: acc.id, code: acc.code, name: acc.name, balancePaisa: clBal });
      }
    }

    let periodIncomePaisa = 0;
    let periodExpensesPaisa = 0;
    let periodLiabilitiesNetPaisa = 0;
    let periodEquityInjectionPaisa = 0;

    for (const l of periodLines) {
      const acc = accById.get(l.accountId);
      if (!acc) continue;
      if (acc.type === 'INCOME') periodIncomePaisa += l.creditPaisa - l.debitPaisa;
      if (acc.type === 'EXPENSE') periodExpensesPaisa += l.debitPaisa - l.creditPaisa;
      if (acc.type === 'LIABILITY') periodLiabilitiesNetPaisa += l.creditPaisa - l.debitPaisa;
      if (acc.type === 'EQUITY') periodEquityInjectionPaisa += l.creditPaisa - l.debitPaisa;
    }

    const sourcesPaisa =
      openingAssetsPaisa + periodIncomePaisa + periodEquityInjectionPaisa + periodLiabilitiesNetPaisa;
    const usesPaisa = periodExpensesPaisa + closingAssetsPaisa;
    const diffPaisa = sourcesPaisa - usesPaisa;

    const c3: ControlCheckResult = {
      code: 'C3',
      name: 'Funds Conservation (Sources = Uses)',
      status: diffPaisa === 0 ? 'PASS' : 'FAIL',
      message:
        diffPaisa === 0
          ? `Sources (${Money.fromPaisa(sourcesPaisa).toDecimalString()}) = Uses (${Money.fromPaisa(usesPaisa).toDecimalString()})`
          : `Funds conservation mismatch: diff=${Money.fromPaisa(diffPaisa).toDecimalString()}`,
      details: {
        sourcesPaisa,
        usesPaisa,
        diffPaisa,
        openingAssetsPaisa,
        periodIncomePaisa,
        periodExpensesPaisa,
        closingAssetsPaisa,
      },
    };

    // ── C4: Overdraw Guard ───────────────────────────────────────
    const c4: ControlCheckResult = {
      code: 'C4',
      name: 'Overdraw Guard',
      status: negativeAssets.length === 0 ? 'PASS' : 'FAIL',
      message:
        negativeAssets.length === 0
          ? 'No asset account has a negative balance'
          : `${negativeAssets.length} asset account(s) overdrawn: ${negativeAssets.map((a) => a.name).join(', ')}`,
      details: { negativeAssets },
    };

    // ── C5: SMS balance_after Reconciliation ─────────────────────
    const startTs = new Date(`${startDate}T00:00:00.000Z`);
    const endTs = new Date(`${endDate}T23:59:59.999Z`);
    const events = await this.sourceEventRepo.findByUserInRange(userId, startTs, endTs);
    const drifts: { eventId: string; institution: string; expectedPaisa: number; actualPaisa: number; driftPaisa: number }[] = [];

    for (const ev of events) {
      if (ev.parseStatus !== 'PARSED' || ev.parsedJson?.balanceAfterPaisa === undefined) continue;
      if (ev.linkedEntryIds.length === 0) continue;

      const lastEntryId = ev.linkedEntryIds[ev.linkedEntryIds.length - 1];
      const entry = await this.journalRepo.findById(userId, lastEntryId);
      if (!entry) continue;

      // Identify the bank/wallet asset account matching the event institution
      const targetAcc = accounts.find(
        (a) =>
          a.type === 'ASSET' &&
          (a.meta?.institution === ev.parsedJson?.institution ||
            a.meta?.provider === ev.parsedJson?.institution.toLowerCase()),
      );
      if (!targetAcc) continue;

      const accLinesUpToEntry = await this.journalRepo.findLines(userId, {
        accountId: targetAcc.id,
        endDate: entry.entryDate,
        status: 'POSTED',
      });
      let runningPaisa = 0;
      for (const l of accLinesUpToEntry) {
        runningPaisa += l.debitPaisa - l.creditPaisa;
        if (l.entryId === lastEntryId) {
          // Stop after all lines of lastEntryId? Continue until entryId changes
          const idx = accLinesUpToEntry.indexOf(l);
          const next = accLinesUpToEntry[idx + 1];
          if (!next || next.entryId !== lastEntryId) break;
        }
      }
      const driftPaisa = runningPaisa - ev.parsedJson.balanceAfterPaisa;
      if (driftPaisa !== 0) {
        drifts.push({
          eventId: ev.id,
          institution: ev.parsedJson.institution,
          expectedPaisa: ev.parsedJson.balanceAfterPaisa,
          actualPaisa: runningPaisa,
          driftPaisa,
        });
      }
    }

    const c5: ControlCheckResult = {
      code: 'C5',
      name: 'SMS Balance Reconciliation',
      status: drifts.length === 0 ? 'PASS' : 'FAIL',
      message:
        drifts.length === 0
          ? 'All SMS balance_after checkpoints match ledger running balances'
          : `${drifts.length} reconciliation drift(s) detected`,
      details: { drifts },
    };

    const checks = [c1, c2, c3, c4, c5];
    const allPassed = checks.every((c) => c.status !== 'FAIL');

    return { periodLabel, mode, startDate, endDate, checks, allPassed };
  }
}
