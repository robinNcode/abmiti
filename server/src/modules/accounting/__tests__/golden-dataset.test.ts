import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  InMemoryJournalRepository,
  InMemoryLedgerAccountRepository,
  InMemoryPeriodRepository,
  InMemoryRecurringIncomeRuleRepository,
  InMemorySourceEventRepository,
} from '../../../infrastructure/repositories/memory/accounting.memory.repo';
import { PostingService } from '../services/posting.service';
import { TransferMatcher } from '../services/transfer-matcher.service';
import { OpeningBalanceService } from '../services/opening-balance.service';
import { SalaryAnchorService } from '../services/salary-anchor.service';
import { PeriodControlService } from '../services/period-control.service';
import { IngestionService } from '../services/ingestion.service';
import { AccountingReportService } from '../services/report.service';
import { Money } from '../domain/money';

function createStack() {
  const accountRepo = new InMemoryLedgerAccountRepository();
  const journalRepo = new InMemoryJournalRepository();
  const sourceEventRepo = new InMemorySourceEventRepository();
  const periodRepo = new InMemoryPeriodRepository();
  const ruleRepo = new InMemoryRecurringIncomeRuleRepository();

  const postingService = new PostingService(accountRepo, journalRepo, periodRepo);
  const transferMatcher = new TransferMatcher(24);
  const openingBalanceService = new OpeningBalanceService(accountRepo, postingService);
  const salaryAnchorService = new SalaryAnchorService(accountRepo, journalRepo, ruleRepo);
  const periodControlService = new PeriodControlService(
    accountRepo,
    journalRepo,
    sourceEventRepo,
    salaryAnchorService,
  );
  const ingestionService = new IngestionService(
    accountRepo,
    sourceEventRepo,
    postingService,
    transferMatcher,
    salaryAnchorService,
  );
  const reportService = new AccountingReportService(
    accountRepo,
    journalRepo,
    salaryAnchorService,
    periodControlService,
  );

  return {
    accountRepo,
    journalRepo,
    sourceEventRepo,
    periodRepo,
    ruleRepo,
    postingService,
    openingBalanceService,
    ingestionService,
    reportService,
  };
}

