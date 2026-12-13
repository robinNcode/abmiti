import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  InMemoryJournalRepository,
  InMemoryLedgerAccountRepository,
  InMemoryPeriodRepository,
  InMemoryRecurringIncomeRuleRepository,
  InMemorySourceEventRepository,
} from '../../../infrastructure/repositories/memory/accounting.memory.repo';
import { JournalEntryAggregate } from '../domain/journal-entry';
import { buildSeedChartOfAccounts } from '../domain/seed-accounts';
import {
  IJournalRepository,
  ILedgerAccountRepository,
  IPeriodRepository,
  IRecurringIncomeRuleRepository,
  ISourceEventRepository,
} from '../../../shared/types/accounting.repositories';

export interface AccountingRepoBundle {
  accountRepo: ILedgerAccountRepository;
  journalRepo: IJournalRepository;
  sourceEventRepo: ISourceEventRepository;
  periodRepo: IPeriodRepository;
  ruleRepo: IRecurringIncomeRuleRepository;
}

export function runAccountingRepositoryContractTests(
  providerName: string,
  createBundle: () => AccountingRepoBundle,
  userId: string,
) {
  describe(`Accounting Repository Contract [${providerName}]`, () => {
    it('seeds and queries chart of accounts', async () => {
      const { accountRepo } = createBundle();
      const seed = buildSeedChartOfAccounts(userId);
      const created = await accountRepo.createMany(seed);
      assert.equal(created.length, seed.length);

      const bankAsia = await accountRepo.findByCode(userId, '1100');
      assert.ok(bankAsia);
      assert.equal(bankAsia.type, 'ASSET');
      assert.equal(bankAsia.normalSide, 'DEBIT');

      const updated = await accountRepo.update(userId, bankAsia.id, { name: 'Bank Asia Main' });
      assert.equal(updated?.name, 'Bank Asia Main');
    });

    it('enforces idempotency on concurrent journal postings', async () => {
      const { accountRepo, journalRepo } = createBundle();
      const [cash, salary] = await accountRepo.createMany([
        { userId, code: '1010', name: 'Cash', type: 'ASSET' },
        { userId, code: '4010', name: 'Salary', type: 'INCOME' },
      ]);

      const agg = JournalEntryAggregate.create({
        userId,
        entryDate: '2026-12-09',
        description: 'Salary',
        sourceType: 'SMS',
        idempotencyKey: 'concurrent-key-1',
        createdBy: userId,
        lines: [
          { accountId: cash.id, debitPaisa: 5166700, creditPaisa: 0 },
          { accountId: salary.id, debitPaisa: 0, creditPaisa: 5166700 },
        ],
      });

      const [r1, r2] = await Promise.all([
        journalRepo.postEntry(agg.entry),
        journalRepo.postEntry(agg.entry),
      ]);

      const dedupCount = [r1.deduplicated, r2.deduplicated].filter(Boolean).length;
      assert.equal(dedupCount, 1);

      const list = await journalRepo.findEntries(userId, {});
      assert.equal(list.total, 1);
    });

    it('computes exact account totals as of date', async () => {
      const { accountRepo, journalRepo } = createBundle();
      const [bank, expense] = await accountRepo.createMany([
        { userId, code: '1100', name: 'Bank', type: 'ASSET' },
        { userId, code: '5020', name: 'Food', type: 'EXPENSE' },
      ]);

      const e1 = JournalEntryAggregate.create({
        userId,
        entryDate: '2026-12-09',
        description: 'Lunch',
        sourceType: 'MANUAL',
        idempotencyKey: 'k-lunch-1',
        createdBy: userId,
        lines: [
          { accountId: expense.id, debitPaisa: 25000, creditPaisa: 0 },
          { accountId: bank.id, debitPaisa: 0, creditPaisa: 25000 },
        ],
      });
      await journalRepo.postEntry(e1.entry);

      const totals = await journalRepo.getAccountTotalsAsOf(userId, '2026-12-09', true);
      assert.equal(totals.get(expense.id)?.debitPaisa, 25000);
      assert.equal(totals.get(bank.id)?.creditPaisa, 25000);

      const before = await journalRepo.getAccountTotalsAsOf(userId, '2026-12-09', false);
      assert.equal(before.size, 0);
    });

    it('deduplicates source events by payloadHash and tracks periods & rules', async () => {
      const { accountRepo, sourceEventRepo, periodRepo, ruleRepo } = createBundle();
      const [bank, salary] = await accountRepo.createMany([
        { userId, code: '1100', name: 'Bank Asia', type: 'ASSET' },
        { userId, code: '4010', name: 'Salary', type: 'INCOME' },
      ]);

      const ev1 = await sourceEventRepo.createOrGetByHash({
        userId,
        channel: 'SMS',
        sender: 'BankAsia',
        rawPayload: 'BDT 51667 Credited',
        payloadHash: 'hash-1',
        parsedJson: null,
        parseStatus: 'PARSED',
        confidence: 'high',
        linkedEntryIds: [],
        eventTimestamp: new Date('2026-12-09T09:56:00Z'),
      });
      const ev2 = await sourceEventRepo.createOrGetByHash({
        userId,
        channel: 'SMS',
        sender: 'BankAsia',
        rawPayload: 'BDT 51667 Credited',
        payloadHash: 'hash-1',
        parsedJson: null,
        parseStatus: 'PARSED',
        confidence: 'high',
        linkedEntryIds: [],
        eventTimestamp: new Date('2026-12-09T09:56:00Z'),
      });
      assert.equal(ev1.deduplicated, false);
      assert.equal(ev2.deduplicated, true);

      const period = await periodRepo.upsertPeriod({
        userId,
        mode: 'CALENDAR',
        label: '2026-12',
        startDate: '2026-12-01',
        endDate: '2026-12-31',
        status: 'OPEN',
        salaryEntryId: null,
      });
      const locked = await periodRepo.setStatus(userId, period.id, 'LOCKED');
      assert.equal(locked?.status, 'LOCKED');

      const rule = await ruleRepo.upsert(userId, {
        accountId: bank.id,
        incomeAccountId: salary.id,
        label: 'Salary',
        expectedAmountPaisa: 5166700,
        tolerancePct: 15,
        windowStartDay: 1,
        windowEndDay: 15,
        detectionMode: 'BOTH',
        isActive: true,
      });
      assert.equal(rule.expectedAmountPaisa, 5166700);
    });
  });
}

runAccountingRepositoryContractTests(
  'InMemory',
  () => ({
    accountRepo: new InMemoryLedgerAccountRepository(),
    journalRepo: new InMemoryJournalRepository(),
    sourceEventRepo: new InMemorySourceEventRepository(),
    periodRepo: new InMemoryPeriodRepository(),
    ruleRepo: new InMemoryRecurringIncomeRuleRepository(),
  }),
  'contract-user-1',
);
