import { container } from '../../../container';
import { Money } from '../domain/money';
import { ILedgerAccount } from '../domain/types';
import { PostingService } from './posting.service';

export interface MonthlyComparison {
  monthKey: string; // YYYY-MM
  legacyIncomePaisa: number;
  legacyExpensePaisa: number;
  v2IncomePaisa: number;
  v2ExpensePaisa: number;
  collapsedTransfersCount: number;
  suspenseCount: number;
}

export interface MigrationDryRunReport {
  totalLegacyEntries: number;
  mappedEntries: number;
  collapsedTransferPairs: number;
  suspenseItems: number;
  monthlyComparison: MonthlyComparison[];
}

export class LegacyMigrationService {
  constructor(private readonly postingService: PostingService) {}

  private mapLegacyCategoryToAccount(
    accounts: ILedgerAccount[],
    categoryName: string,
    entryType: string,
  ): ILedgerAccount {
    const norm = categoryName.trim().toLowerCase();
    const byCode = new Map(accounts.map((a) => [a.code, a]));

    if (entryType === 'income') {
      if (norm.includes('salary')) return byCode.get('4010')!;
      if (norm.includes('freelance')) return byCode.get('4020')!;
      if (norm.includes('business')) return byCode.get('4030')!;
      if (norm.includes('gift')) return byCode.get('4040')!;
      if (norm.includes('cashback')) return byCode.get('4090')!;
      return byCode.get('4080')!;
    }
    if (entryType === 'savings' || entryType === 'investment') {
      return byCode.get('1300')!;
    }
    if (norm.includes('home') || norm.includes('rent')) return byCode.get('5010')!;
    if (norm.includes('food') || norm.includes('grocer')) return byCode.get('5020')!;
    if (norm.includes('transport')) return byCode.get('5030')!;
    if (norm.includes('education')) return byCode.get('5040')!;
    if (norm.includes('health')) return byCode.get('5050')!;
    if (norm.includes('shopping')) return byCode.get('5060')!;
    if (norm.includes('entertain')) return byCode.get('5070')!;
    if (norm.includes('travel')) return byCode.get('5080')!;
    if (norm.includes('charity') || norm.includes('sadaqah')) return byCode.get('5090')!;
    if (norm.includes('utility') || norm.includes('internet') || norm.includes('wifi')) return byCode.get('5300')!;
    if (norm.includes('recharge') || norm.includes('mobile')) return byCode.get('5200')!;
    if (norm.includes('loan') || norm.includes('due')) return byCode.get('5400')!;
    return byCode.get('5900')!;
  }

  private resolveSourceAssetAccount(accounts: ILedgerAccount[], source: string, accountId?: string): ILedgerAccount {
    const byCode = new Map(accounts.map((a) => [a.code, a]));
    if (accountId) {
      const linked = accounts.find((a) => a.meta?.legacyAccountId === accountId);
      if (linked) return linked;
    }
    if (source === 'bkash') return byCode.get('1200')!;
    if (source === 'bank') return byCode.get('1100')!;
    if (source === 'cash') return byCode.get('1010')!;
    return byCode.get('1900')!;
  }

