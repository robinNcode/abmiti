import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { createAbmitiMcpServer } from '../server';
import { McpContext } from '../context';
import { checkMcpRateLimit, resetMcpRateLimitStore } from '../http';
import { resolveMcpUserId } from '../auth';
import { hashMcpToken, MCP_PAT_PREFIX } from '../../modules/auth/mcp-token.service';
import { container } from '../../container';

function createMockContext(userId = 'user-tenant-a'): {
  context: McpContext;
  calls: { method: string; userId: string; args?: unknown }[];
} {
  const calls: { method: string; userId: string; args?: unknown }[] = [];

  const mockContainer = {
    userRepo: {
      findById: async (id: string) => {
        calls.push({ method: 'userRepo.findById', userId: id });
        return {
          _id: id,
          name: 'Test User',
          email: 'test@example.com',
          currency: 'BDT',
          monthlyBudget: 50000,
          role: 'user',
        };
      },
    },
    budgetRepo: {
      findByMonth: async (uid: string, month: number, year: number) => {
        calls.push({ method: 'budgetRepo.findByMonth', userId: uid, args: { month, year } });
        return { _id: 'budget-1', userId: uid, month, year, totalIncome: 80000, templateName: 'Halal Monthly' };
      },
      findById: async (budgetId: string, uid: string) => {
        calls.push({ method: 'budgetRepo.findById', userId: uid, args: { budgetId } });
        return { _id: budgetId, userId: uid, month: 12, year: 2026, totalIncome: 80000, templateName: 'Halal Monthly' };
      },
    },
  } as unknown as McpContext['services']['container'];

  const context: McpContext = {
    userId,
    services: {
      container: mockContainer,
      entryService: {
        list: async (uid: string, filters: unknown) => {
          calls.push({ method: 'entryService.list', userId: uid, args: filters });
          return {
            items: [
              {
                _id: 'entry-1',
                userId: uid,
                type: 'expense',
                amount: 1200,
                categoryId: { _id: 'cat-1', name: 'Groceries', type: 'expense' },
                accountId: { _id: 'acc-1', name: 'bKash Personal', type: 'mobile', provider: 'bkash' },
                paymentSource: 'bkash',
                date: new Date('2026-12-05T10:00:00Z'),
                note: 'Weekly bazaar',
              },
            ],
            total: 1,
            page: 1,
            limit: 50,
            totalPages: 1,
          };
        },
        create: async (uid: string, dto: Record<string, unknown>) => {
          calls.push({ method: 'entryService.create', userId: uid, args: dto });
          return {
            _id: 'entry-created-1',
            userId: uid,
            ...dto,
          };
        },
        parseSms: async (smsText: string) => ({
          amount: 550,
          source: 'bkash',
          bank: 'bKash',
          date: '2026-12-05',
          reference: 'TRX123',
          accountNumber: null,
          confidence: 0.9,
          rawText: smsText,
        }),
      } as unknown as McpContext['services']['entryService'],
      budgetService: {
        getByMonth: async (uid: string, month: number, year: number) => {
          calls.push({ method: 'budgetService.getByMonth', userId: uid, args: { month, year } });
          return {
            _id: 'budget-1',
            userId: uid,
            month,
            year,
            totalIncome: 80000,
            templateName: 'Halal Monthly',
            lines: [
              { _id: 'line-1', name: 'Groceries', allocationMethod: 'fixed', allocationValue: 15000, linkedCategoryIds: ['cat-1'] },
              { _id: 'line-2', name: 'Utilities', allocationMethod: 'fixed', allocationValue: 10000, linkedCategoryIds: [] },
              { _id: 'line-3', name: 'Dining', allocationMethod: 'fixed', allocationValue: 5000, linkedCategoryIds: [] },
            ],
          };
        },
        summary: async (uid: string) => {
          calls.push({ method: 'budgetService.summary', userId: uid });
          return {
            totalIncome: 80000,
            totalPlanned: 30000,
            totalActual: 25000,
            allocationPercent: 37.5,
            lines: [
              {
                lineId: 'line-1',
                name: 'Groceries',
                icon: '🛒',
                plannedAmount: 15000,
                actualAmount: 10000, // 66.7% -> on_track
                variance: 5000,
                usedPercent: 66.7,
                status: 'under',
                subItems: [],
              },
              {
                lineId: 'line-2',
                name: 'Utilities',
                icon: '💡',
                plannedAmount: 10000,
                actualAmount: 9000, // 90% -> warning
                variance: 1000,
                usedPercent: 90,
                status: 'near',
                subItems: [],
              },
              {
                lineId: 'line-3',
                name: 'Dining',
                icon: '🍽️',
                plannedAmount: 5000,
                actualAmount: 6000, // 120% -> over_budget
                variance: -1000,
                usedPercent: 120,
                status: 'over',
                subItems: [],
              },
            ],
          };
        },
        lineEntries: async (uid: string) => {
          calls.push({ method: 'budgetService.lineEntries', userId: uid });
          return [];
        },
      } as unknown as McpContext['services']['budgetService'],
      summaryService: {
        monthly: async (uid: string) => {
          calls.push({ method: 'summaryService.monthly', userId: uid });
          return {
            income: 80000,
            expense: 25000,
            savings: 15000,
            investment: 10000,
            netCashFlow: 30000,
            declaredBudget: 80000,
            remaining: 55000,
            budgetUsedPct: 31.25,
          };
        },
        categoryReport: async (uid: string) => {
          calls.push({ method: 'summaryService.categoryReport', userId: uid });
          return [];
        },
        yearlyTrend: async (uid: string) => {
          calls.push({ method: 'summaryService.yearlyTrend', userId: uid });
          return [];
        },
        yearly: async (uid: string) => {
          calls.push({ method: 'summaryService.yearly', userId: uid });
          return { income: 900000, expense: 300000, savings: 200000, investment: 100000 };
        },
        accountSummaries: async (uid: string) => {
          calls.push({ method: 'summaryService.accountSummaries', userId: uid });
          return [{ accountId: 'acc-1', balance: 15000 }];
        },
      } as unknown as McpContext['services']['summaryService'],
      categoryService: {
        list: async (uid: string) => {
          calls.push({ method: 'categoryService.list', userId: uid });
          return [{ _id: 'cat-1', userId: uid, name: 'Groceries', type: 'expense' }];
        },
      } as unknown as McpContext['services']['categoryService'],
      accountService: {
        findByUser: async (uid: string) => {
          calls.push({ method: 'accountService.findByUser', userId: uid });
          return [
            { _id: 'acc-1', userId: uid, name: 'bKash Personal', type: 'mobile', provider: 'bkash', balance: 5000, isActive: true },
          ];
        },
      } as unknown as McpContext['services']['accountService'],
      payableService: {
        netPosition: async (uid: string) => {
          calls.push({ method: 'payableService.netPosition', userId: uid });
          return { totalPayable: 2000, totalReceivable: 5000, netPosition: 3000 };
        },
      } as unknown as McpContext['services']['payableService'],
    } as unknown as McpContext['services'],
  };

  return { context, calls };
}

