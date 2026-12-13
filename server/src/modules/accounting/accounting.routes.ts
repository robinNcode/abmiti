import { Router, Request, Response, NextFunction } from 'express';
import { body } from 'express-validator';
import { authenticate, validate } from '../../shared/middleware';
import { env } from '../../config/env';
import { AppError } from '../../shared/utils/errors';
import { accountingController } from './accounting.controller';

const router = Router();

const requireAccountingV2 = (_req: Request, _res: Response, next: NextFunction) => {
  if (!env.ACCOUNTING_V2) {
    return next(new AppError('Accounting V2 is disabled (set ACCOUNTING_V2=true)', 403));
  }
  next();
};

// Public/authenticated feature flag status
router.get('/status', accountingController.status);

router.use(authenticate, requireAccountingV2);

// Chart of Accounts
router.get('/accounts', accountingController.listAccounts);
router.post('/accounts/seed', accountingController.seedAccounts);
router.post(
  '/accounts',
  [
    body('code').isString().trim().notEmpty(),
    body('name').isString().trim().notEmpty(),
    body('type').isIn(['ASSET', 'LIABILITY', 'EQUITY', 'INCOME', 'EXPENSE']),
    validate,
  ],
  accountingController.createAccount,
);
router.patch('/accounts/:id', accountingController.updateAccount);

// Journal
router.get('/journal', accountingController.listJournal);
router.post(
  '/journal',
  [
    body('entryDate').isString().notEmpty(),
    body('description').isString().trim().notEmpty(),
    body('idempotencyKey').isString().trim().notEmpty(),
    body('lines').isArray({ min: 2 }),
    validate,
  ],
  accountingController.postJournal,
);
router.post('/journal/:id/reverse', accountingController.reverseJournal);
router.post(
  '/transfer',
  [
    body('fromAccountId').isString().notEmpty(),
    body('toAccountId').isString().notEmpty(),
    body('amount').notEmpty(),
    validate,
  ],
  accountingController.postTransfer,
);
router.post(
  '/opening-balances',
  [body('asOfDate').isString().notEmpty(), body('items').isArray({ min: 1 }), validate],
  accountingController.postOpeningBalances,
);

// Periods & Salary Rules
router.get('/periods', accountingController.listPeriods);
router.post('/periods/:id/lock', accountingController.lockPeriod);
router.get('/rules/salary', accountingController.getSalaryRule);
router.put('/rules/salary', accountingController.upsertSalaryRule);

// Ingestion & Review Queue
router.post('/ingest', accountingController.ingestEvents);
router.get('/review-queue', accountingController.listReviewQueue);
router.post('/review-queue/:eventId/classify', accountingController.classifyReviewEvent);

// Reports
router.get('/reports/trial-balance', accountingController.trialBalance);
router.get('/reports/income-statement', accountingController.incomeStatement);
router.get('/reports/balance-sheet', accountingController.balanceSheet);
router.get('/reports/ledger/:accountId', accountingController.generalLedger);
router.get('/reports/day-book', accountingController.dayBook);
router.get('/reports/salary-allocation', accountingController.salaryAllocation);
router.get('/reports/net-worth', accountingController.netWorth);

// Legacy Migration
router.post('/migrate/dry-run', accountingController.migrateDryRun);
router.post('/migrate/apply', accountingController.migrateApply);

export default router;
