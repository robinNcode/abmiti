import { Money } from '../domain/money';
import { InstitutionCode, ParsedEvent } from '../domain/types';

const BENGALI_DIGITS = '০১২৩৪৫৬৭৮৯';

export function normalizeDigits(raw: string): string {
  let out = raw.normalize('NFC').replace(/[\u200B-\u200D\uFEFF]/g, '');
  let mapped = '';
  for (const ch of out) {
    const idx = BENGALI_DIGITS.indexOf(ch);
    mapped += idx >= 0 ? String(idx) : ch;
  }
  return mapped;
}

function extractMoneyAfter(text: string, regex: RegExp): number | undefined {
  const m = text.match(regex);
  if (!m?.[1]) return undefined;
  return Money.fromDecimalString(m[1]).paisa;
}

function detectInstitution(text: string, senderHint?: string): InstitutionCode {
  const combined = `${senderHint ?? ''} ${text}`.toLowerCase();
  if (combined.includes('bank asia') || combined.includes('bankasia')) return 'BANK_ASIA';
  if (combined.includes('brac')) return 'BRAC_BANK';
  if (combined.includes('bkash') || combined.includes('বিকাশ')) return 'BKASH';
  if (combined.includes('nagad') || combined.includes('নগদ')) return 'NAGAD';
  if (combined.includes('rocket') || combined.includes('রকেট')) return 'ROCKET';
  return 'OTHER';
}

function extractBalanceAfter(norm: string): number | undefined {
  return extractMoneyAfter(
    norm,
    /(?:bal(?:ance)?(?:\s*after)?|avbl\s*bal|বর্তমান\s*ব্যালেন্স)[:\s]*(?:BDT|Tk|৳)?\s*([0-9,]+(?:\.[0-9]{1,2})?)/i,
  );
}

function extractTrxId(norm: string): string | undefined {
  const m = norm.match(/(?:TrxID|TxnID|Transaction\s*ID|ট্রানজেকশন\s*আইডি)[:\s]*([A-Z0-9]{6,20})/i);
  return m?.[1]?.toUpperCase();
}

