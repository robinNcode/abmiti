import { IEntry } from '../shared/types';

export const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export function jsonToolResponse(payload: unknown) {
  return {
    content: [
      {
        type: 'text' as const,
        text: JSON.stringify(payload, null, 2),
      },
    ],
  };
}

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function extractId(field: unknown): string | null {
  if (!field) return null;
  if (typeof field === 'string') return field;
  if (typeof field === 'object' && '_id' in (field as Record<string, unknown>)) {
    return String((field as { _id: unknown })._id);
  }
  return String(field);
}

export function extractName(field: unknown): string | null {
  if (!field || typeof field !== 'object') return null;
  if ('name' in (field as Record<string, unknown>)) {
    return String((field as { name: unknown }).name);
  }
  return null;
}

export function formatEntryForMcp(entry: IEntry) {
  return {
    id: String(entry._id),
    date: new Date(entry.date).toISOString().slice(0, 10),
    type: entry.type,
    amountBDT: round2(entry.amount),
    categoryId: extractId(entry.category),
    categoryName: extractName(entry.category),
    source: entry.source,
    accountId: extractId(entry.account),
    accountName: extractName(entry.account),
    note: entry.note || '',
    sector: entry.sector || '',
    parsedFromSms: Boolean(entry.parsedFromSms),
  };
}
