import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { McpContext } from '../context';
import {
  MONTH_NAMES,
  formatEntryForMcp,
  jsonToolResponse,
  round2,
} from '../utils';

function mapHealthStatus(usedPercent: number, rawStatus: string): 'on_track' | 'warning' | 'over_budget' {
  if (rawStatus === 'over_budget' || usedPercent > 100) return 'over_budget';
  if (rawStatus === 'warning' || usedPercent > 80) return 'warning';
  return 'on_track';
}

export function registerBudgetTools(server: McpServer, context: McpContext): void {
  const { userId, services } = context;

  // 1. get_budget_health
  server.registerTool(
    'get_budget_health',
    {
      title: 'Get Halal Budget Health',
      description:
        'Returns the active monthly halal budget in BDT (৳), total planned income, unallocated % and amount, and every budget line (Living Cost, Investment, Wife Expenses, Fun, Emergency, Sadaqah, or custom lines) with allocationMethod, planned amount, actual spent, remaining amount, % used, and health status (on_track <= 80%, warning 80-100%, over_budget > 100%).',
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
      const budget = await services.budgetService.getByMonth(userId, month, year);
      const budgetId = String(budget._id);
      const summary = await services.budgetService.summary(userId, budgetId);

      const lineMetaMap = new Map(
        budget.lines.map((line) => [String(line._id), line])
      );

      const lines = summary.lines.map((lineSummary) => {
        const meta = lineMetaMap.get(lineSummary.lineId);
        const status = mapHealthStatus(lineSummary.usedPercent, lineSummary.status);
        return {
          lineId: lineSummary.lineId,
          name: lineSummary.name,
          icon: lineSummary.icon,
          allocationMethod: meta?.allocationMethod ?? 'percentage',
          allocationValue: meta?.allocationValue ?? 0,
          plannedAmountBDT: round2(lineSummary.plannedAmount),
          actualAmountBDT: round2(lineSummary.actualAmount),
          remainingAmountBDT: round2(lineSummary.variance),
          usedPercent: round2(lineSummary.usedPercent),
          status,
          rawStatus: lineSummary.status,
          linkedCategoryIds: (meta?.linkedCategoryIds ?? []).map(String),
          subItems: lineSummary.subItems.map((sub) => ({
            name: sub.name,
            expectedAmountBDT: round2(sub.expectedAmount),
            actualAmountBDT: round2(sub.actualAmount),
            varianceBDT: round2(sub.variance),
          })),
        };
      });

      const unallocatedAmountBDT = round2(summary.totalIncome - summary.totalPlanned);
      const unallocatedPercent =
        summary.totalIncome > 0
          ? round2(((summary.totalIncome - summary.totalPlanned) / summary.totalIncome) * 100)
          : round2(Math.max(0, 100 - summary.allocationPercent));

      const alerts = lines
        .filter((l) => l.status === 'warning' || l.status === 'over_budget')
        .map((l) => ({
          lineId: l.lineId,
          name: l.name,
          status: l.status,
          usedPercent: l.usedPercent,
          overageBDT: l.remainingAmountBDT < 0 ? round2(Math.abs(l.remainingAmountBDT)) : 0,
        }));

      return jsonToolResponse({
        currency: 'BDT (৳)',
        budgetId,
        budgetName: budget.templateName ?? `${MONTH_NAMES[month - 1]} ${year} Budget`,
        month,
        monthName: MONTH_NAMES[month - 1],
        year,
        totalPlannedIncomeBDT: round2(summary.totalIncome),
        totalPlannedBDT: round2(summary.totalPlanned),
        totalActualBDT: round2(summary.totalActual),
        totalRemainingBDT: round2(summary.totalVariance),
        allocatedPercent: round2(summary.allocationPercent),
        unallocatedAmountBDT,
        unallocatedPercent,
        lines,
        alerts,
      });
    }
  );

  // 2. get_budget_line_transactions
  server.registerTool(
    'get_budget_line_transactions',
    {
      title: 'Get Budget Line Transactions',
      description:
        'Returns all decrypted BDT (৳) transactions mapped to a specific budget line via its linkedCategoryIds, along with the budget line informational subItems.',
      inputSchema: {
        budgetId: z
          .string()
          .min(1)
          .describe('The budget ID returned by get_budget_health.'),
        lineId: z
          .string()
          .min(1)
          .describe('The budget line ID returned by get_budget_health.'),
      },
    },
    async ({ budgetId, lineId }) => {
      const [budget, summary, entries] = await Promise.all([
        services.container.budgetRepo.findById(budgetId, userId),
        services.budgetService.summary(userId, budgetId),
        services.budgetService.lineEntries(userId, budgetId, lineId),
      ]);

      const rawLine = budget?.lines.find((l) => String(l._id) === lineId);
      const summaryLine = summary.lines.find((l) => l.lineId === lineId);

      const transactions = entries.map(formatEntryForMcp);
      const totalAmountBDT = round2(
        transactions.reduce((sum, tx) => sum + tx.amountBDT, 0)
      );

      return jsonToolResponse({
        currency: 'BDT (৳)',
        budgetId,
        budgetName: budget
          ? (budget.templateName ?? `${MONTH_NAMES[budget.month - 1]} ${budget.year} Budget`)
          : null,
        month: budget?.month ?? null,
        year: budget?.year ?? null,
        lineId,
        lineName: summaryLine?.name ?? rawLine?.name ?? null,
        allocationMethod: rawLine?.allocationMethod ?? null,
        allocationValue: rawLine?.allocationValue ?? null,
        plannedAmountBDT: summaryLine ? round2(summaryLine.plannedAmount) : null,
        actualAmountBDT: summaryLine ? round2(summaryLine.actualAmount) : totalAmountBDT,
        linkedCategoryIds: (rawLine?.linkedCategoryIds ?? []).map(String),
        subItems: (summaryLine?.subItems ?? rawLine?.subItems ?? []).map((sub) => ({
          name: sub.name,
          expectedAmountBDT: round2(sub.expectedAmount),
          actualAmountBDT: 'actualAmount' in sub ? round2(Number(sub.actualAmount)) : 0,
          varianceBDT: 'variance' in sub ? round2(Number(sub.variance)) : round2(sub.expectedAmount),
        })),
        transactionCount: transactions.length,
        totalAmountBDT,
        transactions,
      });
    }
  );
}