export function parseSmsOrReceiptEvent(
  rawText: string,
  options?: { sender?: string; timestamp?: string | Date },
): ParsedEvent | null {
  const norm = normalizeDigits(rawText).trim();
  if (!norm) return null;

  const institution = detectInstitution(norm, options?.sender);
  const ts = options?.timestamp
    ? new Date(options.timestamp).toISOString()
    : new Date().toISOString();
  const balanceAfterPaisa = extractBalanceAfter(norm);
  const trxId = extractTrxId(norm);

  // 1. Failed / Reversed / Returned detection (e.g. "recharge failed, 300 returned")
  if (/(?:failed.*?(?:returned|refunded|reversed)|ব্যর্থ.*?(?:ফেরত|রিফান্ড))/i.test(norm)) {
    const amt =
      extractMoneyAfter(norm, /(?:BDT|Tk|৳)?\s*([0-9,]+(?:\.[0-9]{1,2})?)\s*(?:returned|refunded|reversed)/i) ??
      extractMoneyAfter(norm, /(?:BDT|Tk|৳)\s*([0-9,]+(?:\.[0-9]{1,2})?)/i) ??
      0;
    return {
      institution,
      direction: 'REVERSAL',
      amountPaisa: amt,
      feePaisa: 0,
      balanceAfterPaisa,
      timestamp: ts,
      trxId,
      rawText,
      isFailedReversed: true,
    };
  }

  // 2. Cashback / Rewards
  if (/cashback|ক্যাশব্যাক/i.test(norm)) {
    const amt =
      extractMoneyAfter(norm, /cashback\s*(?:of\s*)?(?:BDT|Tk|৳)?\s*([0-9,]+(?:\.[0-9]{1,2})?)/i) ??
      extractMoneyAfter(norm, /(?:BDT|Tk|৳)\s*([0-9,]+(?:\.[0-9]{1,2})?)/i);
    if (!amt) return null;
    return {
      institution,
      direction: 'CREDIT',
      amountPaisa: amt,
      feePaisa: 0,
      balanceAfterPaisa,
      timestamp: ts,
      trxId,
      rawText,
      isCashbackHint: true,
    };
  }

  // 3. DPS Installment
  if (/dps\s*(?:installment|deposit)?/i.test(norm)) {
    const amt =
      extractMoneyAfter(norm, /dps\s*(?:installment|deposit)?\s*(?:of\s*)?(?:BDT|Tk|৳)?\s*([0-9,]+(?:\.[0-9]{1,2})?)/i) ??
      extractMoneyAfter(norm, /(?:BDT|Tk|৳)\s*([0-9,]+(?:\.[0-9]{1,2})?)/i);
    if (!amt) return null;
    return {
      institution,
      direction: 'DEBIT',
      amountPaisa: amt,
      feePaisa: 0,
      balanceAfterPaisa,
      timestamp: ts,
      trxId,
      rawText,
      isDpsHint: true,
    };
  }

  // 4. Credit (Bank Asia / BRAC / bKash deposit/received)
  if (/(?:credited|deposit|received|cash\s*in|জমা)/i.test(norm) && !/transferred\s*to/i.test(norm)) {
    const amt =
      extractMoneyAfter(norm, /(?:BDT|Tk|৳)\s*([0-9,]+(?:\.[0-9]{1,2})?)\s*(?:credited|deposit|received)/i) ??
      extractMoneyAfter(norm, /(?:credited|deposit|received)[^\d]*(?:BDT|Tk|৳)?\s*([0-9,]+(?:\.[0-9]{1,2})?)/i) ??
      extractMoneyAfter(norm, /([0-9,]+(?:\.[0-9]{1,2})?)\s*(?:credited|deposit|received)/i);
    if (!amt) return null;
    const refMatch = norm.match(/from\s+([A-Za-z0-9\s*_-]+?)(?:,|\.|\s+bal|$)/i);
    return {
      institution,
      direction: 'CREDIT',
      amountPaisa: amt,
      feePaisa: 0,
      balanceAfterPaisa,
      timestamp: ts,
      counterparty: refMatch?.[1]?.trim(),
      trxId,
      rawText,
    };
  }

  // 5. Transfer + optional Charge ("8,000 transfer + 10 charge", "1,000 transferred to A/C ***8323")
  if (/(?:transfer(?:red)?|send\s*money|সেন্ড\s*মানি)/i.test(norm)) {
    const amt =
      extractMoneyAfter(norm, /(?:BDT|Tk|৳)?\s*([0-9,]+(?:\.[0-9]{1,2})?)\s*(?:transfer(?:red)?|send\s*money)/i) ??
      extractMoneyAfter(norm, /(?:পরিমাণ|amount|transfer(?:red)?|send\s*money)[^\d]*(?:BDT|Tk|৳)?\s*([0-9,]+(?:\.[0-9]{1,2})?)/i) ??
      extractMoneyAfter(norm, /(?:BDT|Tk|৳)\s*([0-9,]+(?:\.[0-9]{1,2})?)/i);
    if (!amt) return null;

    const fee =
      extractMoneyAfter(norm, /(?:\+|and|charge|fee)[^\d]*(?:BDT|Tk|৳)?\s*([0-9,]+(?:\.[0-9]{1,2})?)\s*(?:charge|fee)/i) ??
      extractMoneyAfter(norm, /(?:charge|fee)[:\s]*(?:BDT|Tk|৳)?\s*([0-9,]+(?:\.[0-9]{1,2})?)/i) ??
      0;

    const acMatch = norm.match(/(?:to\s+(?:A\/C\s*)?)([0-9*]{4,20})/i);
    const refMatch = norm.match(/(?:ref(?:erence)?|রেফারেন্স)[:\s]*([^\n,]+)/i);
    const refText = refMatch?.[1]?.trim();
    const isWifi = refText ? /wifi|internet|broadband/i.test(refText) : false;

    return {
      institution,
      direction: 'DEBIT',
      amountPaisa: amt,
      feePaisa: fee,
      balanceAfterPaisa,
      timestamp: ts,
      counterparty: acMatch?.[1],
      reference: refText,
      trxId,
      rawText,
      suggestedCategoryCode: isWifi ? '5310' : acMatch?.[1] ? '5400' : undefined,
    };
  }

  // 6. Mobile Recharge (English or Bengali "মোবাইল রিচার্জ")
  if (/(?:mobile\s*recharge|মোবাইল\s*রিচার্জ)/i.test(norm)) {
    const amt =
      extractMoneyAfter(norm, /(?:পরিমাণ|amount)[:\s]*(?:BDT|Tk|৳)?\s*([0-9,]+(?:\.[0-9]{1,2})?)/i) ??
      extractMoneyAfter(norm, /(?:BDT|Tk|৳)\s*([0-9,]+(?:\.[0-9]{1,2})?)/i) ??
      extractMoneyAfter(norm, /([0-9,]+(?:\.[0-9]{1,2})?)/);
    if (!amt) return null;
    const phoneMatch = norm.match(/(01[3-9]\d{8})/);
    return {
      institution: institution === 'OTHER' ? 'BKASH' : institution,
      direction: 'DEBIT',
      amountPaisa: amt,
      feePaisa: 0,
      balanceAfterPaisa,
      timestamp: ts,
      counterparty: phoneMatch?.[1],
      trxId,
      rawText,
      suggestedCategoryCode: '5200',
    };
  }

  // 7. Bank Asia Bengali "উত্তোলন" or generic debit
  if (/(?:উত্তোলন|withdrawn|debited)/i.test(norm)) {
    const amt =
      extractMoneyAfter(norm, /(?:BDT|Tk|৳)\s*([0-9,]+(?:\.[0-9]{1,2})?)/i) ??
      extractMoneyAfter(norm, /([0-9,]+(?:\.[0-9]{1,2})?)\s*(?:উত্তোলন|withdrawn|debited)/i);
    if (!amt) return null;
    return {
      institution,
      direction: 'DEBIT',
      amountPaisa: amt,
      feePaisa: 0,
      balanceAfterPaisa,
      timestamp: ts,
      trxId,
      rawText,
    };
  }

  return null;
}