  async run(userId: string, apply: boolean): Promise<MigrationDryRunReport> {
    const accounts = await this.postingService.ensureAccountsSeeded(userId);
    const categories = await container.categoryRepo.findByUser(userId);
    const catById = new Map(categories.map((c) => [String(c._id), c]));

    const { data: legacyEntries } = await container.entryRepo.findMany(
      userId,
      {},
      { page: 1, limit: 10000 },
    );

    const monthlyMap = new Map<string, MonthlyComparison>();
    const getMonth = (mk: string): MonthlyComparison => {
      const m = monthlyMap.get(mk) ?? {
        monthKey: mk,
        legacyIncomePaisa: 0,
        legacyExpensePaisa: 0,
        v2IncomePaisa: 0,
        v2ExpensePaisa: 0,
        collapsedTransfersCount: 0,
        suspenseCount: 0,
      };
      monthlyMap.set(mk, m);
      return m;
    };

    // Detect legacy transfer pairs: same amount, same date (or +-1 day), one expense + one income, different sources
    const usedIds = new Set<string>();
    const pairs: { outEntry: any; inEntry: any }[] = [];
    for (let i = 0; i < legacyEntries.length; i++) {
      const a = legacyEntries[i];
      if (usedIds.has(String(a._id)) || a.type !== 'expense') continue;
      const aDate = new Date(a.date).getTime();
      const match = legacyEntries.find((b) => {
        if (usedIds.has(String(b._id)) || b.type !== 'income') return false;
        if (Math.round(b.amount * 100) !== Math.round(a.amount * 100)) return false;
        if (b.source === a.source) return false;
        return Math.abs(new Date(b.date).getTime() - aDate) <= 24 * 60 * 60 * 1000;
      });
      if (match) {
        usedIds.add(String(a._id));
        usedIds.add(String(match._id));
        pairs.push({ outEntry: a, inEntry: match });
      }
    }

    let suspenseItems = 0;
    for (const pair of pairs) {
      const amtPaisa = Money.fromBdt(pair.outEntry.amount).paisa;
      const mk = new Date(pair.outEntry.date).toISOString().slice(0, 7);
      const m = getMonth(mk);
      m.legacyExpensePaisa += amtPaisa;
      m.legacyIncomePaisa += amtPaisa;
      m.collapsedTransfersCount += 1;

      if (apply) {
        const srcAcc = this.resolveSourceAssetAccount(accounts, pair.outEntry.source, pair.outEntry.account?.toString());
        const dstAcc = this.resolveSourceAssetAccount(accounts, pair.inEntry.source, pair.inEntry.account?.toString());
        await this.postingService.post({
          userId,
          entryDate: new Date(pair.outEntry.date).toISOString().slice(0, 10),
          description: `Migrated transfer: ${srcAcc.name} → ${dstAcc.name}`,
          sourceType: 'MIGRATION',
          idempotencyKey: `migrate:pair:${String(pair.outEntry._id)}:${String(pair.inEntry._id)}`,
          createdBy: userId,
          lines: [
            { accountId: dstAcc.id, debitPaisa: amtPaisa, creditPaisa: 0, memo: 'Migrated transfer in' },
            { accountId: srcAcc.id, debitPaisa: 0, creditPaisa: amtPaisa, memo: 'Migrated transfer out' },
          ],
        });
      }
    }

    for (const entry of legacyEntries) {
      const id = String(entry._id);
      if (usedIds.has(id)) continue;
      const amtPaisa = Money.fromBdt(entry.amount).paisa;
      if (amtPaisa <= 0) continue;

      const dateStr = new Date(entry.date).toISOString().slice(0, 10);
      const mk = dateStr.slice(0, 7);
      const m = getMonth(mk);

      if (entry.type === 'income') m.legacyIncomePaisa += amtPaisa;
      if (entry.type === 'expense' || entry.type === 'investment') m.legacyExpensePaisa += amtPaisa;

      const cat = catById.get(String(entry.category));
      const assetAcc = this.resolveSourceAssetAccount(accounts, entry.source, entry.account?.toString());
      const targetAcc = this.mapLegacyCategoryToAccount(accounts, cat?.name ?? 'Other', entry.type);

      if (targetAcc.type === 'INCOME') m.v2IncomePaisa += amtPaisa;
      if (targetAcc.type === 'EXPENSE') m.v2ExpensePaisa += amtPaisa;
      if (assetAcc.code === '1900') {
        suspenseItems++;
        m.suspenseCount++;
      }

      if (apply) {
        const isCreditToTarget = entry.type === 'income' || entry.type === 'payable';
        await this.postingService.post({
          userId,
          entryDate: dateStr,
          description: entry.note || `Migrated ${entry.type}`,
          sourceType: 'MIGRATION',
          idempotencyKey: `migrate:entry:${id}`,
          createdBy: userId,
          lines: isCreditToTarget
            ? [
                { accountId: assetAcc.id, debitPaisa: amtPaisa, creditPaisa: 0 },
                { accountId: targetAcc.id, debitPaisa: 0, creditPaisa: amtPaisa },
              ]
            : [
                { accountId: targetAcc.id, debitPaisa: amtPaisa, creditPaisa: 0 },
                { accountId: assetAcc.id, debitPaisa: 0, creditPaisa: amtPaisa },
              ],
        });
      }
    }

    return {
      totalLegacyEntries: legacyEntries.length,
      mappedEntries: legacyEntries.length - pairs.length,
      collapsedTransferPairs: pairs.length,
      suspenseItems,
      monthlyComparison: Array.from(monthlyMap.values()).sort((a, b) => a.monthKey.localeCompare(b.monthKey)),
    };
  }
}
