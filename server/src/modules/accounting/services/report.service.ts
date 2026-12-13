import {
  IJournalRepository,
  ILedgerAccountRepository,
} from '../../../shared/types/accounting.repositories';
import { Money } from '../domain/money';
import { ILedgerAccount, PeriodMode } from '../domain/types';
import { PeriodControlService } from './period-control.service';
import { SalaryAnchorService } from './salary-anchor.service';

export interface AccountBalanceRow {
  accountId: string;
  code: string;
  name: string;
  type: ILedgerAccount['type'];
  normalSide: ILedgerAccount['normalSide'];
  debitPaisa: number;
  creditPaisa: number;
  balancePaisa: number; // positive in normalSide direction
}

export class AccountingReportService {
  constructor(
    private readonly accountRepo: ILedgerAccountRepository,
    private readonly journalRepo: IJournalRepository,
    private readonly salaryAnchorService: SalaryAnchorService,
    private readonly periodControlService: PeriodControlService,
  ) {}

  private signedBalance(acc: ILedgerAccount, debitPaisa: number, creditPaisa: number): number {
    return acc.normalSide === 'DEBIT' ? debitPaisa - creditPaisa : creditPaisa - debitPaisa;
  }

  async trialBalance(userId: string, asOfDate: string) {
    const accounts = await this.accountRepo.findByUser(userId, true);
    const totals = await this.journalRepo.getAccountTotalsAsOf(userId, asOfDate, true);

    let grandDebitPaisa = 0;
    let grandCreditPaisa = 0;
    const rows: {
      accountId: string;
      code: string;
      name: string;
      type: ILedgerAccount['type'];
      debitPaisa: number;
      creditPaisa: number;
    }[] = [];

    for (const acc of accounts) {
      const t = totals.get(acc.id);
      if (!t || (t.debitPaisa === 0 && t.creditPaisa === 0)) continue;
      const net = this.signedBalance(acc, t.debitPaisa, t.creditPaisa);
      if (net === 0) continue;
      const debitPaisa =
        (acc.normalSide === 'DEBIT' && net >= 0) || (acc.normalSide === 'CREDIT' && net < 0)
          ? Math.abs(net)
          : 0;
      const creditPaisa =
        (acc.normalSide === 'CREDIT' && net >= 0) || (acc.normalSide === 'DEBIT' && net < 0)
          ? Math.abs(net)
          : 0;

      grandDebitPaisa += debitPaisa;
      grandCreditPaisa += creditPaisa;
      rows.push({
        accountId: acc.id,
        code: acc.code,
        name: acc.name,
        type: acc.type,
        debitPaisa,
        creditPaisa,
      });
    }

    return {
      asOfDate,
      rows,
      totalDebitsPaisa: grandDebitPaisa,
      totalCreditsPaisa: grandCreditPaisa,
      isBalanced: grandDebitPaisa === grandCreditPaisa,
    };
  }

  async incomeStatement(userId: string, startDate: string, endDate: string) {
    const accounts = await this.accountRepo.findByUser(userId, true);
    const accById = new Map(accounts.map((a) => [a.id, a]));
    const lines = await this.journalRepo.findLines(userId, {
      startDate,
      endDate,
      status: 'POSTED',
    });

    const map = new Map<string, number>();
    for (const l of lines) {
      const acc = accById.get(l.accountId);
      if (!acc || (acc.type !== 'INCOME' && acc.type !== 'EXPENSE')) continue;
      const delta = acc.type === 'INCOME' ? l.creditPaisa - l.debitPaisa : l.debitPaisa - l.creditPaisa;
      map.set(acc.id, (map.get(acc.id) ?? 0) + delta);
    }

    const incomeRows: { accountId: string; code: string; name: string; amountPaisa: number }[] = [];
    const expenseRows: { accountId: string; code: string; name: string; amountPaisa: number }[] = [];
    let totalIncomePaisa = 0;
    let totalExpensePaisa = 0;

    for (const acc of accounts) {
      const amt = map.get(acc.id) ?? 0;
      if (amt === 0) continue;
      if (acc.type === 'INCOME') {
        totalIncomePaisa += amt;
        incomeRows.push({ accountId: acc.id, code: acc.code, name: acc.name, amountPaisa: amt });
      } else if (acc.type === 'EXPENSE') {
        totalExpensePaisa += amt;
        expenseRows.push({ accountId: acc.id, code: acc.code, name: acc.name, amountPaisa: amt });
      }
    }

    return {
      startDate,
      endDate,
      income: incomeRows,
      expenses: expenseRows,
      totalIncomePaisa,
      totalExpensePaisa,
      netIncomePaisa: totalIncomePaisa - totalExpensePaisa,
    };
  }

