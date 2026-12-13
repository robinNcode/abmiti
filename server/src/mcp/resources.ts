import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { McpContext } from './context';
import { MONTH_NAMES, formatEntryForMcp, round2 } from './utils';

function jsonResource(uri: URL, payload: unknown) {
  return {
    contents: [
      {
        uri: uri.href,
        mimeType: 'application/json',
        text: JSON.stringify(payload, null, 2),
      },
    ],
  };
}

export function registerResources(server: McpServer, context: McpContext): void {
  const { userId, services } = context;

  // 1. abmiti://profile/overview
  server.registerResource(
    'profile-overview',
    'abmiti://profile/overview',
    {
      title: 'Abmiti User Profile, Categories & Accounts',
      description:
        'User profile name, active categories list (with IDs, names, types), and active accounts summary in BDT (৳) so AI clients never have to guess IDs.',
      mimeType: 'application/json',
    },
    async (uri) => {
      const [user, categories, accounts] = await Promise.all([
        services.container.userRepo.findById(userId),
        services.categoryService.list(userId),
        services.accountService.findByUser(userId),
      ]);

      return jsonResource(uri, {
        currency: 'BDT (৳)',
        profile: {
          name: user?.name ?? 'User',
          defaultMonthlyBudgetBDT: round2(user?.budget ?? 0),
        },
        categories: categories.map((cat) => ({
          id: String(cat._id),
          name: cat.name,
          type: cat.type,
          icon: cat.icon,
          isDefault: Boolean(cat.isDefault),
        })),
        accounts: accounts
          .filter((acc) => acc.isActive !== false)
          .map((acc) => ({
            id: String(acc._id),
            name: acc.name,
            type: acc.type,
            provider: acc.provider,
            accountNumber: acc.accountNumber ?? null,
            balanceBDT: round2(acc.balance ?? 0),
          })),
      });
    }
  );

  // 2. abmiti://budget/current
  server.registerResource(
    'budget-current',
    'abmiti://budget/current',
    {
      title: 'Current Month Halal Budget & Variance',
      description:
        'Current month active halal budget plan, line allocations, and real-time BDT (৳) variance snapshot.',
      mimeType: 'application/json',
    },
    async (uri) => {
      const now = new Date();
      const month = now.getMonth() + 1;
      const year = now.getFullYear();

      const budget = await services.budgetService.getByMonth(userId, month, year);
      const summary = await services.budgetService.summary(userId, String(budget._id));
      const lineMetaMap = new Map(budget.lines.map((l) => [String(l._id), l]));

      return jsonResource(uri, {
        currency: 'BDT (৳)',
        budgetId: String(budget._id),
        budgetName: budget.templateName ?? `${MONTH_NAMES[month - 1]} ${year} Budget`,
        month,
        monthName: MONTH_NAMES[month - 1],
        year,
        totalPlannedIncomeBDT: round2(summary.totalIncome),
        totalPlannedBDT: round2(summary.totalPlanned),
        totalActualBDT: round2(summary.totalActual),
        totalRemainingBDT: round2(summary.totalVariance),
        allocationPercent: round2(summary.allocationPercent),
        lines: summary.lines.map((line) => {
          const meta = lineMetaMap.get(line.lineId);
          return {
            lineId: line.lineId,
            name: line.name,
            allocationMethod: meta?.allocationMethod ?? 'percentage',
            allocationValue: meta?.allocationValue ?? 0,
            plannedAmountBDT: round2(line.plannedAmount),
            actualAmountBDT: round2(line.actualAmount),
            remainingAmountBDT: round2(line.variance),
            usedPercent: round2(line.usedPercent),
            status: line.status,
            linkedCategoryIds: (meta?.linkedCategoryIds ?? []).map(String),
          };
        }),
      });
    }
  );

  // 3. abmiti://ledger/recent
  server.registerResource(
    'ledger-recent',
    'abmiti://ledger/recent',
    {
      title: 'Recent 20 Ledger Entries',
      description:
        'Last 20 decrypted BDT (৳) ledger entries for immediate conversational context.',
      mimeType: 'application/json',
    },
    async (uri) => {
      const result = await services.entryService.list(userId, {}, { page: 1, limit: 20 });
      return jsonResource(uri, {
        currency: 'BDT (৳)',
        count: result.data.length,
        totalEntries: result.total,
        entries: result.data.map(formatEntryForMcp),
      });
    }
  );
}