describe('Golden Dataset End-to-End Acceptance Test', () => {
  it('reproduces exact December 2026 ledger, reports, C1-C5 controls, and January 2027 rerun', async () => {
    const userId = 'golden-user';
    const stack = createStack();

    // Seed accounts & set recurring salary rule
    const accounts = await stack.postingService.ensureAccountsSeeded(userId);
    const byCode = new Map(accounts.map((a) => [a.code, a]));
    const bankAsia = byCode.get('1100')!;
    const brac = byCode.get('1110')!;
    const bkash = byCode.get('1200')!;
    const salaryIncome = byCode.get('4010')!;

    await stack.ruleRepo.upsert(userId, {
      accountId: bankAsia.id,
      incomeAccountId: salaryIncome.id,
      label: 'Salary',
      expectedAmountPaisa: null,
      tolerancePct: 15,
      windowStartDay: 1,
      windowEndDay: 15,
      detectionMode: 'LARGEST_CREDIT_IN_WINDOW',
      isActive: true,
    });

    // Derive opening balances from first SMS balance_after per account
    const openBankAsia = stack.openingBalanceService.deriveFromFirstEvent({
      accountId: bankAsia.id,
      firstBalanceAfterPaisa: Money.fromDecimalString('51702.25').paisa,
      firstDirection: 'CREDIT',
      firstAmountPaisa: Money.fromDecimalString('51667.00').paisa,
    });
    const openBrac = stack.openingBalanceService.deriveFromFirstEvent({
      accountId: brac.id,
      firstBalanceAfterPaisa: Money.fromDecimalString('8018.50').paisa,
      firstDirection: 'CREDIT',
      firstAmountPaisa: Money.fromDecimalString('8000.00').paisa,
    });
    const openBkash = stack.openingBalanceService.deriveFromFirstEvent({
      accountId: bkash.id,
      firstBalanceAfterPaisa: Money.fromDecimalString('2013.23').paisa,
      firstDirection: 'CREDIT',
      firstAmountPaisa: Money.fromDecimalString('2000.00').paisa,
    });

    assert.equal(openBankAsia, 3525);
    assert.equal(openBrac, 1850);
    assert.equal(openBkash, 1323);

    await stack.openingBalanceService.postOpeningBalances(
      userId,
      '2026-12-08',
      [
        { accountId: bankAsia.id, openingBalancePaisa: openBankAsia },
        { accountId: brac.id, openingBalancePaisa: openBrac },
        { accountId: bkash.id, openingBalancePaisa: openBkash },
      ],
      userId,
    );

    // Ingest all 12 golden events (including paired transfers)
    const ingestResult = await stack.ingestionService.ingestBatch([
      {
        userId,
        channel: 'SMS',
        sender: 'BankAsia',
        rawPayload: 'Bank Asia: BDT 51,667.00 credited, Bal: BDT 51,702.25',
        timestamp: '2026-12-09T15:56:00+06:00',
      },
      {
        userId,
        channel: 'SMS',
        sender: 'BankAsia',
        rawPayload: 'Bank Asia: BDT 1,000.00 transferred to A/C ***8323, Bal: BDT 50,702.25',
        timestamp: '2026-12-09T16:10:00+06:00',
      },
      {
        userId,
        channel: 'SMS',
        sender: 'BankAsia',
        rawPayload: 'Bank Asia: ৳5,000 উত্তোলন হয়েছে, Bal: 45,702.25',
        timestamp: '2026-12-09T18:00:00+06:00',
      },
      {
        userId,
        channel: 'SMS',
        sender: 'BankAsia',
        rawPayload: 'Bank Asia: ৳2,000 উত্তোলন হয়েছে, Bal: 43,702.25',
        timestamp: '2026-12-10T09:47:00+06:00',
      },
      {
        userId,
        channel: 'SMS',
        sender: 'bKash',
        rawPayload: 'bKash: Tk 2,000.00 deposit from iBanking, Bal: 2,013.23',
        timestamp: '2026-12-10T09:47:30+06:00',
      },
      {
        userId,
        channel: 'SMS',
        sender: 'bKash',
        rawPayload: 'bKash: recharge failed, Tk 300.00 returned (TrxID DLA8MJFM0A)',
        timestamp: '2026-12-10T09:51:00+06:00',
      },
      {
        userId,
        channel: 'SMS',
        sender: 'bKash',
        rawPayload: 'bKash: cashback Tk 25.00, Bal: 2,038.23',
        timestamp: '2026-12-10T09:51:30+06:00',
      },
      {
        userId,
        channel: 'SCREENSHOT',
        sender: 'bKash',
        rawPayload: 'বিকাশ মোবাইল রিচার্জ 01568201246 সময় 09:53am 10/12/26 ট্রানজেকশন আইডি DLA1MJIGOR পরিমাণ ৳300.00',
        timestamp: '2026-12-10T09:53:00+06:00',
      },
      {
        userId,
        channel: 'SMS',
        sender: 'BankAsia',
        rawPayload: 'Bank Asia: BDT 8,000.00 transfer + BDT 10.00 charge, Bal: 35,692.25',
        timestamp: '2026-12-10T10:08:00+06:00',
      },
      {
        userId,
        channel: 'SMS',
        sender: 'BRACBANK',
        rawPayload: 'BRAC Bank: BDT 8,000.00 credited from OTHER BANK, Bal: 8,018.50',
        timestamp: '2026-12-10T10:08:30+06:00',
      },
      {
        userId,
        channel: 'SMS',
        sender: 'BRACBANK',
        rawPayload: 'BRAC Bank: DPS installment BDT 5,000.00, Bal: 3,018.50',
        timestamp: '2026-12-11T10:00:00+06:00',
      },
      {
        userId,
        channel: 'SMS',
        sender: 'BankAsia',
        rawPayload: 'Bank Asia: ৳5,000 উত্তোলন হয়েছে, Bal: 30,692.25',
        timestamp: '2026-12-12T11:00:00+06:00',
      },
      {
        userId,
        channel: 'SMS',
        sender: 'BankAsia',
        rawPayload: 'Bank Asia: ৳15 উত্তোলন হয়েছে, Bal: 30,677.25',
        timestamp: '2026-12-12T11:01:00+06:00',
      },
      {
        userId,
        channel: 'SCREENSHOT',
        sender: 'bKash',
        rawPayload: 'বিকাশ সেন্ড মানি 01783377931 সময় 07:00pm 12/12/26 ট্রানজেকশন আইডি DLC9QJJ6B3 পরিমাণ ৳500.00 রেফারেন্স Wifi bill of December 2026',
        timestamp: '2026-12-12T19:00:00+06:00',
      },
    ]);

    assert.equal(ingestResult.reviewQueueCount, 0);

    // Idempotency check: re-ingesting the same batch must not create new entries
    const reingest = await stack.ingestionService.ingestBatch([
      {
        userId,
        channel: 'SMS',
        sender: 'BankAsia',
        rawPayload: 'Bank Asia: BDT 51,667.00 credited, Bal: BDT 51,702.25',
        timestamp: '2026-12-09T15:56:00+06:00',
      },
    ]);
    assert.equal(reingest.postedEntryIds.length, 0);

    // Assert Balance Sheet at 2026-12-13
    const bs = await stack.reportService.balanceSheet(userId, '2026-12-13');
    assert.equal(bs.isBalanced, true);
    assert.equal(bs.totalAssetsPaisa, 4993398); // 49,933.98
    assert.equal(bs.totalEquityPaisa, 4993398);
    assert.equal(bs.currentPeriodNetIncomePaisa, 4986700); // 49,867.00

    const assetByCode = new Map(bs.assets.map((a) => [a.code, a.balancePaisa]));
    assert.equal(assetByCode.get('1010'), 1000000); // Cash in Hand 10,000.00
    assert.equal(assetByCode.get('1100'), 3067725); // Bank Asia 30,677.25
    assert.equal(assetByCode.get('1110'), 301850);  // BRAC 3,018.50
    assert.equal(assetByCode.get('1200'), 123823);  // bKash 1,238.23
    assert.equal(assetByCode.get('1300'), 500000);  // DPS Savings 5,000.00
    assert.equal(assetByCode.get('1900') ?? 0, 0);  // Suspense 0.00

    // Assert P&L
    const pnl = await stack.reportService.incomeStatement(userId, '2026-12-01', '2026-12-31');
    assert.equal(pnl.totalIncomePaisa, 5169200);  // 51,692.00
    assert.equal(pnl.totalExpensePaisa, 182500);  // 1,825.00 (NOT ~26,825!)
    assert.equal(pnl.netIncomePaisa, 4986700);    // 49,867.00

    // Assert Trial Balance
    const tb = await stack.reportService.trialBalance(userId, '2026-12-13');
    assert.equal(tb.isBalanced, true);
    assert.equal(tb.totalDebitsPaisa, 5175898);   // 51,758.98
    assert.equal(tb.totalCreditsPaisa, 5175898);

    // Assert Salary Allocation + C1-C5
    const sa = await stack.reportService.salaryAllocation(
      userId,
      '2026-12',
      'SALARY_CYCLE',
      '2026-12-09',
      '2026-12-31',
    );
    assert.equal(sa.sources.totalSourcesPaisa, 5175898);
    assert.equal(sa.uses.totalUsesPaisa, 5175898);
    assert.equal(sa.differencePaisa, 0);
    assert.equal(sa.controls.allPassed, true);
    for (const chk of sa.controls.checks) {
      assert.equal(chk.status, 'PASS', `Expected ${chk.code} to PASS: ${chk.message}`);
    }

    // ── Rerun Test: Synthetic Month 2 (Jan 2027, different salary 62,500 on Jan 5) ──
    await stack.ingestionService.ingestBatch([
      {
        userId,
        channel: 'SMS',
        sender: 'BankAsia',
        rawPayload: 'Bank Asia: BDT 62,500.00 credited, Bal: BDT 93,177.25',
        timestamp: '2027-01-05T11:00:00+06:00',
      },
      {
        userId,
        channel: 'SMS',
        sender: 'BankAsia',
        rawPayload: 'Bank Asia: BDT 5,000.00 transfer, Bal: BDT 88,177.25',
        timestamp: '2027-01-10T10:00:00+06:00',
      },
      {
        userId,
        channel: 'SMS',
        sender: 'BRACBANK',
        rawPayload: 'BRAC Bank: BDT 5,000.00 credited from OTHER BANK, Bal: BDT 8,018.50',
        timestamp: '2027-01-10T10:01:00+06:00',
      },
      {
        userId,
        channel: 'SMS',
        sender: 'BRACBANK',
        rawPayload: 'BRAC Bank: DPS installment BDT 5,000.00, Bal: BDT 3,018.50',
        timestamp: '2027-01-11T10:00:00+06:00',
      },
    ]);

    // Check both CALENDAR and SALARY_CYCLE modes for Jan 2027
    const janCal = await stack.reportService.salaryAllocation(
      userId,
      '2027-01',
      'CALENDAR',
      '2027-01-01',
      '2027-01-31',
    );
    assert.equal(janCal.salaryAnchor.amountPaisa, 6250000);
    assert.equal(janCal.differencePaisa, 0);
    assert.equal(janCal.controls.allPassed, true);

    const janCycle = await stack.reportService.salaryAllocation(
      userId,
      '2027-01-cycle',
      'SALARY_CYCLE',
      '2027-01-05',
      '2027-02-04',
    );
    assert.equal(janCycle.salaryAnchor.amountPaisa, 6250000);
    assert.equal(janCycle.differencePaisa, 0);
    assert.equal(janCycle.controls.allPassed, true);
  });
});