  async balanceSheet(userId: string, asOfDate: string) {
    const accounts = await this.accountRepo.findByUser(userId, true);
    const totals = await this.journalRepo.getAccountTotalsAsOf(userId, asOfDate, true);

    const assets: AccountBalanceRow[] = [];
    const liabilities: AccountBalanceRow[] = [];
    const equity: AccountBalanceRow[] = [];

    let totalAssetsPaisa = 0;
    let totalLiabilitiesPaisa = 0;
    let totalEquityPaisa = 0;
    let totalIncomePaisa = 0;
    let totalExpensePaisa = 0;

    for (const acc of accounts) {
      const t = totals.get(acc.id) ?? { debitPaisa: 0, creditPaisa: 0 };
      const bal = this.signedBalance(acc, t.debitPaisa, t.creditPaisa);

      if (acc.type === 'INCOME') {
        totalIncomePaisa += bal;
        continue;
      }
      if (acc.type === 'EXPENSE') {
        totalExpensePaisa += bal;
        continue;
      }
      if (bal === 0) continue;

      const row: AccountBalanceRow = {
        accountId: acc.id,
        code: acc.code,
        name: acc.name,
        type: acc.type,
        normalSide: acc.normalSide,
        debitPaisa: t.debitPaisa,
        creditPaisa: t.creditPaisa,
        balancePaisa: bal,
      };
      if (acc.type === 'ASSET') {
        totalAssetsPaisa += bal;
        assets.push(row);
      } else if (acc.type === 'LIABILITY') {
        totalLiabilitiesPaisa += bal;
        liabilities.push(row);
      } else if (acc.type === 'EQUITY') {
        totalEquityPaisa += bal;
        equity.push(row);
      }
    }

    const currentPeriodNetIncomePaisa = totalIncomePaisa - totalExpensePaisa;
    const totalEquityWithNetIncomePaisa = totalEquityPaisa + currentPeriodNetIncomePaisa;

    return {
      asOfDate,
      assets,
      liabilities,
      equity,
      currentPeriodNetIncomePaisa,
      totalAssetsPaisa,
      totalLiabilitiesPaisa,
      totalEquityPaisa: totalEquityWithNetIncomePaisa,
      isBalanced: totalAssetsPaisa === totalLiabilitiesPaisa + totalEquityWithNetIncomePaisa,
    };
  }

  async generalLedger(userId: string, accountId: string, startDate: string, endDate: string) {
    const account = await this.accountRepo.findById(userId, accountId);
    if (!account) throw new Error('Ledger account not found');

    const openingTotals = await this.journalRepo.getAccountTotalsAsOf(userId, startDate, false);
    const op = openingTotals.get(accountId) ?? { debitPaisa: 0, creditPaisa: 0 };
    let runningPaisa = this.signedBalance(account, op.debitPaisa, op.creditPaisa);
    const openingBalancePaisa = runningPaisa;

    const lines = await this.journalRepo.findLines(userId, {
      accountId,
      startDate,
      endDate,
      status: 'POSTED',
    });

    const transactions = lines.map((l) => {
      runningPaisa += this.signedBalance(account, l.debitPaisa, l.creditPaisa);
      return {
        ...l,
        runningBalancePaisa: runningPaisa,
      };
    });

    return {
      account,
      startDate,
      endDate,
      openingBalancePaisa,
      closingBalancePaisa: runningPaisa,
      lines: transactions,
    };
  }

  async dayBook(userId: string, startDate: string, endDate: string) {
    const accounts = await this.accountRepo.findByUser(userId, true);
    const accById = new Map(accounts.map((a) => [a.id, a]));
    const { data: entries } = await this.journalRepo.findEntries(userId, {
      startDate,
      endDate,
      status: 'POSTED',
      limit: 200,
    });

    const daysMap = new Map<
      string,
      {
        date: string;
        entries: typeof entries;
        totalVolumePaisa: number;
      }
    >();

    for (const entry of entries) {
      const vol = entry.lines.reduce((s, l) => s + l.debitPaisa, 0);
      const day = daysMap.get(entry.entryDate) ?? {
        date: entry.entryDate,
        entries: [],
        totalVolumePaisa: 0,
      };
      day.entries.push(entry);
      day.totalVolumePaisa += vol;
      daysMap.set(entry.entryDate, day);
    }

    const liquidAccIds = new Set(
      accounts
        .filter((a) => a.type === 'ASSET' && a.meta?.role !== 'DPS' && a.meta?.role !== 'SUSPENSE')
        .map((a) => a.id),
    );
    const openTotals = await this.journalRepo.getAccountTotalsAsOf(userId, startDate, false);
    const closeTotals = await this.journalRepo.getAccountTotalsAsOf(userId, endDate, true);
    let openingLiquidPaisa = 0;
    let closingLiquidPaisa = 0;
    for (const id of liquidAccIds) {
      const o = openTotals.get(id);
      const c = closeTotals.get(id);
      openingLiquidPaisa += (o?.debitPaisa ?? 0) - (o?.creditPaisa ?? 0);
      closingLiquidPaisa += (c?.debitPaisa ?? 0) - (c?.creditPaisa ?? 0);
    }

    return {
      startDate,
      endDate,
      openingLiquidPaisa,
      closingLiquidPaisa,
      days: Array.from(daysMap.values()),
      accountsById: Object.fromEntries(Array.from(accById.entries()).map(([k, v]) => [k, v.name])),
    };
  }

