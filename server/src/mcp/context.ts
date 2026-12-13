import { container, AppContainer } from '../container';
import { authService } from '../modules/auth/auth.service';
import { entryService } from '../modules/entry/entry.service';
import { categoryService } from '../modules/category/category.service';
import { summaryService } from '../modules/summary/summary.service';
import { accountService } from '../modules/account/account.service';
import { budgetService } from '../modules/budget/budget.service';
import { payableService } from '../modules/payable/payable.service';
import { receivableService } from '../modules/receivable/receivable.service';
import { quickExpenseService } from '../modules/quick-expense/quick-expense.service';

export interface McpServices {
  container: AppContainer;
  authService: typeof authService;
  entryService: typeof entryService;
  categoryService: typeof categoryService;
  summaryService: typeof summaryService;
  accountService: typeof accountService;
  budgetService: typeof budgetService;
  payableService: typeof payableService;
  receivableService: typeof receivableService;
  quickExpenseService: typeof quickExpenseService;
}

export interface McpContext {
  userId: string;
  services: McpServices;
}

export function createMcpContext(userId: string): McpContext {
  return {
    userId,
    services: {
      container,
      authService,
      entryService,
      categoryService,
      summaryService,
      accountService,
      budgetService,
      payableService,
      receivableService,
      quickExpenseService,
    },
  };
}