describe('Abmiti MCP Server Integration', () => {
  let client: Client;
  let mcpServer: ReturnType<typeof createAbmitiMcpServer>;
  let calls: { method: string; userId: string; args?: unknown }[];

  beforeEach(async () => {
    resetMcpRateLimitStore();
    const mock = createMockContext('user-tenant-a');
    calls = mock.calls;
    mcpServer = createAbmitiMcpServer(mock.context);
    client = new Client({ name: 'abmiti-test-client', version: '1.0.0' });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    await mcpServer.connect(serverTransport);
    await client.connect(clientTransport);
  });

  afterEach(async () => {
    await client.close();
    await mcpServer.close();
  });

  it('registers all 10 tools, 3 resources, and 4 prompts', async () => {
    const tools = await client.listTools();
    const toolNames = tools.tools.map((t) => t.name).sort();
    assert.deepEqual(toolNames, [
      'analyze_spending_by_category',
      'create_ledger_entry',
      'get_accounts_and_net_position',
      'get_budget_health',
      'get_budget_line_transactions',
      'get_monthly_overview',
      'get_yearly_financial_trend',
      'parse_financial_sms',
      'query_transactions',
      'whoami',
    ]);

    const resources = await client.listResources();
    const uris = resources.resources.map((r) => r.uri).sort();
    assert.deepEqual(uris, [
      'abmiti://budget/current',
      'abmiti://ledger/recent',
      'abmiti://profile/overview',
    ]);

    const prompts = await client.listPrompts();
    const promptNames = prompts.prompts.map((p) => p.name).sort();
    assert.deepEqual(promptNames, [
      'debt_and_receivables_tracker',
      'investment_and_savings_review',
      'log_sms_transactions',
      'monthly_halal_audit',
    ]);
  });

  it('scopes get_monthly_overview strictly to the authenticated userId', async () => {
    const result = await client.callTool({
      name: 'get_monthly_overview',
      arguments: { month: 12, year: 2026 },
    });

    assert.equal(result.isError, undefined);
    assert.ok(calls.length > 0);
    for (const call of calls) {
      assert.equal(call.userId, 'user-tenant-a');
    }
  });

  it('computes budget health statuses accurately', async () => {
    const result = await client.callTool({
      name: 'get_budget_health',
      arguments: { month: 12, year: 2026 },
    });

    const text = (result.content as Array<{ type: string; text: string }>)[0].text;
    const parsed = JSON.parse(text);
    const statuses = Object.fromEntries(
      parsed.lines.map((l: { name: string; status: string }) => [l.name, l.status]),
    );
    assert.deepEqual(statuses, {
      Groceries: 'on_track',
      Utilities: 'warning',
      Dining: 'over_budget',
    });
  });

  it('previews SMS without writing to ledger, and creates entry on create_ledger_entry', async () => {
    const smsRes = await client.callTool({
      name: 'parse_financial_sms',
      arguments: { smsText: 'You have paid Tk 550.00 to Shwapno via bKash.' },
    });
    assert.equal(smsRes.isError, undefined);
    assert.equal(
      calls.some((c) => c.method === 'entryService.create'),
      false,
      'parse_financial_sms must be preview-only',
    );

    const createRes = await client.callTool({
      name: 'create_ledger_entry',
      arguments: {
        type: 'expense',
        amount: 550,
        categoryId: 'cat-1',
        accountId: 'acc-1',
        paymentSource: 'bkash',
        date: '2026-12-05',
        note: 'Shwapno groceries',
      },
    });
    assert.equal(createRes.isError, undefined);
    const createCall = calls.find((c) => c.method === 'entryService.create');
    assert.ok(createCall);
    assert.equal(createCall.userId, 'user-tenant-a');
  });

  it('reads profile resource without exposing sensitive fields and serves halal prompt', async () => {
    const res = await client.readResource({ uri: 'abmiti://profile/overview' });
    const content = res.contents[0] as { text: string };
    const overview = JSON.parse(content.text);
    assert.equal(overview.profile.name, 'Test User');
    assert.equal(overview.profile.passwordHash, undefined);
    assert.equal(overview.profile.email, undefined);

    const prompt = await client.getPrompt({
      name: 'monthly_halal_audit',
      arguments: { month: '12', year: '2026' },
    });
    assert.ok(prompt.messages.length > 0);
  });
});

