import { env } from './config/env';

// MongoDB repositories
import { MongoUserRepository }     from './infrastructure/repositories/mongodb/user.mongo.repo';
import { MongoCategoryRepository } from './infrastructure/repositories/mongodb/category.mongo.repo';
import { MongoEntryRepository }    from './infrastructure/repositories/mongodb/entry.mongo.repo';
import { MongoAccountRepository }  from './infrastructure/repositories/mongodb/account.mongo.repo';
import { MongoSummaryRepository }  from './infrastructure/repositories/mongodb/summary.mongo.repo';
import { MongoBudgetRepository }   from './infrastructure/repositories/mongodb/budget.mongo.repo';
import { MongoPayableRepository }  from './infrastructure/repositories/mongodb/payable.mongo.repo';
import { MongoReceivableRepository } from './infrastructure/repositories/mongodb/receivable.mongo.repo';
import { MongoMcpTokenRepository } from './infrastructure/repositories/mongodb/mcp-token.mongo.repo';
import {
  MongoLedgerAccountRepository,
  MongoJournalRepository,
  MongoSourceEventRepository,
  MongoPeriodRepository,
  MongoRecurringIncomeRuleRepository,
} from './infrastructure/repositories/mongodb/accounting.mongo.repo';

// MySQL repositories
import { MySQLUserRepository }     from './infrastructure/repositories/mysql/user.mysql.repo';
import { MySQLCategoryRepository } from './infrastructure/repositories/mysql/category.mysql.repo';
import { MySQLEntryRepository }    from './infrastructure/repositories/mysql/entry.mysql.repo';
import { MySQLAccountRepository }  from './infrastructure/repositories/mysql/account.mysql.repo';
import { MySQLSummaryRepository }  from './infrastructure/repositories/mysql/summary.mysql.repo';
import { MySQLBudgetRepository }   from './infrastructure/repositories/mysql/budget.mysql.repo';
import { MySQLPayableRepository }  from './infrastructure/repositories/mysql/payable.mysql.repo';
import { MySQLReceivableRepository } from './infrastructure/repositories/mysql/receivable.mysql.repo';
import { MySQLMcpTokenRepository } from './infrastructure/repositories/mysql/mcp-token.mysql.repo';
import {
  MySQLLedgerAccountRepository,
  MySQLJournalRepository,
  MySQLSourceEventRepository,
  MySQLPeriodRepository,
  MySQLRecurringIncomeRuleRepository,
} from './infrastructure/repositories/mysql/accounting.mysql.repo';

// Repository interfaces
import {
  IUserRepository,
  ICategoryRepository,
  IEntryRepository,
  IAccountRepository,
  ISummaryRepository,
  IBudgetRepository,
  IPayableRepository,
  IReceivableRepository,
  IMcpTokenRepository,
} from './shared/types/repositories';
import {
  ILedgerAccountRepository,
  IJournalRepository,
  ISourceEventRepository,
  IPeriodRepository,
  IRecurringIncomeRuleRepository,
} from './shared/types/accounting.repositories';

export interface AppContainer {
  userRepo:     IUserRepository;
  categoryRepo: ICategoryRepository;
  entryRepo:    IEntryRepository;
  accountRepo:  IAccountRepository;
  summaryRepo:  ISummaryRepository;
  budgetRepo:   IBudgetRepository;
  payableRepo:  IPayableRepository;
  receivableRepo: IReceivableRepository;
  mcpTokenRepo: IMcpTokenRepository;
  ledgerAccountRepo: ILedgerAccountRepository;
  journalRepo: IJournalRepository;
  sourceEventRepo: ISourceEventRepository;
  periodRepo: IPeriodRepository;
  recurringIncomeRuleRepo: IRecurringIncomeRuleRepository;
}

function buildContainer(): AppContainer {
  if (env.DB_PROVIDER === 'mysql') {
    return {
      userRepo:     new MySQLUserRepository(),
      categoryRepo: new MySQLCategoryRepository(),
      entryRepo:    new MySQLEntryRepository(),
      accountRepo:  new MySQLAccountRepository(),
      summaryRepo:  new MySQLSummaryRepository(),
      budgetRepo:   new MySQLBudgetRepository(),
      payableRepo:  new MySQLPayableRepository(),
      receivableRepo: new MySQLReceivableRepository(),
      mcpTokenRepo: new MySQLMcpTokenRepository(),
      ledgerAccountRepo: new MySQLLedgerAccountRepository(),
      journalRepo: new MySQLJournalRepository(),
      sourceEventRepo: new MySQLSourceEventRepository(),
      periodRepo: new MySQLPeriodRepository(),
      recurringIncomeRuleRepo: new MySQLRecurringIncomeRuleRepository(),
    };
  }
  // default: mongodb
  return {
    userRepo:     new MongoUserRepository(),
    categoryRepo: new MongoCategoryRepository(),
    entryRepo:    new MongoEntryRepository(),
    accountRepo:  new MongoAccountRepository(),
    summaryRepo:  new MongoSummaryRepository(),
    budgetRepo:   new MongoBudgetRepository(),
    payableRepo:  new MongoPayableRepository(),
    receivableRepo: new MongoReceivableRepository(),
    mcpTokenRepo: new MongoMcpTokenRepository(),
    ledgerAccountRepo: new MongoLedgerAccountRepository(),
    journalRepo: new MongoJournalRepository(),
    sourceEventRepo: new MongoSourceEventRepository(),
    periodRepo: new MongoPeriodRepository(),
    recurringIncomeRuleRepo: new MongoRecurringIncomeRuleRepository(),
  };
}

export const container = buildContainer();
