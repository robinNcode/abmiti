import { Request, Response } from 'express';
import { container } from '../../container';
import { env } from '../../config/env';
import { sendCreated, sendSuccess } from '../../shared/utils/response';
import { AppError, NotFoundError } from '../../shared/utils/errors';
import { Money } from './domain/money';
import { PeriodMode } from './domain/types';
import { PostingService } from './services/posting.service';
import { TransferMatcher } from './services/transfer-matcher.service';
import { OpeningBalanceService } from './services/opening-balance.service';
import { SalaryAnchorService } from './services/salary-anchor.service';
import { PeriodControlService } from './services/period-control.service';
import { IngestionService } from './services/ingestion.service';
import { AccountingReportService } from './services/report.service';
import { LegacyMigrationService } from './services/migration.service';
import { createAutoPostingService } from './services/auto-posting.service';

function buildServices() {
  const postingService = new PostingService(
    container.ledgerAccountRepo,
    container.journalRepo,
    container.periodRepo,
  );
  const transferMatcher = new TransferMatcher(env.TRANSFER_MATCH_WINDOW_HOURS);
  const openingBalanceService = new OpeningBalanceService(
    container.ledgerAccountRepo,
    postingService,
  );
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
    transferMatcher,
    salaryAnchorService,
  );
  const reportService = new AccountingReportService(
    container.ledgerAccountRepo,
    container.journalRepo,
    salaryAnchorService,
    periodControlService,
  );
  const migrationService = new LegacyMigrationService(postingService);

  return {
    postingService,
    openingBalanceService,
    salaryAnchorService,
    periodControlService,
    ingestionService,
    reportService,
    migrationService,
  };
}

