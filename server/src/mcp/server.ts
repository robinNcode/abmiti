import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { McpContext } from './context';
import { registerAnalyticsTools } from './tools/analytics.tools';

export function createAbmitiMcpServer(context: McpContext): McpServer {
  const server = new McpServer({
    name: 'abmiti-mcp',
    version: '1.0.0',
  });

  server.registerTool(
    'whoami',
    {
      title: 'Get Authenticated Abmiti User',
      description:
        'Returns the authenticated Abmiti user profile, default currency (BDT ৳), and account context.',
    },
    async () => {
      const user = await context.services.authService.getMe(context.userId);
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(
              {
                userId: String(user._id),
                name: user.name,
                email: user.email,
                currency: 'BDT',
                currencySymbol: '৳',
                monthlyBudgetTarget: user.budget,
              },
              null,
              2,
            ),
          },
        ],
      };
    },
  );

  // Phase 2: Analytics & read tools (server/src/mcp/tools/analytics.tools.ts)
  registerAnalyticsTools(server, context);

  // Phase 3: Budget & action tools (server/src/mcp/tools/budget.tools.ts, actions.tools.ts)
  // Phase 4: Resources & prompts (server/src/mcp/resources.ts, prompts.ts)

  return server;
}
