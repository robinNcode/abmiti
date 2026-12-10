import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { McpContext } from '../context';
import { EntryType, IEntry } from '../../shared/types';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function jsonToolResponse(payload: unknown) {
  return {
    content: [
      {
        type: 'text' as const,
        text: JSON.stringify(payload, null, 2),
      },
    ],
  };
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function pctChange(current: number, previous: number): number | null {
  if (previous === 0) return null;
  return parseFloat((((current - previous) / Math.abs(previous)) * 100).toFixed(1));
}

function shiftMonth(month: number, year: number, deltaMonths: number): { month: number; year: number } {
  const zeroBased = (year * 12 + (month - 1)) + deltaMonths;
  const newYear = Math.floor(zeroBased / 12);
  const newMonth = ((zeroBased % 12) + 12) % 12 + 1;
  return { month: newMonth, year: newYear };
}

function parseDateBound(value: string, endOfDay: boolean): Date {
  // Date-only strings (YYYY-MM-DD) are expanded to full local day bounds so inclusive filters work as expected.
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return endOfDay ? new Date(`${value}T23:59:59.999`) : new Date(`${value}T00:00:00.000`);
  }
  return new Date(value);
}

function extractId(field: unknown): string | null {
  if (!field) return null;
  if (typeof field === 'string') return field;
  if (typeof field === 'object' && '_id' in (field as Record<string, unknown>)) {
    return String((field as { _id: unknown })._id);
  }
  return String(field);
}

function extractName(field: unknown): string | null {
  if (!field || typeof field !== 'object') return null;
  if ('name' in (field as Record<string, unknown>)) {
    return String((field as { name: unknown }).name);
  }
  return null;
}