  async salaryAllocation(
    userId: string,
    periodLabel: string,
    mode: PeriodMode,
    startDate: string,
    endDate: string,
  ) {
    const accounts = await this.accountRepo.findByUser(userId, true);
    const openingTotals = await this.journalRepo.getAccountTotalsAsOf(userId, startDate, false);
    const closingTotals = await this.journalRepo.getAccountTotalsAsOf(userId, endDate, true);
    const pnl = await this.incomeStatement(userId, startDate, endDate);
    const anchor = await this.salaryAnchorService.findAnchorForPeriod(userId, startDate, endDate);
    const controls = await this.periodControlService.evaluate(
      userId,
      periodLabel,
      mode,
      startDate,
      endDate,
    );

    const salaryBasis = Money.fromPaisa(anchor.salaryAmountPaisa);
    const pct = (paisa: number) => Money.fromPaisa(paisa).percentOf(salaryBasis);

    let openingAssetsPaisa = 0;
    const closingAssets: {
      accountId: string;
      code: string;
      name: string;
      role?: string;
      balancePaisa: number;
      pctOfSalary: number | null;
    }[] = [];

    let dpsContributionsPaisa = 0;
    let closingCashPaisa = 0;
    let closingBankWalletPaisa = 0;
    let closingDpsPaisa = 0;
    let closingSuspensePaisa = 0;

    for (const acc of accounts) {
      if (acc.type !== 'ASSET') continue;
      const op = openingTotals.get(acc.id);
      const cl = closingTotals.get(acc.id);
      const opBal = (op?.debitPaisa ?? 0) - (op?.creditPaisa ?? 0);
      const clBal = (cl?.debitPaisa ?? 0) - (cl?.creditPaisa ?? 0);
      openingAssetsPaisa += opBal;

      if (acc.meta?.role === 'DPS') {
        dpsContributionsPaisa += clBal - opBal;
        closingDpsPaisa += clBal;
      } else if (acc.meta?.role === 'CASH') {
        closingCashPaisa += clBal;
      } else if (acc.meta?.role === 'SUSPENSE') {
        closingSuspensePaisa += clBal;
      } else {
        closingBankWalletPaisa += clBal;
      }

      if (clBal !== 0 || opBal !== 0) {
        closingAssets.push({
          accountId: acc.id,
          code: acc.code,
          name: acc.name,
          role: acc.meta?.role,
          balancePaisa: clBal,
          pctOfSalary: pct(clBal),
        });
      }
    }

    const totalSourcesPaisa = openingAssetsPaisa + pnl.totalIncomePaisa;
    const totalUsesPaisa =
      pnl.totalExpensePaisa +
      closingDpsPaisa +
      closingCashPaisa +
      closingBankWalletPaisa +
      closingSuspensePaisa;

    return {
      periodLabel,
      mode,
      startDate,
      endDate,
      salaryAnchor: {
        amountPaisa: anchor.salaryAmountPaisa,
        date: anchor.salaryDate,
        entryId: anchor.salaryEntry?.id ?? null,
        matchedBy: anchor.matchedBy,
      },
      sources: {
        openingAssetsPaisa,
        incomeBreakdown: pnl.income.map((i) => ({ ...i, pctOfSalary: pct(i.amountPaisa) })),
        totalIncomePaisa: pnl.totalIncomePaisa,
        totalSourcesPaisa,
      },
      uses: {
        expenseBreakdown: pnl.expenses.map((e) => ({ ...e, pctOfSalary: pct(e.amountPaisa) })),
        totalExpensePaisa: pnl.totalExpensePaisa,
        totalExpensePct: pct(pnl.totalExpensePaisa),
        dpsContributionsPaisa,
        closingDpsPaisa,
        dpsPct: pct(dpsContributionsPaisa),
        closingCashPaisa,
        cashPct: pct(closingCashPaisa),
        closingBankWalletPaisa,
        bankWalletPct: pct(closingBankWalletPaisa),
        closingSuspensePaisa,
        closingAssets,
        totalUsesPaisa,
      },
      differencePaisa: totalSourcesPaisa - totalUsesPaisa,
      controls,
    };
  }

  async netWorthSummary(userId: string, asOfDate: string) {
    const bs = await this.balanceSheet(userId, asOfDate);
    return {
      asOfDate,
      assets: bs.assets,
      liabilities: bs.liabilities,
      totalAssetsPaisa: bs.totalAssetsPaisa,
      totalLiabilitiesPaisa: bs.totalLiabilitiesPaisa,
      netWorthPaisa: bs.totalAssetsPaisa - bs.totalLiabilitiesPaisa,
    };
  }
}
