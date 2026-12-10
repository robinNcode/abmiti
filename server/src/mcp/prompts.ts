import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';

export function registerPrompts(server: McpServer): void {
  // 1. monthly_halal_audit
  server.registerPrompt(
    'monthly_halal_audit',
    {
      title: 'Monthly Halal Budget & Spending Audit',
      description:
        'Audits monthly income, halal budget adherence (Living Cost, Investment, Family, Emergency, Sadaqah), warning/over-budget categories, and recommends 3 concrete adjustments.',
      argsSchema: {
        month: z
          .string()
          .optional()
          .describe('Optional month number (1-12). Defaults to current month.'),
        year: z
          .string()
          .optional()
          .describe('Optional 4-digit year (e.g., 2026). Defaults to current year.'),
      },
    },
    ({ month, year }) => {
      const now = new Date();
      const targetMonth = month?.trim() || String(now.getMonth() + 1);
      const targetYear = year?.trim() || String(now.getFullYear());

      return {
        messages: [
          {
            role: 'user',
            content: {
              type: 'text',
              text: [
                `Please perform a comprehensive Monthly Halal Financial Audit for month ${targetMonth}, year ${targetYear} in BDT (৳).`,
                '',
                'Follow these steps:',
                `1. Call \`get_monthly_overview\` with month=${targetMonth} and year=${targetYear}.`,
                `2. Call \`get_budget_health\` with month=${targetMonth} and year=${targetYear}.`,
                `3. Call \`analyze_spending_by_category\` with month=${targetMonth} and year=${targetYear} (optionally monthsBack=3 for context).`,
                '',
                'Then deliver a structured review covering:',
                '(a) Halal allocation adherence across Living Cost, Investment, Wife/Family Expenses, Emergency Fund, and Charity (Sadaqah).',
                '(b) Any budget lines or categories in Warning (80–100% used) or Over Budget (>100% used), highlighting exact BDT (৳) variances.',
                '(c) 3 concrete, actionable adjustments for next month aligned with halal personal finance principles.',
              ].join('\n'),
            },
          },
        ],
      };
    }
  );

  // 2. investment_and_savings_review
  server.registerPrompt(
    'investment_and_savings_review',
    {
      title: 'Halal Investment & Savings Runway Review',
      description:
        'Evaluates yearly savings rate consistency, idle cash vs. deployed halal investments, and emergency fund runway in months.',
      argsSchema: {
        year: z
          .string()
          .optional()
          .describe('Optional 4-digit year (e.g., 2026). Defaults to current year.'),
      },
    },
    ({ year }) => {
      const targetYear = year?.trim() || String(new Date().getFullYear());

      return {
        messages: [
          {
            role: 'user',
            content: {
              type: 'text',
              text: [
                `Please review my savings and halal investment posture for ${targetYear} in BDT (৳).`,
                '',
                'Follow these steps:',
                `1. Call \`get_yearly_financial_trend\` for year=${targetYear}.`,
                '2. Call `get_accounts_and_net_position` to inspect liquid cash across bank/bKash/Nagad accounts, investments, receivables, and payables.',
                `3. Call \`query_transactions\` for type="investment" and type="savings" in ${targetYear} to see deployment consistency.`,
                '',
                'Then analyze:',
                '- Month-by-month savings rate consistency.',
                '- Idle liquid cash vs. deployed halal investments (avoiding riba-based instruments).',
                '- Emergency fund runway in months based on average monthly living expenses, plus practical next steps.',
              ].join('\n'),
            },
          },
        ],
      };
    }
  );

  // 3. debt_and_receivables_tracker
  server.registerPrompt(
    'debt_and_receivables_tracker',
    {
      title: 'Debt (Payables) & Receivables Tracker',
      description:
        'Summarizes who/what the user owes vs. what is owed to them and proposes a repayment/collection priority plan.',
    },
    () => ({
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: [
              'Please review my open debts (payables) and money owed to me (receivables) in BDT (৳).',
              '',
              'Follow these steps:',
              '1. Call `get_accounts_and_net_position` to get overall net worth, total open payables, and total open receivables.',
              '2. Call `query_transactions` with type="payable" and again with type="receivable" to inspect individual entries and notes.',
              '',
              'Then summarize:',
              '- Who/what I owe (payables) vs. who owes me (receivables), with amounts and dates.',
              '- Net debt/receivable position against liquid cash.',
              '- A prioritized, halal-friendly repayment and collection action plan.',
            ].join('\n'),
          },
        },
      ],
    })
  );

  // 4. log_sms_transactions
  server.registerPrompt(
    'log_sms_transactions',
    {
      title: 'Log Bank / Mobile Wallet SMS Transactions',
      description:
        'Parses pasted bKash, Nagad, Rocket, or bank SMS messages, matches categories/accounts, asks for confirmation, and logs approved entries.',
      argsSchema: {
        raw_sms_messages: z
          .string()
          .min(1)
          .describe('One or more raw bank, bKash, Nagad, or Rocket SMS messages to parse.'),
      },
    },
    ({ raw_sms_messages }) => ({
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: [
              'Please parse the following financial SMS message(s) and help me log them into Abmiti:',
              '',
              '```',
              raw_sms_messages,
              '```',
              '',
              'Follow these steps:',
              '1. Read `abmiti://profile/overview` if needed to confirm my exact categoryIds and accountIds.',
              '2. Call `parse_financial_sms` for each SMS message (this does NOT save yet).',
              '3. Present a clear confirmation table showing: Date, Type, Amount (BDT ৳), Suggested Category, Payment Source/Account, and Note.',
              '4. Wait for my explicit confirmation before calling `create_ledger_entry` for the approved entries.',
            ].join('\n'),
          },
        },
      ],
    })
  );
}
