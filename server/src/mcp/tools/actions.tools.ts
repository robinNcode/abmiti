import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { McpContext } from '../context';
import { AppError } from '../../shared/utils/errors';
import { formatEntryForMcp, jsonToolResponse, round2 } from '../utils';

function inferSuggestedType(smsText: string): 'income' | 'expense' {
  const lower = smsText.toLowerCase();
  if (
    lower.includes('received tk') ||
    lower.includes('cash in') ||
    lower.includes('credited') ||
    lower.includes('salary') ||
    lower.includes('deposited')
  ) {
    return 'income';
  }
  return 'expense';
}

export function registerActionTools(server: McpServer, context: McpContext): void {
  const { userId, services } = context;

  // 1. parse_financial_sms
  server.registerTool(
    'parse_financial_sms',
    {
      title: 'Parse Financial SMS (Preview Only)',
      description:
        'Parses a raw Bangladesh bank, bKash, Nagad, or Rocket SMS using Abmiti’s SMS parser to extract amount (BDT ৳), payment source, bank/provider, date, reference, and matching user account/category suggestions WITHOUT saving anything to the ledger. Always show the preview to the user and ask for confirmation before calling create_ledger_entry.',
      inputSchema: {
        smsText: z
          .string()
          .trim()
          .min(5)
          .max(2000)
          .describe('Raw SMS text from a bank, bKash, Nagad, or Rocket notification.'),
      },
    },
    async ({ smsText }) => {
      const [parsed, accounts, categories] = await Promise.all([
        services.entryService.parseSms(smsText),
        services.accountService.findByUser(userId),
        services.categoryService.list(userId),
      ]);

      const suggestedType = inferSuggestedType(smsText);

      const matchedAccount = accounts.find((acc) => {
        if (parsed.accountNumber && acc.accountNumber) {
          const tail = parsed.accountNumber.replace(/\D/g, '').slice(-4);
          if (tail && acc.accountNumber.includes(tail)) return true;
        }
        if (parsed.bank && acc.provider) {
          if (acc.provider.toLowerCase().includes(parsed.bank.toLowerCase())) return true;
        }
        return (
          (parsed.source === 'bkash' && Boolean(acc.provider?.toLowerCase().includes('bkash'))) ||
          (parsed.source === 'nagad' && Boolean(acc.provider?.toLowerCase().includes('nagad')))
        );
      });

      const candidateCategories = categories
        .filter((c) => c.type === suggestedType)
        .map((c) => ({
          id: String(c._id),
          name: c.name,
          type: c.type,
        }));

      return jsonToolResponse({
        saved: false,
        requiresConfirmation: true,
        currency: 'BDT (৳)',
        parsed: {
          amountBDT: parsed.amount !== null ? round2(parsed.amount) : null,
          source: parsed.source,
          bankOrProvider: parsed.bank ?? null,
          date: parsed.date ?? new Date().toISOString().slice(0, 10),
          reference: parsed.reference ?? null,
          accountNumber: parsed.accountNumber ?? null,
          confidence: parsed.confidence,
        },
        suggestedType,
        matchedAccount: matchedAccount
          ? {
              id: String(matchedAccount._id),
              name: matchedAccount.name,
              provider: matchedAccount.provider,
              type: matchedAccount.type,
            }
          : null,
        candidateCategories,
      });
    }
  );

  // 2. create_ledger_entry
  server.registerTool(
    'create_ledger_entry',
    {
      title: 'Create Ledger Entry',
      description:
        'Creates a new BDT (৳) ledger entry for the authenticated user after validating categoryId and optional accountId ownership. IMPORTANT: Always confirm the exact entry details (type, amount in BDT, category, source/account, date, note) with the user before calling this tool.',
      inputSchema: {
        type: z
          .enum(['income', 'expense', 'savings', 'investment', 'payable', 'receivable'])
          .describe('Ledger entry type.'),
        amount: z
          .number()
          .positive()
          .finite()
          .describe('Positive transaction amount in BDT (৳).'),
        categoryId: z
          .string()
          .trim()
          .min(1)
          .describe('Valid category ID belonging to the user (from abmiti://profile/overview or parse_financial_sms).'),
        source: z
          .enum(['bank', 'bkash', 'nagad', 'cash', 'card', 'other'])
          .default('cash')
          .describe('Payment rail used for the transaction.'),
        accountId: z
          .string()
          .trim()
          .min(1)
          .optional()
          .describe('Optional user account ID (bank or mobile wallet) belonging to the user.'),
        note: z
          .string()
          .max(500)
          .default('')
          .describe('Optional short description or note (encrypted at rest).'),
        date: z
          .string()
          .optional()
          .describe('Optional ISO date string (YYYY-MM-DD or full ISO timestamp). Defaults to today.'),
        parsedFromSms: z
          .boolean()
          .optional()
          .describe('Set to true when logging an entry confirmed from parse_financial_sms.'),
      },
    },
    async ({ type, amount, categoryId, source, accountId, note, date, parsedFromSms }) => {
      let resolvedDate: string | undefined;
      if (date !== undefined) {
        const parsedDate = new Date(date);
        if (Number.isNaN(parsedDate.getTime())) {
          throw new AppError('Invalid date format. Provide a valid ISO date string.', 400);
        }
        resolvedDate = parsedDate.toISOString();
      } else {
        resolvedDate = new Date().toISOString();
      }

      const created = await services.entryService.create(userId, {
        type,
        amount: round2(amount),
        categoryId,
        source,
        accountId,
        note,
        date: resolvedDate,
        parsedFromSms: parsedFromSms ?? false,
      });

      return jsonToolResponse({
        created: true,
        currency: 'BDT (৳)',
        entry: formatEntryForMcp(created),
      });
    }
  );
}
