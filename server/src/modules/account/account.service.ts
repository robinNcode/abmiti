import { container } from '../../container';
import { env } from '../../config/env';
import { IAccount, IAccountInput } from '../../shared/types';
import { Money } from '../accounting/domain/money';
import { ILedgerAccount } from '../accounting/domain/types';
import { createAutoPostingService } from '../accounting/services/auto-posting.service';
import { PostingService } from '../accounting/services/posting.service';

function nextLedgerCode(accounts: ILedgerAccount[], type: 'bank' | 'mobile'): string {
  const used = new Set(accounts.map((a) => a.code));
  const start = type === 'bank' ? 1120 : 1210;
  const end = type === 'bank' ? 1199 : 1299;
  for (let code = start; code <= end; code += 10) {
    if (!used.has(String(code))) return String(code);
  }
  for (let code = start; code <= end; code += 1) {
    if (!used.has(String(code))) return String(code);
  }
  return String(Date.now()).slice(-6);
}

async function syncCreatedAccountToLedger(userId: string, account: IAccount): Promise<void> {
  if (!env.ACCOUNTING_V2) return;
  const { accounts } = await createAutoPostingService().ensureUserConfigured(userId);
  const legacyId = String(account._id);
  const normName = account.name.trim().toLowerCase();

  let ledgerAcc = accounts.find((a) => a.meta?.legacyAccountId === legacyId);
  if (!ledgerAcc) {
    const nameMatch = accounts.find(
      (a) =>
        a.type === 'ASSET' &&
        !a.meta?.legacyAccountId &&
        (a.name.trim().toLowerCase() === normName ||
          (account.provider && a.name.trim().toLowerCase().includes(account.provider.toLowerCase()))),
    );
    if (nameMatch) {
      ledgerAcc =
        (await container.ledgerAccountRepo.update(userId, nameMatch.id, {
          name: account.name,
          isActive: account.isActive,
          meta: {
            ...(nameMatch.meta ?? {}),
            legacyAccountId: legacyId,
            institution: account.bankName,
            provider: account.provider,
            maskedAccountNumber: account.accountNumber,
          },
        })) ?? nameMatch;
    } else {
      const code = nextLedgerCode(accounts, account.type);
      ledgerAcc = await container.ledgerAccountRepo.create({
        userId,
        code,
        name: account.name,
        type: 'ASSET',
        normalSide: 'DEBIT',
        isSystem: false,
        isActive: account.isActive,
        currency: 'BDT',
        parentId: null,
        meta: {
          role: account.type === 'bank' ? 'BANK' : 'WALLET',
          legacyAccountId: legacyId,
          institution: account.bankName,
          provider: account.provider,
          maskedAccountNumber: account.accountNumber,
        },
      });
    }
  }

  if (account.balance && account.balance > 0) {
    const equityAcc = accounts.find((a) => a.code === '3000' || a.meta?.role === 'OPENING_EQUITY');
    if (equityAcc) {
      const amtPaisa = Money.fromBdt(account.balance).paisa;
      const today = new Date();
      const entryDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
      const postingService = new PostingService(
        container.ledgerAccountRepo,
        container.journalRepo,
        container.periodRepo,
      );
      await postingService.post({
        userId,
        entryDate,
        description: `Opening balance: ${account.name}`,
        sourceType: 'SYSTEM',
        idempotencyKey: `opening:account:${legacyId}`,
        createdBy: userId,
        lines: [
          { accountId: ledgerAcc.id, debitPaisa: amtPaisa, creditPaisa: 0, memo: `Opening balance (${account.name})` },
          { accountId: equityAcc.id, debitPaisa: 0, creditPaisa: amtPaisa, memo: `Opening Balance Equity (${account.name})` },
        ],
      });
    }
  }
}

export const accountService = {
  async create(userId: string, input: IAccountInput): Promise<IAccount> {
    const created = await container.accountRepo.create({ ...input, user: userId });
    await syncCreatedAccountToLedger(userId, created);
    return created;
  },

  async findByUser(userId: string): Promise<IAccount[]> {
    return container.accountRepo.findByUser(userId);
  },

  async findById(userId: string, accountId: string): Promise<IAccount | null> {
    return container.accountRepo.findById(userId, accountId);
  },

  async update(userId: string, accountId: string, input: Partial<IAccountInput>): Promise<IAccount | null> {
    const updated = await container.accountRepo.update(userId, accountId, input);
    if (updated && env.ACCOUNTING_V2) {
      const ledgerAccounts = await container.ledgerAccountRepo.findByUser(userId, true);
      const linked = ledgerAccounts.find((a) => a.meta?.legacyAccountId === accountId);
      if (linked) {
        await container.ledgerAccountRepo.update(userId, linked.id, {
          name: updated.name,
          isActive: updated.isActive,
          meta: {
            ...(linked.meta ?? {}),
            institution: updated.bankName,
            provider: updated.provider,
            maskedAccountNumber: updated.accountNumber,
          },
        });
      }
    }
    return updated;
  },

  async delete(userId: string, accountId: string): Promise<boolean> {
    const deleted = await container.accountRepo.softDelete(userId, accountId);
    if (deleted && env.ACCOUNTING_V2) {
      const ledgerAccounts = await container.ledgerAccountRepo.findByUser(userId, true);
      const linked = ledgerAccounts.find((a) => a.meta?.legacyAccountId === accountId);
      if (linked) {
        await container.ledgerAccountRepo.update(userId, linked.id, { isActive: false });
      }
    }
    return deleted;
  },

  async updateBalance(userId: string, accountId: string, amount: number): Promise<IAccount | null> {
    return container.accountRepo.updateBalance(userId, accountId, amount);
  },
};
