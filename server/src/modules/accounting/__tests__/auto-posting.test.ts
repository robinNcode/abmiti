import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  InMemoryJournalRepository,
  InMemoryLedgerAccountRepository,
  InMemoryPeriodRepository,
  InMemoryRecurringIncomeRuleRepository,
  InMemorySourceEventRepository,
} from '../../../infrastructure/repositories/memory/accounting.memory.repo';
import { getDefaultAccountingConfig } from '../services/accounting-config.service';
import { AutoPostingService } from '../services/auto-posting.service';
import { PostingService } from '../services/posting.service';
import { SalaryAnchorService } from '../services/salary-anchor.service';
import { PeriodControlService } from '../services/period-control.service';
import { AccountingReportService } from '../services/report.service';

function createAutoStack() {
  const accountRepo = new InMemoryLedgerAccountRepository();
  const journalRepo = new InMemoryJournalRepository();
  const periodRepo = new InMemoryPeriodRepository();
  const ruleRepo = new InMemoryRecurringIncomeRuleRepository();
  const sourceEventRepo = new InMemorySourceEventRepository();

  const postingService = new PostingService(accountRepo, journalRepo, periodRepo);
  const autoPosting = new AutoPostingService(
    accountRepo,
    journalRepo,
    periodRepo,
    ruleRepo,
    postingService,
    async () => getDefaultAccountingConfig(),
  );
  const salaryAnchor = new SalaryAnchorService(accountRepo, journalRepo, ruleRepo);
  const controls = new PeriodControlService(accountRepo, journalRepo, sourceEventRepo, salaryAnchor);
  const reports = new AccountingReportService(accountRepo, journalRepo, salaryAnchor, controls);

  return { accountRepo, journalRepo, autoPosting, reports };
}

describe('AutoPostingService (Admin-configured automatic double-entry)', () => {
  it('auto-posts income, expense, savings, update, delete, and transfer without manual Dr/Cr', async () => {
    const userId = 'auto-user-1';
    const { accountRepo, autoPosting, reports } = createAutoStack();

    // 1. User logs normal Salary income via Bank
    await autoPosting.postForEntry(
      userId,
      { id: 'e-1', type: 'income', amount: 50000, source: 'bank', date: '2026-12-09', note: 'Dec Salary' },
      'Salary',
    );

    // 2. User logs normal Food expense via Cash
    await autoPosting.postForEntry(
      userId,
      { id: 'e-2', type: 'expense', amount: 1200, source: 'cash', date: '2026-12-10', note: 'Groceries' },
      'Food',
    );

    // 3. User logs DPS savings via Bank (must NOT be an expense)
    await autoPosting.postForEntry(
      userId,
      { id: 'e-3', type: 'savings', amount: 5000, source: 'bank', date: '2026-12-11', note: 'DPS' },
      'Bank Savings',
    );

    // 4. User updates Food expense from 1200 -> 1500
    await autoPosting.updateForEntry(
      userId,
      { id: 'e-2', type: 'expense', amount: 1500, source: 'cash', date: '2026-12-10', note: 'Groceries' },
      'Food',
    );

    // 5. User records Bank -> bKash transfer (2000 + 10 fee)
    const bankAcc = (await accountRepo.findByCode(userId, '1100'))!;
    const bkashAcc = (await accountRepo.findByCode(userId, '1200'))!;
    await autoPosting.postTransfer(userId, {
      fromAccountId: bankAcc.id,
      toAccountId: bkashAcc.id,
      amountPaisa: 200000,
      feePaisa: 1000,
      entryDate: '2026-12-12',
      idempotencyKey: 'tr-1',
    });

    const pnl = await reports.incomeStatement(userId, '2026-12-01', '2026-12-31');
    assert.equal(pnl.totalIncomePaisa, 5000000);
    assert.equal(pnl.totalExpensePaisa, 151000); // 1500 food + 10 fee (NOT 5000 DPS, NOT 2000 transfer)

    const tb = await reports.trialBalance(userId, '2026-12-31');
    assert.equal(tb.isBalanced, true);

    // 6. Delete Food expense -> reverses it cleanly
    await autoPosting.reverseForEntry(userId, 'e-2', 'Entry deleted');
    const pnlAfterDelete = await reports.incomeStatement(userId, '2026-12-01', '2026-12-31');
    assert.equal(pnlAfterDelete.totalExpensePaisa, 1000); // Only 10 BDT fee remains
  });
});
