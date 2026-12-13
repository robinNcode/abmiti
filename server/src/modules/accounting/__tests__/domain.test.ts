import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Money } from '../domain/money';
import { JournalEntryAggregate, DomainInvariantError } from '../domain/journal-entry';
import { buildSeedChartOfAccounts } from '../domain/seed-accounts';

describe('Money value object', () => {
  it('parses decimal strings without floating point drift', () => {
    const a = Money.fromDecimalString('0.10');
    const b = Money.fromDecimalString('0.20');
    assert.equal(a.add(b).toDecimalString(), '0.30');
    assert.equal(a.add(b).paisa, 30);

    const salary = Money.fromDecimalString('51,667.00');
    assert.equal(salary.paisa, 5166700);
    assert.equal(salary.toDecimalString(), '51667.00');
  });

  it('rejects >2 decimal places with non-zero digits', () => {
    assert.throws(() => Money.fromDecimalString('10.125'), RangeError);
  });

  it('computes percentages in basis points', () => {
    const salary = Money.fromDecimalString('51667.00');
    const expenses = Money.fromDecimalString('1825.00');
    assert.equal(expenses.percentOf(salary), 3.53);
  });
});

describe('JournalEntryAggregate invariants', () => {
  it('accepts a valid balanced entry', () => {
    const agg = JournalEntryAggregate.create({
      userId: 'u1',
      entryDate: '2026-12-09',
      description: 'Salary credit',
      sourceType: 'SMS',
      idempotencyKey: 'sms:1',
      createdBy: 'u1',
      lines: [
        { accountId: 'acc-bank-asia', debitPaisa: 5166700, creditPaisa: 0, memo: 'Salary in' },
        { accountId: 'acc-salary', debitPaisa: 0, creditPaisa: 5166700, memo: 'Dec salary' },
      ],
    });
    assert.equal(agg.entry.lines.length, 2);
    assert.equal(agg.entry.status, 'POSTED');
  });

  it('rejects unbalanced entries', () => {
    assert.throws(
      () =>
        JournalEntryAggregate.create({
          userId: 'u1',
          entryDate: '2026-12-09',
          description: 'Unbalanced',
          sourceType: 'MANUAL',
          idempotencyKey: 'k1',
          createdBy: 'u1',
          lines: [
            { accountId: 'a1', debitPaisa: 1000, creditPaisa: 0 },
            { accountId: 'a2', debitPaisa: 0, creditPaisa: 900 },
          ],
        }),
      DomainInvariantError,
    );
  });

  it('rejects lines with both debit and credit > 0 or both 0', () => {
    assert.throws(
      () =>
        JournalEntryAggregate.create({
          userId: 'u1',
          entryDate: '2026-12-09',
          description: 'Bad line',
          sourceType: 'MANUAL',
          idempotencyKey: 'k2',
          createdBy: 'u1',
          lines: [
            { accountId: 'a1', debitPaisa: 500, creditPaisa: 500 },
            { accountId: 'a2', debitPaisa: 0, creditPaisa: 0 },
          ],
        }),
      DomainInvariantError,
    );
  });

  it('creates an exact mirror reversal entry', () => {
    const orig = JournalEntryAggregate.create({
      userId: 'u1',
      entryDate: '2026-12-09',
      description: 'Test',
      sourceType: 'MANUAL',
      idempotencyKey: 'k3',
      createdBy: 'u1',
      lines: [
        { accountId: 'a1', debitPaisa: 2500, creditPaisa: 0 },
        { accountId: 'a2', debitPaisa: 0, creditPaisa: 2500 },
      ],
    });
    const rev = JournalEntryAggregate.createReversal(orig.entry, 'Mistake', 'u1');
    assert.equal(rev.entry.reversesEntryId, orig.entry.id);
    assert.equal(rev.entry.lines[0].creditPaisa, 2500);
    assert.equal(rev.entry.lines[1].debitPaisa, 2500);
  });
});

describe('Property test: random valid entries preserve Trial Balance & Accounting Equation', () => {
  it('holds for 100 random multi-line entries across ASSET/LIABILITY/EQUITY/INCOME/EXPENSE', () => {
    const seed = buildSeedChartOfAccounts('u-prop');
    const accounts = seed.map((s, idx) => ({ id: `acc-${idx}`, ...s }));
    const entries: ReturnType<typeof JournalEntryAggregate.create>[] = [];

    // Deterministic PRNG for reproducible property test
    let rng = 123456789;
    const nextInt = (max: number) => {
      rng = (rng * 1664525 + 1013904223) >>> 0;
      return rng % max;
    };

    for (let i = 0; i < 100; i++) {
      const a1 = accounts[nextInt(accounts.length)];
      let a2 = accounts[nextInt(accounts.length)];
      if (a2.id === a1.id) a2 = accounts[(accounts.indexOf(a1) + 1) % accounts.length];
      const amount = (nextInt(50000) + 1) * 100; // in paisa

      entries.push(
        JournalEntryAggregate.create({
          userId: 'u-prop',
          entryDate: `2026-12-${String((i % 28) + 1).padStart(2, '0')}`,
          description: `Prop entry ${i}`,
          sourceType: 'MANUAL',
          idempotencyKey: `prop-${i}`,
          createdBy: 'u-prop',
          lines: [
            { accountId: a1.id, debitPaisa: amount, creditPaisa: 0 },
            { accountId: a2.id, debitPaisa: 0, creditPaisa: amount },
          ],
        }),
      );
    }

    let totalDebits = 0;
    let totalCredits = 0;
    const netByType: Record<string, number> = { ASSET: 0, LIABILITY: 0, EQUITY: 0, INCOME: 0, EXPENSE: 0 };
    const typeById = new Map(accounts.map((a) => [a.id, a.type]));

    for (const agg of entries) {
      for (const line of agg.entry.lines) {
        totalDebits += line.debitPaisa;
        totalCredits += line.creditPaisa;
        const t = typeById.get(line.accountId)!;
        if (t === 'ASSET' || t === 'EXPENSE') {
          netByType[t] += line.debitPaisa - line.creditPaisa;
        } else {
          netByType[t] += line.creditPaisa - line.debitPaisa;
        }
      }
    }

    // Trial balance
    assert.equal(totalDebits, totalCredits);
    // Accounting equation: Assets = Liabilities + Equity + (Income - Expense)
    const netIncome = netByType.INCOME - netByType.EXPENSE;
    assert.equal(netByType.ASSET, netByType.LIABILITY + netByType.EQUITY + netIncome);
  });
});