export function registerAnalyticsTools(server: McpServer, context: McpContext): void {
  const { userId, services } = context;

  // 1. get_monthly_overview
  server.registerTool(
    'get_monthly_overview',
    {
      title: 'Get Monthly Financial Overview',
      description:
        'Returns a complete BDT (৳) financial overview for a given month and year: total income, total expense, net savings, total investment, open payables (debt owed), open receivables (money owed to user), savings rate %, and comparison deltas against the previous month.',
      inputSchema: {
        month: z
          .number()
          .int()
          .min(1)
          .max(12)
          .describe('Month number from 1 (January) to 12 (December).'),
        year: z
          .number()
          .int()
          .min(2000)
          .max(2100)
          .describe('Four-digit calendar year (YYYY), e.g., 2026.'),
      },
    },
    async ({ month, year }) => {
      const prev = shiftMonth(month, year, -1);

      const [activeBudget, prevBudget, netPos] = await Promise.all([
        services.container.budgetRepo.findByMonth(userId, month, year, false),
        services.container.budgetRepo.findByMonth(userId, prev.month, prev.year, false),
        services.payableService.netPosition(userId),
      ]);

      const [current, previous] = await Promise.all([
        services.summaryService.monthly(userId, month, year, activeBudget?.totalIncome ?? 0),
        services.summaryService.monthly(userId, prev.month, prev.year, prevBudget?.totalIncome ?? 0),
      ]);

      const incomeDelta = round2(current.income - previous.income);
      const expenseDelta = round2(current.expense - previous.expense);
      const savingsDelta = round2(current.savings - previous.savings);
      const investmentDelta = round2(current.investment - previous.investment);
      const savingsRateDelta = parseFloat((current.savingsRate - previous.savingsRate).toFixed(1));

      return jsonToolResponse({
        currency: 'BDT',
        currencySymbol: '৳',
        period: {
          month,
          monthName: MONTH_NAMES[month - 1],
          year,
        },
        overview: {
          totalIncomeBDT: round2(current.income),
          totalExpenseBDT: round2(current.expense),
          pureExpenseExclInvestmentBDT: round2(current.expense - current.investment),
          netSavingsBDT: round2(current.savings),
          totalInvestmentBDT: round2(current.investment),
          totalPayableOwedBDT: round2(netPos.payableOpen),
          totalReceivableOwedToUserBDT: round2(netPos.receivableOpen),
          savingsRatePercent: current.savingsRate,
          plannedBudgetBDT: round2(current.budget),
          budgetUsedPercent: current.budgetUsed,
          transactionCounts: {
            income: current.incomeCount,
            expense: current.expenseCount,
            investment: current.investmentCount,
            savings: current.savingsCount,
            payableEntries: current.payableCount,
            receivableEntries: current.receivableCount,
          },
        },
        comparisonWithPreviousMonth: {
          previousPeriod: {
            month: prev.month,
            monthName: MONTH_NAMES[prev.month - 1],
            year: prev.year,
          },
          previousIncomeBDT: round2(previous.income),
          previousExpenseBDT: round2(previous.expense),
          previousSavingsBDT: round2(previous.savings),
          previousInvestmentBDT: round2(previous.investment),
          previousSavingsRatePercent: previous.savingsRate,
          deltas: {
            incomeDeltaBDT: incomeDelta,
            incomeChangePercent: pctChange(current.income, previous.income),
            expenseDeltaBDT: expenseDelta,
            expenseChangePercent: pctChange(current.expense, previous.expense),
            savingsDeltaBDT: savingsDelta,
            investmentDeltaBDT: investmentDelta,
            savingsRateDeltaPoints: savingsRateDelta,
          },
        },
      });
    },
  );

  // 2. query_transactions
  server.registerTool(
    'query_transactions',
    {
      title: 'Query Ledger Transactions',
      description:
        'Searches and filters the authenticated user’s decrypted ledger entries in BDT (৳) by type, date range, category, payment source, account, note text, and amount range. Returns resolved category and account names plus summary totals for the matched slice.',
      inputSchema: {
        type: z
          .enum(['income', 'expense', 'savings', 'investment', 'payable', 'receivable'])
          .optional()
          .describe('Optional entry type filter.'),
        startDate: z
          .string()
          .optional()
          .describe('Optional inclusive start date (YYYY-MM-DD or ISO timestamp).'),
        endDate: z
          .string()
          .optional()
          .describe('Optional inclusive end date (YYYY-MM-DD or ISO timestamp).'),
        categoryId: z
          .string()
          .optional()
          .describe('Optional category ID to filter transactions.'),
        source: z
          .enum(['bank', 'bkash', 'nagad', 'cash', 'card', 'other'])
          .optional()
          .describe('Optional payment source filter.'),
        accountId: z
          .string()
          .optional()
          .describe('Optional bank or mobile wallet account ID filter.'),
        searchNote: z
          .string()
          .optional()
          .describe('Optional case-insensitive substring to search inside decrypted transaction notes and sectors.'),
        minAmount: z
          .number()
          .nonnegative()
          .optional()
          .describe('Optional minimum amount in BDT (৳).'),
        maxAmount: z
          .number()
          .nonnegative()
          .optional()
          .describe('Optional maximum amount in BDT (৳).'),
        limit: z
          .number()
          .int()
          .min(1)
          .max(100)
          .default(25)
          .describe('Number of transactions to return per page (default 25, max 100).'),
        page: z
          .number()
          .int()
          .min(1)
          .default(1)
          .describe('1-based page number for pagination (default 1).'),
      },
    },
    async (args) => {
      const limit = args.limit ?? 25;
      const page = args.page ?? 1;

      const dbFilters = {
        ...(args.type ? { type: args.type } : {}),
        ...(args.categoryId ? { category: args.categoryId } : {}),
        ...(args.source ? { source: args.source } : {}),
        ...(args.startDate ? { startDate: parseDateBound(args.startDate, false) } : {}),
        ...(args.endDate ? { endDate: parseDateBound(args.endDate, true) } : {}),
      };

      const needsInMemoryFilter = Boolean(
        args.accountId ||
        args.searchNote ||
        args.minAmount !== undefined ||
        args.maxAmount !== undefined,
      );

      const [categories, accounts] = await Promise.all([
        services.categoryService.list(userId),
        services.accountService.findByUser(userId),
      ]);

      const categoryMap = new Map(categories.map((c) => [String(c._id), c]));
      const accountMap = new Map(accounts.map((a) => [String(a._id), a]));

      let matchedEntries: IEntry[];
      let totalMatched: number;
      let totalPages: number;
      let pageEntries: IEntry[];

      if (!needsInMemoryFilter) {
        const result = await services.entryService.list(userId, dbFilters, { page, limit });
        matchedEntries = result.data;
        pageEntries = result.data;
        totalMatched = result.total;
        totalPages = result.totalPages;
      } else {
        // Fetch decrypted batches through the repository so AES-256-GCM decryption runs before filtering notes/amounts.
        const allRows: IEntry[] = [];
        let batchPage = 1;
        const batchLimit = 250;
        let hasMore = true;

        while (hasMore && batchPage <= 20) {
          const batch = await services.entryService.list(userId, dbFilters, {
            page: batchPage,
            limit: batchLimit,
          });
          allRows.push(...batch.data);
          hasMore = batchPage < batch.totalPages;
          batchPage += 1;
        }

        const needle = args.searchNote?.trim().toLowerCase();
        matchedEntries = allRows.filter((entry) => {
          if (args.accountId) {
            const accId = extractId(entry.account);
            if (accId !== args.accountId) return false;
          }
          if (args.minAmount !== undefined && entry.amount < args.minAmount) {
            return false;
          }
          if (args.maxAmount !== undefined && entry.amount > args.maxAmount) {
            return false;
          }
          if (needle) {
            const noteMatch = (entry.note ?? '').toLowerCase().includes(needle);
            const sectorMatch = (entry.sector ?? '').toLowerCase().includes(needle);
            if (!noteMatch && !sectorMatch) return false;
          }
          return true;
        });

        totalMatched = matchedEntries.length;
        totalPages = Math.max(1, Math.ceil(totalMatched / limit));
        const offset = (page - 1) * limit;
        pageEntries = matchedEntries.slice(offset, offset + limit);
      }

      const totalsByType: Record<string, number> = {};
      let sliceTotalBDT = 0;
      for (const e of pageEntries) {
        sliceTotalBDT += e.amount;
        totalsByType[e.type] = round2((totalsByType[e.type] ?? 0) + e.amount);
      }

      const transactions = pageEntries.map((entry) => {
        const catId = extractId(entry.category);
        const accId = extractId(entry.account);
        const catObj = catId ? categoryMap.get(catId) : undefined;
        const accObj = accId ? accountMap.get(accId) : undefined;

        return {
          id: String(entry._id),
          date: new Date(entry.date).toISOString(),
          type: entry.type,
          amountBDT: round2(entry.amount),
          categoryId: catId,
          categoryName: extractName(entry.category) ?? catObj?.name ?? 'Unknown',
          source: entry.source,
          accountId: accId,
          accountName: extractName(entry.account) ?? accObj?.name ?? null,
          note: entry.note ?? '',
          sector: entry.sector ?? '',
          parsedFromSms: Boolean(entry.parsedFromSms),
        };
      });

      return jsonToolResponse({
        currency: 'BDT',
        currencySymbol: '৳',
        pagination: {
          page,
          limit,
          totalMatched,
          totalPages,
          returnedCount: transactions.length,
        },
        sliceSummary: {
          totalAmountBDT: round2(sliceTotalBDT),
          totalsByTypeBDT: totalsByType,
        },
        transactions,
      });
    },
  );

  // 3. analyze_spending_by_category
  server.registerTool(
    'analyze_spending_by_category',
    {
      title: 'Analyze Spending by Category',
      description:
        'Provides a ranked breakdown of expenses (and optionally investments or savings) by category in BDT (৳) for a target month/year, including % share, transaction count, and month-over-month anomaly spikes across an optional multi-month lookback window.',
      inputSchema: {
        month: z
          .number()
          .int()
          .min(1)
          .max(12)
          .describe('Target month number (1-12).'),
        year: z
          .number()
          .int()
          .min(2000)
          .max(2100)
          .describe('Target four-digit year (YYYY).'),
        monthsBack: z
          .number()
          .int()
          .min(1)
          .max(12)
          .default(1)
          .describe('Optional lookback window in months (1-12) for multi-month baseline and anomaly detection (default 1).'),
        includeTypes: z
          .array(z.enum(['expense', 'investment', 'savings']))
          .optional()
          .describe('Entry types to include in the category breakdown (defaults to ["expense"]).'),
      },
    },
    async ({ month, year, monthsBack = 1, includeTypes }) => {
      const typesToAnalyze: EntryType[] =
        includeTypes && includeTypes.length > 0 ? includeTypes : ['expense'];

      // Fetch target month + previous month + any additional lookback months
      const lookbackCount = Math.max(monthsBack, 2);
      const monthsToFetch: Array<{ month: number; year: number }> = [];
      for (let i = 0; i < lookbackCount; i++) {
        monthsToFetch.push(shiftMonth(month, year, -i));
      }

      const fetchMonthCategories = async (m: number, y: number) => {
        const startDate = new Date(y, m - 1, 1, 0, 0, 0, 0);
        const endDate = new Date(y, m, 0, 23, 59, 59, 999);

        const reports = await Promise.all(
          typesToAnalyze.map((type) =>
            services.summaryService.categoryReport(userId, { startDate, endDate, type }),
          ),
        );

        const merged = new Map<
          string,
          { categoryId: string; name: string; icon: string; total: number; count: number }
        >();

        for (const rows of reports) {
          for (const row of rows) {
            const catId = row.category._id;
            const existing = merged.get(catId);
            if (existing) {
              existing.total += row.total;
              existing.count += row.count;
            } else {
              merged.set(catId, {
                categoryId: catId,
                name: row.category.name,
                icon: row.category.icon,
                total: row.total,
                count: row.count,
              });
            }
          }
        }
        return merged;
      };

      const monthlyMaps = await Promise.all(
        monthsToFetch.map((p) => fetchMonthCategories(p.month, p.year)),
      );

      const targetMap = monthlyMaps[0];
      const prevMap = monthlyMaps[1];
      const baselineMaps = monthlyMaps.slice(1);

      const targetGrandTotal = Array.from(targetMap.values()).reduce((sum, c) => sum + c.total, 0);

      const rankedCategories = Array.from(targetMap.values())
        .sort((a, b) => b.total - a.total)
        .map((cat, index) => {
          const prevTotal = prevMap.get(cat.categoryId)?.total ?? 0;
          const baselineTotals = baselineMaps.map((m) => m.get(cat.categoryId)?.total ?? 0);
          const baselineAvg =
            baselineTotals.length > 0
              ? baselineTotals.reduce((s, v) => s + v, 0) / baselineTotals.length
              : 0;

          const momDeltaBDT = round2(cat.total - prevTotal);
          const momChangePercent = pctChange(cat.total, prevTotal);
          const referenceBaseline = monthsBack > 1 ? baselineAvg : prevTotal;
          const isAnomalySpike =
            referenceBaseline > 0 &&
            cat.total > referenceBaseline * 1.3 &&
            cat.total - referenceBaseline >= 500;

          return {
            rank: index + 1,
            categoryId: cat.categoryId,
            categoryName: cat.name,
            icon: cat.icon,
            totalBDT: round2(cat.total),
            sharePercent:
              targetGrandTotal > 0
                ? parseFloat(((cat.total / targetGrandTotal) * 100).toFixed(1))
                : 0,
            transactionCount: cat.count,
            previousMonthBDT: round2(prevTotal),
            momDeltaBDT,
            momChangePercent,
            ...(monthsBack > 1 ? { lookbackAvgBDT: round2(baselineAvg) } : {}),
            anomalySpike: isAnomalySpike,
          };
        });

      const anomalySpikes = rankedCategories
        .filter((c) => c.anomalySpike)
        .map((c) => ({
          categoryName: c.categoryName,
          currentBDT: c.totalBDT,
          previousMonthBDT: c.previousMonthBDT,
          momChangePercent: c.momChangePercent,
        }));

      const multiMonthTotals = monthsToFetch.slice(0, monthsBack).map((p, idx) => {
        const total = Array.from(monthlyMaps[idx].values()).reduce((s, c) => s + c.total, 0);
        return {
          month: p.month,
          monthName: MONTH_NAMES[p.month - 1],
          year: p.year,
          totalBDT: round2(total),
        };
      });

      return jsonToolResponse({
        currency: 'BDT',
        currencySymbol: '৳',
        period: {
          month,
          monthName: MONTH_NAMES[month - 1],
          year,
        },
        analyzedTypes: typesToAnalyze,
        totalSpendingBDT: round2(targetGrandTotal),
        categoryCount: rankedCategories.length,
        anomalySpikes,
        categories: rankedCategories,
        ...(monthsBack > 1 ? { multiMonthTrend: multiMonthTotals.reverse() } : {}),
      });
    },
  );

  // 4. get_accounts_and_net_position
  server.registerTool(
    'get_accounts_and_net_position',
    {
      title: 'Get Accounts and Net Financial Position',
      description:
        'Returns all active user bank and mobile wallet accounts (bKash, Nagad, Rocket) with decrypted names and current BDT (৳) balances, plus net liquid cash, total deployed investments, open receivables, open payables, and overall net worth position.',
    },
    async () => {
      const [accounts, netPos] = await Promise.all([
        services.accountService.findByUser(userId),
        services.payableService.netPosition(userId),
      ]);

      // Sum deployed investments across all investment entries
      let totalInvestmentsBDT = 0;
      let page = 1;
      let hasMore = true;
      while (hasMore && page <= 20) {
        const batch = await services.entryService.list(
          userId,
          { type: 'investment' },
          { page, limit: 250 },
        );
        for (const item of batch.data) {
          totalInvestmentsBDT += item.amount;
        }
        hasMore = page < batch.totalPages;
        page += 1;
      }

      const activeAccounts = accounts
        .filter((a) => a.isActive !== false)
        .map((a) => ({
          id: String(a._id),
          name: a.name,
          type: a.type,
          provider: a.provider ?? null,
          bankName: a.bankName ?? null,
          accountNumber: a.accountNumber ?? null,
          balanceBDT: round2(a.balance),
        }));

      const totalLiquidBDT = round2(netPos.liquid);
      const totalReceivablesBDT = round2(netPos.receivableOpen);
      const totalPayablesBDT = round2(netPos.payableOpen);
      const netLiquidPositionBDT = round2(netPos.netPosition);
      const investmentsRounded = round2(totalInvestmentsBDT);

      return jsonToolResponse({
        currency: 'BDT',
        currencySymbol: '৳',
        activeAccountCount: activeAccounts.length,
        accounts: activeAccounts,
        netPosition: {
          netLiquidCashBDT: totalLiquidBDT,
          totalInvestmentsBDT: investmentsRounded,
          totalReceivablesBDT,
          totalPayablesBDT,
          netLiquidAfterDebtBDT: netLiquidPositionBDT,
          netWorthIncludingInvestmentsBDT: round2(netLiquidPositionBDT + investmentsRounded),
        },
      });
    },
  );

  // 5. get_yearly_financial_trend
  server.registerTool(
    'get_yearly_financial_trend',
    {
      title: 'Get Yearly Financial Trend',
      description:
        'Returns month-by-month income, expense, investment, savings, and cash-flow surplus/deficit in BDT (৳) across all 12 months of a specified year, along with annual totals.',
      inputSchema: {
        year: z
          .number()
          .int()
          .min(2000)
          .max(2100)
          .describe('Four-digit calendar year (YYYY), e.g., 2026.'),
      },
    },
    async ({ year }) => {
      const [trend, yearlyTotals] = await Promise.all([
        services.summaryService.yearlyTrend(userId, year),
        services.summaryService.yearly(userId, year),
      ]);

      const months = trend.map((m) => {
        const investment = m.investment ?? 0;
        const cashFlowSurplusOrDeficit = m.income - m.expense;
        const savingsRatePercent =
          m.income > 0 ? parseFloat(((cashFlowSurplusOrDeficit / m.income) * 100).toFixed(1)) : 0;

        return {
          month: m.month,
          monthName: MONTH_NAMES[m.month - 1],
          incomeBDT: round2(m.income),
          expenseBDT: round2(m.expense),
          pureExpenseExclInvestmentBDT: round2(m.expense - investment),
          investmentBDT: round2(investment),
          netSavingsBDT: round2(m.savings),
          cashFlowSurplusOrDeficitBDT: round2(cashFlowSurplusOrDeficit),
          savingsRatePercent,
        };
      });

      return jsonToolResponse({
        currency: 'BDT',
        currencySymbol: '৳',
        year,
        annualTotals: {
          totalIncomeBDT: round2(yearlyTotals.income),
          totalExpenseBDT: round2(yearlyTotals.expense),
          totalInvestmentBDT: round2(yearlyTotals.investment),
          netSavingsBDT: round2(yearlyTotals.savings),
          savingsRatePercent: yearlyTotals.savingsRate,
        },
        months,
      });
    },
  );
}