function sendCsvOrJson(
  req: Request,
  res: Response,
  filename: string,
  headers: string[],
  rows: (string | number)[][],
  jsonData: unknown,
) {
  if (req.query.format === 'csv') {
    const csv = [
      headers.join(','),
      ...rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')),
    ].join('\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.status(200).send(csv);
    return;
  }
  sendSuccess(res, jsonData);
}

export const accountingController = {
  status(_req: Request, res: Response) {
    res.setHeader('Cache-Control', 'no-store');
    sendSuccess(res, { enabled: env.ACCOUNTING_V2 });
  },

  async listAccounts(req: Request, res: Response) {
    const userId = req.user!.userId;
    const { accounts } = await createAutoPostingService().ensureUserConfigured(userId);
    const activeOnly = req.query.includeInactive !== 'true';
    sendSuccess(res, activeOnly ? accounts.filter((a) => a.isActive) : accounts);
  },

  async createAccount(req: Request, res: Response) {
    const userId = req.user!.userId;
    const account = await container.ledgerAccountRepo.create({
      userId,
      code: req.body.code,
      name: req.body.name,
      type: req.body.type,
      parentId: req.body.parentId ?? null,
      meta: req.body.meta ?? {},
    });
    sendCreated(res, account);
  },

  async updateAccount(req: Request, res: Response) {
    const userId = req.user!.userId;
    const updated = await container.ledgerAccountRepo.update(userId, req.params.id, {
      name: req.body.name,
      parentId: req.body.parentId,
      isActive: req.body.isActive,
      meta: req.body.meta,
    });
    if (!updated) throw new NotFoundError('Ledger account');
    sendSuccess(res, updated);
  },

  async seedAccounts(req: Request, res: Response) {
    const { postingService } = buildServices();
    const accounts = await postingService.ensureAccountsSeeded(req.user!.userId);
    sendSuccess(res, accounts);
  },

  async listJournal(req: Request, res: Response) {
    const userId = req.user!.userId;
    const result = await container.journalRepo.findEntries(userId, {
      startDate: req.query.startDate as string | undefined,
      endDate: req.query.endDate as string | undefined,
      accountId: req.query.accountId as string | undefined,
      status: req.query.status as any,
      sourceType: req.query.sourceType as any,
      page: req.query.page ? Number(req.query.page) : 1,
      limit: req.query.limit ? Number(req.query.limit) : 50,
    });
    sendSuccess(res, result);
  },

  async postJournal(req: Request, res: Response) {
    const userId = req.user!.userId;
    const { postingService } = buildServices();
    const lines = (req.body.lines as Array<{ accountId: string; debit?: number | string; credit?: number | string; memo?: string }>).map(
      (l) => ({
        accountId: l.accountId,
        debitPaisa: l.debit ? Money.fromStorage(l.debit).paisa : 0,
        creditPaisa: l.credit ? Money.fromStorage(l.credit).paisa : 0,
        memo: l.memo ?? '',
      }),
    );

    const { entry, deduplicated } = await postingService.post({
      userId,
      entryDate: req.body.entryDate,
      description: req.body.description,
      sourceType: req.body.sourceType ?? 'MANUAL',
      idempotencyKey: req.body.idempotencyKey,
      createdBy: userId,
      lines,
    });
    if (deduplicated) {
      sendSuccess(res, { entry, deduplicated: true });
      return;
    }
    sendCreated(res, { entry, deduplicated: false });
  },

  async reverseJournal(req: Request, res: Response) {
    const userId = req.user!.userId;
    const { postingService } = buildServices();
    const reversal = await postingService.reverse(
      userId,
      req.params.id,
      req.body.reason ?? 'User reversal',
      userId,
      req.body.reversalDate,
    );
    sendCreated(res, reversal);
  },

  async postOpeningBalances(req: Request, res: Response) {
    const userId = req.user!.userId;
    const { openingBalanceService } = buildServices();
    const items = (req.body.items as Array<{ accountId: string; amount: number | string; memo?: string }>).map(
      (i) => ({
        accountId: i.accountId,
        openingBalancePaisa: Money.fromStorage(i.amount).paisa,
        memo: i.memo,
      }),
    );
    const entry = await openingBalanceService.postOpeningBalances(
      userId,
      req.body.asOfDate,
      items,
      userId,
    );
    sendCreated(res, entry);
  },

  async listPeriods(req: Request, res: Response) {
    const mode = req.query.mode as PeriodMode | undefined;
    const periods = await container.periodRepo.findByUser(req.user!.userId, mode);
    sendSuccess(res, periods);
  },

  async lockPeriod(req: Request, res: Response) {
    const period = await container.periodRepo.setStatus(req.user!.userId, req.params.id, 'LOCKED');
    if (!period) throw new NotFoundError('Period');
    sendSuccess(res, period);
  },

  async getSalaryRule(req: Request, res: Response) {
    const rules = await container.recurringIncomeRuleRepo.findActiveByUser(req.user!.userId);
    sendSuccess(res, rules[0] ?? null);
  },

  async upsertSalaryRule(req: Request, res: Response) {
    const rule = await container.recurringIncomeRuleRepo.upsert(req.user!.userId, {
      accountId: req.body.accountId,
      incomeAccountId: req.body.incomeAccountId,
      label: req.body.label ?? 'Salary',
      expectedAmountPaisa: req.body.expectedAmount ? Money.fromStorage(req.body.expectedAmount).paisa : null,
      tolerancePct: Number(req.body.tolerancePct ?? 15),
      windowStartDay: Number(req.body.windowStartDay ?? 1),
      windowEndDay: Number(req.body.windowEndDay ?? 15),
      detectionMode: req.body.detectionMode ?? 'LARGEST_CREDIT_IN_WINDOW',
      isActive: true,
    });
    sendSuccess(res, rule);
  },

  async ingestEvents(req: Request, res: Response) {
    const userId = req.user!.userId;
    const { ingestionService } = buildServices();
    const eventsInput = Array.isArray(req.body.events) ? req.body.events : [req.body];
    const result = await ingestionService.ingestBatch(
      eventsInput.map((e: any) => ({
        userId,
        channel: e.channel ?? 'SMS',
        sender: e.sender ?? 'SMS',
        rawPayload: e.rawPayload,
        timestamp: e.timestamp ?? new Date(),
        overrideParsed: e.overrideParsed,
      })),
    );
    sendCreated(res, result);
  },

  async listReviewQueue(req: Request, res: Response) {
    const events = await container.sourceEventRepo.findByStatus(req.user!.userId, 'NEEDS_REVIEW');
    sendSuccess(res, events);
  },

  async classifyReviewEvent(req: Request, res: Response) {
    const userId = req.user!.userId;
    const event = await container.sourceEventRepo.findById(userId, req.params.eventId);
    if (!event) throw new NotFoundError('Source event');

    const { postingService } = buildServices();
    const accounts = await postingService.ensureAccountsSeeded(userId);
    const suspenseAcc = accounts.find((a) => a.code === '1900')!;
    const targetAccountId = req.body.targetAccountId as string;

    if (event.linkedEntryIds.length > 0) {
      const { replacement } = await postingService.reclassify(
        userId,
        event.linkedEntryIds[0],
        suspenseAcc.id,
        targetAccountId,
        req.body.reason ?? 'Classified from Review Queue',
        userId,
      );
      const updated = await container.sourceEventRepo.updateParseOutcome(userId, event.id, {
        parseStatus: 'PARSED',
        linkedEntryIds: [...event.linkedEntryIds, replacement.id],
      });
      sendSuccess(res, updated);
      return;
    }

    if (!req.body.assetAccountId || !req.body.amount) {
      throw new AppError('assetAccountId and amount are required for unposted review events', 400);
    }
    const amtPaisa = Money.fromStorage(req.body.amount).paisa;
    const isIncome = req.body.direction === 'CREDIT';
    const { entry } = await postingService.post({
      userId,
      entryDate: event.eventTimestamp.toISOString().slice(0, 10),
      description: req.body.description ?? event.rawPayload.slice(0, 80),
      sourceType: event.channel === 'SCREENSHOT' ? 'SCREENSHOT' : 'SMS',
      sourceEventId: event.id,
      idempotencyKey: `review:${event.id}`,
      createdBy: userId,
      lines: isIncome
        ? [
            { accountId: req.body.assetAccountId, debitPaisa: amtPaisa, creditPaisa: 0 },
            { accountId: targetAccountId, debitPaisa: 0, creditPaisa: amtPaisa },
          ]
        : [
            { accountId: targetAccountId, debitPaisa: amtPaisa, creditPaisa: 0 },
            { accountId: req.body.assetAccountId, debitPaisa: 0, creditPaisa: amtPaisa },
          ],
    });
    const updated = await container.sourceEventRepo.updateParseOutcome(userId, event.id, {
      parseStatus: 'PARSED',
      linkedEntryIds: [entry.id],
    });
    sendSuccess(res, updated);
  },

  async trialBalance(req: Request, res: Response) {
    const asOfDate = (req.query.asOfDate as string) ?? new Date().toISOString().slice(0, 10);
    const { reportService } = buildServices();
    const data = await reportService.trialBalance(req.user!.userId, asOfDate);
    sendCsvOrJson(
      req,
      res,
      `trial-balance-${asOfDate}.csv`,
      ['Code', 'Account', 'Type', 'Debit (BDT)', 'Credit (BDT)'],
      data.rows.map((r) => [
        r.code,
        r.name,
        r.type,
        Money.fromPaisa(r.debitPaisa).toDecimalString(),
        Money.fromPaisa(r.creditPaisa).toDecimalString(),
      ]),
      data,
    );
  },

  async incomeStatement(req: Request, res: Response) {
    const today = new Date();
    const startDate =
      (req.query.startDate as string) ??
      new Date(today.getFullYear(), today.getMonth(), 1).toISOString().slice(0, 10);
    const endDate =
      (req.query.endDate as string) ??
      new Date(today.getFullYear(), today.getMonth() + 1, 0).toISOString().slice(0, 10);
    const { reportService } = buildServices();
    const data = await reportService.incomeStatement(req.user!.userId, startDate, endDate);
    sendCsvOrJson(
      req,
      res,
      `income-statement-${startDate}-to-${endDate}.csv`,
      ['Section', 'Code', 'Account', 'Amount (BDT)'],
      [
        ...data.income.map((i) => ['INCOME', i.code, i.name, Money.fromPaisa(i.amountPaisa).toDecimalString()]),
        ...data.expenses.map((e) => ['EXPENSE', e.code, e.name, Money.fromPaisa(e.amountPaisa).toDecimalString()]),
      ],
      data,
    );
  },

  async balanceSheet(req: Request, res: Response) {
    const asOfDate = (req.query.asOfDate as string) ?? new Date().toISOString().slice(0, 10);
    const { reportService } = buildServices();
    const data = await reportService.balanceSheet(req.user!.userId, asOfDate);
    sendCsvOrJson(
      req,
      res,
      `balance-sheet-${asOfDate}.csv`,
      ['Section', 'Code', 'Account', 'Balance (BDT)'],
      [
        ...data.assets.map((a) => ['ASSET', a.code, a.name, Money.fromPaisa(a.balancePaisa).toDecimalString()]),
        ...data.liabilities.map((l) => ['LIABILITY', l.code, l.name, Money.fromPaisa(l.balancePaisa).toDecimalString()]),
        ...data.equity.map((eq) => ['EQUITY', eq.code, eq.name, Money.fromPaisa(eq.balancePaisa).toDecimalString()]),
      ],
      data,
    );
  },

  async generalLedger(req: Request, res: Response) {
    const today = new Date();
    const startDate =
      (req.query.startDate as string) ??
      new Date(today.getFullYear(), today.getMonth(), 1).toISOString().slice(0, 10);
    const endDate = (req.query.endDate as string) ?? today.toISOString().slice(0, 10);
    const { reportService } = buildServices();
    const data = await reportService.generalLedger(
      req.user!.userId,
      req.params.accountId,
      startDate,
      endDate,
    );
    sendCsvOrJson(
      req,
      res,
      `ledger-${data.account.code}-${startDate}-to-${endDate}.csv`,
      ['Date', 'Memo', 'Debit (BDT)', 'Credit (BDT)', 'Running Balance (BDT)'],
      data.lines.map((l) => [
        l.entryDate,
        l.memo,
        Money.fromPaisa(l.debitPaisa).toDecimalString(),
        Money.fromPaisa(l.creditPaisa).toDecimalString(),
        Money.fromPaisa(l.runningBalancePaisa).toDecimalString(),
      ]),
      data,
    );
  },

  async dayBook(req: Request, res: Response) {
    const today = new Date();
    const startDate =
      (req.query.startDate as string) ??
      new Date(today.getFullYear(), today.getMonth(), 1).toISOString().slice(0, 10);
    const endDate = (req.query.endDate as string) ?? today.toISOString().slice(0, 10);
    const { reportService } = buildServices();
    const data = await reportService.dayBook(req.user!.userId, startDate, endDate);
    sendSuccess(res, data);
  },

  async salaryAllocation(req: Request, res: Response) {
    const today = new Date();
    const mode = ((req.query.mode as string) === 'CALENDAR' ? 'CALENDAR' : 'SALARY_CYCLE') as PeriodMode;
    const startDate =
      (req.query.startDate as string) ??
      new Date(today.getFullYear(), today.getMonth(), 1).toISOString().slice(0, 10);
    const endDate =
      (req.query.endDate as string) ??
      new Date(today.getFullYear(), today.getMonth() + 1, 0).toISOString().slice(0, 10);
    const label = (req.query.label as string) ?? startDate.slice(0, 7);
    const { reportService } = buildServices();
    const data = await reportService.salaryAllocation(req.user!.userId, label, mode, startDate, endDate);
    sendSuccess(res, data);
  },

  async netWorth(req: Request, res: Response) {
    const asOfDate = (req.query.asOfDate as string) ?? new Date().toISOString().slice(0, 10);
    const { reportService } = buildServices();
    const data = await reportService.netWorthSummary(req.user!.userId, asOfDate);
    sendSuccess(res, data);
  },

  async postTransfer(req: Request, res: Response) {
    const userId = req.user!.userId;
    const result = await createAutoPostingService().postTransfer(userId, {
      fromAccountId: req.body.fromAccountId,
      toAccountId: req.body.toAccountId,
      amountPaisa: Money.fromStorage(req.body.amount).paisa,
      feePaisa: req.body.fee ? Money.fromStorage(req.body.fee).paisa : 0,
      entryDate: req.body.entryDate ?? new Date().toISOString().slice(0, 10),
      description: req.body.description,
      idempotencyKey: req.body.idempotencyKey ?? `transfer:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`,
    });
    sendCreated(res, result);
  },

  async migrateDryRun(req: Request, res: Response) {
    const { migrationService } = buildServices();
    const report = await migrationService.run(req.user!.userId, false);
    sendSuccess(res, report);
  },

  async migrateApply(req: Request, res: Response) {
    const { migrationService } = buildServices();
    const report = await migrationService.run(req.user!.userId, true);
    sendSuccess(res, report);
  },
};
