/**
 * Golden Dataset Seeder (for testing & verification).
 * Seeds the December 2026 Golden Dataset (opening balances 66.98 + all 12 events)
 * for a target user (`--email=you@example.com` or the first non-admin user in `users`).
 *
 * Requires `npm run build` first.
 * Usage: node scripts/seed-golden-dataset.js [--email=user@example.com]
 */
const fs = require('fs');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');
for (const envFile of [path.join(rootDir, '.env'), path.join(rootDir, '.env.production')]) {
  if (!fs.existsSync(envFile)) continue;
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const idx = trimmed.indexOf('=');
    if (idx === -1) continue;
    const key = trimmed.slice(0, idx).trim();
    const val = trimmed.slice(idx + 1).trim().replace(/^['"]|['"]$/g, '');
    if (!process.env[key]) process.env[key] = val;
  }
}

const emailArg = process.argv.find((a) => a.startsWith('--email='))?.split('=')[1];

async function main() {
  const { connectDB } = require('../dist/config/database');
  const { env } = require('../dist/config/env');
  const { container } = require('../dist/container');
  const { Money } = require('../dist/modules/accounting/domain/money');
  const { PostingService } = require('../dist/modules/accounting/services/posting.service');
  const { TransferMatcher } = require('../dist/modules/accounting/services/transfer-matcher.service');
  const { OpeningBalanceService } = require('../dist/modules/accounting/services/opening-balance.service');
  const { SalaryAnchorService } = require('../dist/modules/accounting/services/salary-anchor.service');
  const { PeriodControlService } = require('../dist/modules/accounting/services/period-control.service');
  const { IngestionService } = require('../dist/modules/accounting/services/ingestion.service');
  const { AccountingReportService } = require('../dist/modules/accounting/services/report.service');
  const { createAutoPostingService } = require('../dist/modules/accounting/services/auto-posting.service');

  await connectDB();

  let userId = null;
  let userEmail = emailArg || '';
  if (env.DB_PROVIDER === 'mongodb') {
    const { User } = require('../dist/modules/auth/auth.model');
    const q = emailArg ? { email: emailArg } : { userType: 'user' };
    const doc = await User.findOne(q).lean();
    if (doc) {
      userId = String(doc._id);
      userEmail = doc.email;
    }
  } else {
    const { getMySQLPool } = require('../dist/infrastructure/database/mysql/connection');
    const [rows] = emailArg
      ? await getMySQLPool().query('SELECT id, email FROM users WHERE email = ? LIMIT 1', [emailArg])
      : await getMySQLPool().query("SELECT id, email FROM users WHERE user_type = 'user' LIMIT 1");
    if (rows[0]) {
      userId = rows[0].id;
      userEmail = rows[0].email;
    }
  }

  if (!userId) {
    console.error('No target user found. Register a user or pass --email=<user_email>.');
    process.exit(1);
  }

  console.log(`Seeding golden dataset for user ${userEmail} (${userId})...`);

  const { accounts } = await createAutoPostingService().ensureUserConfigured(userId);
  const byCode = new Map(accounts.map((a) => [a.code, a]));
  const bankAsia = byCode.get('1100');
  const brac = byCode.get('1110');
  const bkash = byCode.get('1200');

  const postingService = new PostingService(
    container.ledgerAccountRepo,
    container.journalRepo,
    container.periodRepo,
  );
  const openingBalanceService = new OpeningBalanceService(container.ledgerAccountRepo, postingService);
  const salaryAnchorService = new SalaryAnchorService(
    container.ledgerAccountRepo,
    container.journalRepo,
    container.recurringIncomeRuleRepo,
  );
  const periodControlService = new PeriodControlService(
    container.ledgerAccountRepo,
    container.journalRepo,
    container.sourceEventRepo,
    salaryAnchorService,
  );
  const ingestionService = new IngestionService(
    container.ledgerAccountRepo,
    container.sourceEventRepo,
    postingService,
    new TransferMatcher(24),
    salaryAnchorService,
  );
  const reportService = new AccountingReportService(
    container.ledgerAccountRepo,
    container.journalRepo,
    salaryAnchorService,
    periodControlService,
  );

  // Opening balances as of 2026-12-08
  await openingBalanceService.postOpeningBalances(
    userId,
    '2026-12-08',
    [
      { accountId: bankAsia.id, openingBalancePaisa: 3525 },
      { accountId: brac.id, openingBalancePaisa: 1850 },
      { accountId: bkash.id, openingBalancePaisa: 1323 },
    ],
    userId,
  );

  // 12 golden events
  await ingestionService.ingestBatch([
    { userId, channel: 'SMS', sender: 'BankAsia', rawPayload: 'Bank Asia: BDT 51,667.00 credited, Bal: BDT 51,702.25', timestamp: '2026-12-09T15:56:00+06:00' },
    { userId, channel: 'SMS', sender: 'BankAsia', rawPayload: 'Bank Asia: BDT 1,000.00 transferred to A/C ***8323, Bal: BDT 50,702.25', timestamp: '2026-12-09T16:10:00+06:00' },
    { userId, channel: 'SMS', sender: 'BankAsia', rawPayload: 'Bank Asia: ৳5,000 উত্তোলন হয়েছে, Bal: 45,702.25', timestamp: '2026-12-09T18:00:00+06:00' },
    { userId, channel: 'SMS', sender: 'BankAsia', rawPayload: 'Bank Asia: ৳2,000 উত্তোলন হয়েছে, Bal: 43,702.25', timestamp: '2026-12-10T09:47:00+06:00' },
    { userId, channel: 'SMS', sender: 'bKash', rawPayload: 'bKash: Tk 2,000.00 deposit from iBanking, Bal: 2,013.23', timestamp: '2026-12-10T09:47:30+06:00' },
    { userId, channel: 'SMS', sender: 'bKash', rawPayload: 'bKash: recharge failed, Tk 300.00 returned (TrxID DLA8MJFM0A)', timestamp: '2026-12-10T09:51:00+06:00' },
    { userId, channel: 'SMS', sender: 'bKash', rawPayload: 'bKash: cashback Tk 25.00, Bal: 2,038.23', timestamp: '2026-12-10T09:51:30+06:00' },
    { userId, channel: 'SCREENSHOT', sender: 'bKash', rawPayload: 'বিকাশ মোবাইল রিচার্জ 01568201246 সময় 09:53am 10/12/26 ট্রানজেকশন আইডি DLA1MJIGOR পরিমাণ ৳300.00', timestamp: '2026-12-10T09:53:00+06:00' },
    { userId, channel: 'SMS', sender: 'BankAsia', rawPayload: 'Bank Asia: BDT 8,000.00 transfer + BDT 10.00 charge, Bal: 35,692.25', timestamp: '2026-12-10T10:08:00+06:00' },
    { userId, channel: 'SMS', sender: 'BRACBANK', rawPayload: 'BRAC Bank: BDT 8,000.00 credited from OTHER BANK, Bal: 8,018.50', timestamp: '2026-12-10T10:08:30+06:00' },
    { userId, channel: 'SMS', sender: 'BRACBANK', rawPayload: 'BRAC Bank: DPS installment BDT 5,000.00, Bal: 3,018.50', timestamp: '2026-12-11T10:00:00+06:00' },
    { userId, channel: 'SMS', sender: 'BankAsia', rawPayload: 'Bank Asia: ৳5,000 উত্তোলন হয়েছে, Bal: 30,692.25', timestamp: '2026-12-12T11:00:00+06:00' },
    { userId, channel: 'SMS', sender: 'BankAsia', rawPayload: 'Bank Asia: ৳15 উত্তোলন হয়েছে, Bal: 30,677.25', timestamp: '2026-12-12T11:01:00+06:00' },
    { userId, channel: 'SCREENSHOT', sender: 'bKash', rawPayload: 'বিকাশ সেন্ড মানি 01783377931 সময় 07:00pm 12/12/26 ট্রানজেকশন আইডি DLC9QJJ6B3 পরিমাণ ৳500.00 রেফারেন্স Wifi bill of December 2026', timestamp: '2026-12-12T19:00:00+06:00' },
  ]);

  const sa = await reportService.salaryAllocation(userId, '2026-12', 'SALARY_CYCLE', '2026-12-09', '2026-12-31');
  const bs = await reportService.balanceSheet(userId, '2026-12-13');
  console.log('Golden dataset seeded!');
  console.log('  Total Assets:', Money.fromPaisa(bs.totalAssetsPaisa).toDecimalString());
  console.log('  Sources = Uses diff:', Money.fromPaisa(sa.differencePaisa).toDecimalString());
  console.log('  Controls C1-C5:', sa.controls.checks.map((c) => `${c.code}:${c.status}`).join(', '));
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