describe('Abmiti MCP Auth & Rate Limiting', () => {
  const originalFindActiveByHash = container.mcpTokenRepo.findActiveByHash;
  const originalTouchLastUsed = container.mcpTokenRepo.touchLastUsed;
  const originalUserFindById = container.userRepo.findById;

  afterEach(() => {
    container.mcpTokenRepo.findActiveByHash = originalFindActiveByHash;
    container.mcpTokenRepo.touchLastUsed = originalTouchLastUsed;
    container.userRepo.findById = originalUserFindById;
    resetMcpRateLimitStore();
  });

  it('resolves valid PAT by SHA-256 hash and rejects unknown PATs', async () => {
    const rawPat = `${MCP_PAT_PREFIX}test_secret_value_12345`;
    const expectedHash = hashMcpToken(rawPat);

    container.mcpTokenRepo.findActiveByHash = async (hash: string) => {
      if (hash === expectedHash) {
        return {
          _id: 'pat-1',
          userId: 'user-pat-1',
          name: 'Test PAT',
          tokenPrefix: rawPat.slice(0, 14),
          tokenHash: expectedHash,
          lastUsedAt: null,
          revokedAt: null,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
      }
      return null;
    };
    container.mcpTokenRepo.touchLastUsed = async () => undefined;
    container.userRepo.findById = async (id: string) =>
      id === 'user-pat-1'
        ? ({ _id: 'user-pat-1', name: 'PAT User', email: 'pat@example.com' } as never)
        : null;

    const resolved = await resolveMcpUserId(rawPat);
    assert.equal(resolved, 'user-pat-1');

    await assert.rejects(
      () => resolveMcpUserId(`${MCP_PAT_PREFIX}revoked_or_unknown`),
      /Invalid or revoked MCP token/,
    );
  });

  it('enforces per-userId 60s rate limit independently per tenant', () => {
    const now = 1_700_000_000_000;
    assert.equal(checkMcpRateLimit('user-1', now, 2).allowed, true);
    assert.equal(checkMcpRateLimit('user-1', now + 100, 2).allowed, true);

    const blocked = checkMcpRateLimit('user-1', now + 200, 2);
    assert.equal(blocked.allowed, false);
    assert.ok(blocked.retryAfterSeconds >= 1);

    // Separate tenant has an independent quota
    assert.equal(checkMcpRateLimit('user-2', now + 200, 2).allowed, true);

    // Resets after 60s window
    assert.equal(checkMcpRateLimit('user-1', now + 60_001, 2).allowed, true);
  });
});
