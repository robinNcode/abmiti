import { container } from '../../../container';
import {
  IJournalRepository,
  ILedgerAccountRepository,
  IPeriodRepository,
  IRecurringIncomeRuleRepository,
} from '../../../shared/types/accounting.repositories';
import { Money } from '../domain/money';
import { defaultNormalSide } from '../domain/seed-accounts';
import { IJournalEntry, ILedgerAccount } from '../domain/types';
import { AccountingConfig, accountingConfigService } from './accounting-config.service';
import { PostingService } from './posting.service';

export interface EntryLikeForPosting {
  id: string;
  type: 'income' | 'expense' | 'savings' | 'investment' | 'payable' | 'receivable';
  amount: number;
  note?: string;
  source: string;
  accountId?: string;
  date: Date | string;
  parsedFromSms?: boolean;
}

function toLocalDateString(date: Date | string): string {
  if (typeof date === 'string') {
    if (/^\d{4}-\d{2}-\d{2}$/.test(date)) return date;
    const parsed = new Date(date);
    if (!Number.isNaN(parsed.getTime())) {
      const y = parsed.getFullYear();
      const m = String(parsed.getMonth() + 1).padStart(2, '0');
      const d = String(parsed.getDate()).padStart(2, '0');
      return `${y}-${m}-${d}`;
    }
    return date.slice(0, 10);
  }
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export class AutoPostingService {
  constructor(
    private readonly accountRepo: ILedgerAccountRepository,
    private readonly journalRepo: IJournalRepository,
    private readonly periodRepo: IPeriodRepository,
    private readonly ruleRepo: IRecurringIncomeRuleRepository,
    private readonly postingService: PostingService,
    private readonly configLoader: () => Promise<AccountingConfig> = () =>
      accountingConfigService.getConfig(),
  ) {}

  async ensureUserConfigured(userId: string): Promise<{
    accounts: ILedgerAccount[];
    config: AccountingConfig;
  }> {
    const config = await this.configLoader();
    let accounts = await this.accountRepo.findByUser(userId, true);

    if (accounts.length === 0) {
      accounts = await this.accountRepo.createMany(
        config.ledgerHeads.map((h) => ({
          userId,
          code: h.code,
          name: h.name,
          type: h.type,
          normalSide: defaultNormalSide(h.type),
          isSystem: Boolean(h.isSystem),
          isActive: true,
          currency: 'BDT',
          parentId: null,
          meta: h.role ? { role: h.role } : {},
        })),
      );
    }

    const rules = await this.ruleRepo.findActiveByUser(userId);
    if (rules.length === 0) {
      const byCode = new Map(accounts.map((a) => [a.code, a]));
      const salaryBank = byCode.get(config.defaultSalaryRule.accountCode);
      const salaryInc = byCode.get(config.defaultSalaryRule.incomeAccountCode);
      if (salaryBank && salaryInc) {
        await this.ruleRepo.upsert(userId, {
          accountId: salaryBank.id,
          incomeAccountId: salaryInc.id,
          label: 'Salary',
          expectedAmountPaisa: null,
          tolerancePct: config.defaultSalaryRule.tolerancePct,
          windowStartDay: config.defaultSalaryRule.windowStartDay,
          windowEndDay: config.defaultSalaryRule.windowEndDay,
          detectionMode: config.defaultSalaryRule.detectionMode,
          isActive: true,
        });
      }
    }

    return { accounts, config };
  }

  private resolveAssetAccount(
    accounts: ILedgerAccount[],
    config: AccountingConfig,
    source: string,
    legacyAccountId?: string,
  ): ILedgerAccount {
    const byCode = new Map(accounts.map((a) => [a.code, a]));
    if (legacyAccountId) {
      const linked = accounts.find((a) => a.meta?.legacyAccountId === legacyAccountId);
      if (linked) return linked;
    }
    const mappedCode = config.sourceMappings[source] ?? '1900';
    return byCode.get(mappedCode) ?? byCode.get('1900') ?? accounts[0];
  }

  private resolveCounterAccount(
    accounts: ILedgerAccount[],
    config: AccountingConfig,
    entryType: EntryLikeForPosting['type'],
    categoryName: string,
    note?: string,
  ): ILedgerAccount {
    const byCode = new Map(accounts.map((a) => [a.code, a]));
    const normCat = categoryName.trim().toLowerCase();
    const normNote = (note ?? '').trim().toLowerCase();

    // DPS / Savings entered under Expense should still capitalize into DPS Savings (1300)
    // rather than polluting Miscellaneous Expense (5900).
    if (
      entryType === 'expense' &&
      (normCat === 'savings' || normCat.includes('dps') || normNote.includes('dps'))
    ) {
      const dpsAcc = byCode.get('1300');
      if (dpsAcc) return dpsAcc;
    }

    // Check specific note keywords first (e.g. "Wifi bill" under Home -> 5310 Internet,
    // "Mobile Bill" under Utility -> 5200 Mobile Recharge) before broader category rules.
    if (normNote) {
      for (const rule of config.categoryMappings) {
        if (rule.entryType === entryType && normNote.includes(rule.keyword.toLowerCase())) {
          const hit = byCode.get(rule.accountCode);
          if (hit) return hit;
        }
      }
      if (entryType === 'expense' && (normNote.includes('mobile bill') || normNote.includes('mobile recharge'))) {
        const mobileAcc = byCode.get('5200');
        if (mobileAcc) return mobileAcc;
      }
    }

    for (const rule of config.categoryMappings) {
      if (rule.entryType === entryType && normCat.includes(rule.keyword.toLowerCase())) {
        const hit = byCode.get(rule.accountCode);
        if (hit) return hit;
      }
    }

    if (entryType === 'income') return byCode.get('4080') ?? byCode.get('4010')!;
    if (entryType === 'savings' || entryType === 'investment') return byCode.get('1300')!;
    if (entryType === 'payable') return byCode.get('2000')!;
    if (entryType === 'receivable') return byCode.get('1400')!;
    return byCode.get('5900')!;
  }

  async postForEntry(
    userId: string,
    entry: EntryLikeForPosting,
    categoryName: string,
    versionSuffix = '',
  ): Promise<IJournalEntry | null> {
    const amtPaisa = Money.fromBdt(entry.amount).paisa;
    if (amtPaisa <= 0) return null;

    const { accounts, config } = await this.ensureUserConfigured(userId);
    const assetAcc = this.resolveAssetAccount(accounts, config, entry.source, entry.accountId);
    const counterAcc = this.resolveCounterAccount(accounts, config, entry.type, categoryName, entry.note);

    const entryDate = toLocalDateString(entry.date);
    const description = entry.note?.trim() || `${entry.type}: ${categoryName}`;
    const isDebitToAsset = entry.type === 'income';

    const { entry: posted } = await this.postingService.post({
      userId,
      entryDate,
      description,
      sourceType: entry.parsedFromSms ? 'SMS' : 'MANUAL',
      idempotencyKey: `entry:${entry.id}${versionSuffix}`,
      createdBy: userId,
      lines: isDebitToAsset
        ? [
            { accountId: assetAcc.id, debitPaisa: amtPaisa, creditPaisa: 0, memo: description },
            { accountId: counterAcc.id, debitPaisa: 0, creditPaisa: amtPaisa, memo: description },
          ]
        : [
            { accountId: counterAcc.id, debitPaisa: amtPaisa, creditPaisa: 0, memo: description },
            { accountId: assetAcc.id, debitPaisa: 0, creditPaisa: amtPaisa, memo: description },
          ],
    });
    return posted;
  }

  async reverseForEntry(userId: string, entryId: string, reason: string): Promise<void> {
    // Find latest unreversed journal entry with idempotencyKey starting with `entry:${entryId}`
    let candidate = await this.journalRepo.findByIdempotencyKey(userId, `entry:${entryId}`);
    let v = 1;
    while (true) {
      const next = await this.journalRepo.findByIdempotencyKey(userId, `entry:${entryId}:v${v}`);
      if (!next) break;
      candidate = next;
      v++;
    }
    if (!candidate) return;
    const alreadyRev = await this.journalRepo.findReversalOf(userId, candidate.id);
    if (alreadyRev) return;
    await this.postingService.reverse(userId, candidate.id, reason, userId);
  }

  async updateForEntry(
    userId: string,
    entry: EntryLikeForPosting,
    categoryName: string,
  ): Promise<IJournalEntry | null> {
    await this.reverseForEntry(userId, entry.id, 'Entry updated');
    let v = 1;
    while (await this.journalRepo.findByIdempotencyKey(userId, `entry:${entry.id}:v${v}`)) {
      v++;
    }
    return this.postForEntry(userId, entry, categoryName, `:v${v}`);
  }

  async postTransfer(
    userId: string,
    input: {
      fromAccountId: string;
      toAccountId: string;
      amountPaisa: number;
      feePaisa?: number;
      entryDate: string;
      description?: string;
      idempotencyKey: string;
    },
  ): Promise<{ transferEntry: IJournalEntry; feeEntry?: IJournalEntry }> {
    const { accounts } = await this.ensureUserConfigured(userId);
    const byId = new Map(accounts.map((a) => [a.id, a]));
    const fromAcc = byId.get(input.fromAccountId);
    const toAcc = byId.get(input.toAccountId);
    if (!fromAcc || !toAcc) throw new Error('Source or destination ledger account not found');

    const desc = input.description?.trim() || `Transfer: ${fromAcc.name} → ${toAcc.name}`;
    const { entry: transferEntry } = await this.postingService.post({
      userId,
      entryDate: input.entryDate,
      description: desc,
      sourceType: 'MANUAL',
      idempotencyKey: input.idempotencyKey,
      createdBy: userId,
      lines: [
        { accountId: toAcc.id, debitPaisa: input.amountPaisa, creditPaisa: 0, memo: desc },
        { accountId: fromAcc.id, debitPaisa: 0, creditPaisa: input.amountPaisa, memo: desc },
      ],
    });

    let feeEntry: IJournalEntry | undefined;
    if (input.feePaisa && input.feePaisa > 0) {
      const feeAcc = accounts.find((a) => a.code === '5100') ?? accounts.find((a) => a.type === 'EXPENSE')!;
      const res = await this.postingService.post({
        userId,
        entryDate: input.entryDate,
        description: `Transfer fee (${fromAcc.name})`,
        sourceType: 'MANUAL',
        idempotencyKey: `${input.idempotencyKey}:fee`,
        createdBy: userId,
        lines: [
          { accountId: feeAcc.id, debitPaisa: input.feePaisa, creditPaisa: 0, memo: 'Transfer fee' },
          { accountId: fromAcc.id, debitPaisa: 0, creditPaisa: input.feePaisa, memo: 'Transfer fee' },
        ],
      });
      feeEntry = res.entry;
    }

    if (fromAcc.meta?.legacyAccountId) {
      const totalDebitBdt = (input.amountPaisa + (input.feePaisa ?? 0)) / 100;
      await container.accountRepo.updateBalance(userId, String(fromAcc.meta.legacyAccountId), -totalDebitBdt);
    }
    if (toAcc.meta?.legacyAccountId) {
      await container.accountRepo.updateBalance(userId, String(toAcc.meta.legacyAccountId), input.amountPaisa / 100);
    }

    return { transferEntry, feeEntry };
  }
}


export function createAutoPostingService(): AutoPostingService {
  const postingService = new PostingService(
    container.ledgerAccountRepo,
    container.journalRepo,
    container.periodRepo,
  );
  return new AutoPostingService(
    container.ledgerAccountRepo,
    container.journalRepo,
    container.periodRepo,
    container.recurringIncomeRuleRepo,
    postingService,
  );
}
