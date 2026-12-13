import { v4 as uuid } from 'uuid';
import { ParsedEvent } from '../domain/types';

export interface TransferMatchCandidate {
  eventId: string;
  accountId: string;
  parsed: ParsedEvent;
}

export interface MatchedTransferPair {
  transferGroupId: string;
  debitEvent: TransferMatchCandidate;   // source (outflow)
  creditEvent: TransferMatchCandidate;  // destination (inflow)
  amountPaisa: number;
}

export class TransferMatcher {
  constructor(private readonly defaultWindowHours = 24) {}

  /**
   * Matches an outgoing event on one own account with an incoming event on a DIFFERENT own account
   * with the exact same amountPaisa within `windowHours`.
   * Third-party transfers are never matched because the counterparty is not in `candidates` of own accounts.
   */
  matchBatch(
    candidates: TransferMatchCandidate[],
    windowHours = this.defaultWindowHours,
  ): {
    matched: MatchedTransferPair[];
    unmatched: TransferMatchCandidate[];
  } {
    const windowMs = windowHours * 60 * 60 * 1000;
    const used = new Set<string>();
    const matched: MatchedTransferPair[] = [];

    const debits = candidates
      .filter((c) => c.parsed.direction === 'DEBIT')
      .sort((a, b) => Date.parse(a.parsed.timestamp) - Date.parse(b.parsed.timestamp));

    const credits = candidates
      .filter((c) => c.parsed.direction === 'CREDIT')
      .sort((a, b) => Date.parse(a.parsed.timestamp) - Date.parse(b.parsed.timestamp));

    for (const d of debits) {
      if (used.has(d.eventId)) continue;
      const dTime = Date.parse(d.parsed.timestamp);

      const match = credits.find((c) => {
        if (used.has(c.eventId)) return false;
        if (c.accountId === d.accountId) return false; // Must be two DIFFERENT own accounts
        if (c.parsed.amountPaisa !== d.parsed.amountPaisa) return false;
        const cTime = Date.parse(c.parsed.timestamp);
        return Math.abs(cTime - dTime) <= windowMs;
      });

      if (match) {
        used.add(d.eventId);
        used.add(match.eventId);
        matched.push({
          transferGroupId: uuid(),
          debitEvent: d,
          creditEvent: match,
          amountPaisa: d.parsed.amountPaisa,
        });
      }
    }

    const unmatched = candidates.filter((c) => !used.has(c.eventId));
    return { matched, unmatched };
  }
}
