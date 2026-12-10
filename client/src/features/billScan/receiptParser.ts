import {
  ADDRESS_NOISE_REGEX,
  AMOUNT_PENALTY_KEYWORDS,
  BENGALI_MONTHS,
  CATEGORY_SYNONYMS,
  CURRENCY_MARKER_REGEX,
  ENGLISH_MONTHS,
  MERCHANT_NOISE_KEYWORDS,
  PHONE_NOISE_REGEX,
  TOTAL_BOOST_KEYWORDS,
  URL_NOISE_REGEX,
} from './keywords';

export type ConfidenceLevel = 'high' | 'medium' | 'low';

export interface Field<T> {
  value: T;
  confidence: ConfidenceLevel;
}

export interface CategoryOption {
  _id: string;
  name: string;
  type?: string;
}

export interface ParsedReceipt {
  amount: Field<number> | null;
  date: Field<string> | null;
  merchant: Field<string> | null;
  categoryId: Field<string> | null;
  note: string;
}

const MAX_NOTE_LENGTH = 500;
const BENGALI_DIGITS = '০১২৩৪৫৬৭৮৯';

/**
 * Normalizes raw OCR text:
 * - Unicode NFC
 * - Strips ZWJ/ZWNJ/BOM and zero-width characters
 * - Converts Bengali digits (০-৯) to ASCII (0-9)
 * - Fixes common OCR confusions (O/o -> 0, l/I -> 1) ONLY inside numeric tokens
 */
export function normalizeOcrText(raw: string): string {
  const nfc = raw.normalize('NFC').replace(/[\u200B-\u200D\uFEFF]/g, '');

  let withAsciiDigits = '';
  for (const ch of nfc) {
    const idx = BENGALI_DIGITS.indexOf(ch);
    withAsciiDigits += idx >= 0 ? String(idx) : ch;
  }

  // Fix O/o -> 0 and l/I -> 1 only inside tokens that already look numeric
  // (contain at least one digit and consist solely of digits/separators/O/o/l/I).
  return withAsciiDigits.replace(/\b[0-9OolI,.]+\b/g, (token) => {
    if (!/\d/.test(token)) return token;
    return token.replace(/[Oo]/g, '0').replace(/[lI]/g, '1');
  });
}

/**
 * Computes Levenshtein edit distance between two strings.
 */
function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;

  const prev = new Array<number>(b.length + 1);
  const curr = new Array<number>(b.length + 1);
  for (let j = 0; j <= b.length; j += 1) prev[j] = j;

  for (let i = 1; i <= a.length; i += 1) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= b.length; j += 1) prev[j] = curr[j];
  }
  return prev[b.length];
}

/**
 * Fuzzy keyword matcher that tolerates OCR noise:
 * - Multi-word phrases: exact substring check or all words fuzzy-matched in order.
 * - Single words: edit distance <= 0 for <4 chars, <= 1 for 4-6 chars, <= 2 for >=7 chars.
 */
export function fuzzyContainsKeyword(text: string, keyword: string): boolean {
  const normText = text.toLowerCase();
  const normKey = keyword.toLowerCase().trim();
  if (!normKey) return false;
  if (normText.includes(normKey)) return true;

  const textWords = normText.split(/[\s:;,.!?()[\]{}\/\\-]+/).filter(Boolean);
  const keyWords = normKey.split(/\s+/).filter(Boolean);

  const maxDistFor = (w: string): number => {
    if (w.length < 4) return 0;
    if (w.length <= 6) return 1;
    return 2;
  };

  if (keyWords.length === 1) {
    const target = keyWords[0];
    const maxDist = maxDistFor(target);
    if (maxDist === 0) return false;
    return textWords.some((w) => Math.abs(w.length - target.length) <= maxDist && editDistance(w, target) <= maxDist);
  }

  // Multi-word phrase: every word must fuzzy-match at least one word in the line.
  return keyWords.every((kw) => {
    const maxDist = maxDistFor(kw);
    return textWords.some((w) => Math.abs(w.length - kw.length) <= maxDist && editDistance(w, kw) <= maxDist);
  });
}

interface AmountCandidate {
  value: number;
  lineIndex: number;
  score: number;
  hasCurrency: boolean;
  hasDecimal: boolean;
}

/**
 * Extracts and scores amount candidates from normalized lines.
 *
 * Scoring heuristic:
 * - Boost (+12) if the line or previous line matches a total keyword (e.g. "grand total", "মোট").
 * - Extra boost (+4) for explicit "grand total" / "net payable" / "সর্বমোট" / "প্রদেয়".
 * - Penalize (-10) if the line matches a non-total keyword (e.g. "subtotal", "vat", "discount", "change", "ভ্যাট", "ফেরত").
 * - Bonus (+3) for currency markers (৳, Tk, BDT, টাকা, /-) and (+2) for decimal cents.
 * - Fallback: if no positive-scoring candidate exists, pick the largest plausible amount with `low` confidence.
 */
function extractAmount(lines: readonly string[]): Field<number> | null {
  const candidates: AmountCandidate[] = [];
  const amountRegex = /(?:৳|tk\.?|bdt|টাকা)?\s*(\d{1,3}(?:,\d{2,3})+|\d+)(?:\.(\d{1,2}))?\s*(?:৳|tk\.?|bdt|টাকা|\/-)?/gi;

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    // Skip lines that look like phone numbers, dates, or long account/meter IDs.
    if (PHONE_NOISE_REGEX.test(line) && !CURRENCY_MARKER_REGEX.test(line)) continue;

    let match: RegExpExecArray | null;
    amountRegex.lastIndex = 0;
    while ((match = amountRegex.exec(line)) !== null) {
      const rawInt = match[1].replace(/,/g, '');
      const rawDec = match[2] ?? '';
      const numeric = parseFloat(rawDec ? `${rawInt}.${rawDec}` : rawInt);

      // Filter implausible amounts (0, negative, or 8+ digit IDs/meter numbers).
      if (!Number.isFinite(numeric) || numeric <= 0 || numeric >= 1_000_000) continue;
      // Skip likely 4-digit years (1990-2099) unless accompanied by currency or decimal.
      const whole = match[0];
      const hasCurrency = CURRENCY_MARKER_REGEX.test(whole) || CURRENCY_MARKER_REGEX.test(line);
      const hasDecimal = rawDec.length > 0;
      if (!hasCurrency && !hasDecimal && numeric >= 1990 && numeric <= 2099) continue;

      let score = 0;
      const contextLine = i > 0 ? `${lines[i - 1]} ${line}` : line;

      const hasBoost = TOTAL_BOOST_KEYWORDS.some((kw) => fuzzyContainsKeyword(line, kw));
      const hasPrevBoost = !hasBoost && i > 0 && TOTAL_BOOST_KEYWORDS.some((kw) => fuzzyContainsKeyword(lines[i - 1], kw));
      const hasStrongBoost = ['grand total', 'net payable', 'amount due', 'সর্বমোট', 'প্রদেয়', 'পরিশোধযোগ্য'].some((kw) =>
        fuzzyContainsKeyword(contextLine, kw),
      );
      const hasPenalty = AMOUNT_PENALTY_KEYWORDS.some((kw) => fuzzyContainsKeyword(line, kw));

      if (hasBoost) score += 12;
      else if (hasPrevBoost) score += 7;
      if (hasStrongBoost) score += 4;
      if (hasPenalty) score -= 10;
      if (hasCurrency) score += 3;
      if (hasDecimal) score += 2;
      // Slight preference for amounts lower on the receipt when tied.
      score += (i / Math.max(lines.length, 1)) * 1.5;

      candidates.push({
        value: numeric,
        lineIndex: i,
        score,
        hasCurrency,
        hasDecimal,
      });
    }
  }

  if (candidates.length === 0) return null;

  const sorted = [...candidates].sort((a, b) => b.score - a.score || b.value - a.value);
  const best = sorted[0];

  if (best.score >= 12) {
    return { value: best.value, confidence: 'high' };
  }
  if (best.score >= 4) {
    return { value: best.value, confidence: 'medium' };
  }

  // Fallback: largest plausible amount with low confidence.
  const largest = [...candidates].sort((a, b) => b.value - a.value)[0];
  return { value: largest.value, confidence: 'low' };
}

function toIsoDate(year: number, month: number, day: number): string | null {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const fullYear = year < 100 ? (year >= 70 ? 1900 + year : 2000 + year) : year;
  if (fullYear < 2000 || fullYear > 2100) return null;

  const d = new Date(Date.UTC(fullYear, month - 1, day));
  if (
    d.getUTCFullYear() !== fullYear ||
    d.getUTCMonth() !== month - 1 ||
    d.getUTCDate() !== day
  ) {
    return null;
  }

  // Reject future dates (allow +1 day for timezone skew).
  const tomorrow = Date.now() + 24 * 60 * 60 * 1000;
  if (d.getTime() > tomorrow) return null;

  const mm = String(month).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  return `${fullYear}-${mm}-${dd}`;
}

/**
 * Extracts a plausible receipt date (ISO `yyyy-mm-dd`).
 * Supports dd/mm/yyyy, dd-mm-yyyy, dd.mm.yyyy, yyyy-mm-dd, dd-MMM-yyyy,
 * dd MMM yyyy, 2-digit years, and Bengali Gregorian month names.
 * Day-first on ambiguity (e.g., 05/06/2026 -> 2026-06-05).
 */
function extractDate(lines: readonly string[], referenceNow: Date = new Date()): Field<string> | null {
  const oneYearAgo = referenceNow.getTime() - 365 * 24 * 60 * 60 * 1000;

  const classify = (iso: string, base: ConfidenceLevel): Field<string> => {
    const ts = Date.parse(`${iso}T00:00:00Z`);
    if (ts < oneYearAgo) {
      return { value: iso, confidence: 'low' };
    }
    return { value: iso, confidence: base };
  };

  for (const line of lines) {
    // 1. ISO yyyy-mm-dd
    const isoMatch = line.match(/\b(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b/);
    if (isoMatch) {
      const iso = toIsoDate(Number(isoMatch[1]), Number(isoMatch[2]), Number(isoMatch[3]));
      if (iso) return classify(iso, 'high');
    }

    // 2. dd/mm/yyyy, dd-mm-yyyy, dd.mm.yyyy (including 2-digit year)
    const dmyMatch = line.match(/\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})\b/);
    if (dmyMatch) {
      const day = Number(dmyMatch[1]);
      const month = Number(dmyMatch[2]);
      const year = Number(dmyMatch[3]);
      // Day-first on ambiguity; only swap if month > 12 and day <= 12.
      const resolved =
        month > 12 && day <= 12
          ? toIsoDate(year, day, month)
          : toIsoDate(year, month, day);
      if (resolved) {
        const ambiguous = day <= 12 && month <= 12 && day !== month;
        return classify(resolved, ambiguous ? 'medium' : 'high');
      }
    }

    // 3. dd MMM yyyy or dd-MMM-yyyy (English month names)
    const engMatch = line.match(/\b(\d{1,2})[\s-]+([A-Za-z]{3,9})[\s,-]+(\d{2,4})\b/);
    if (engMatch) {
      const month = ENGLISH_MONTHS[engMatch[2].toLowerCase()];
      if (month) {
        const iso = toIsoDate(Number(engMatch[3]), month, Number(engMatch[1]));
        if (iso) return classify(iso, 'high');
      }
    }

    // 4. Bengali month names: e.g. "১৫ মার্চ ২০২৬" (already normalized to "15 মার্চ 2026")
    for (const [bnName, monthNum] of Object.entries(BENGALI_MONTHS)) {
      const bnRegex = new RegExp(`(\\d{1,2})\\s*${bnName}[,\\s-]+(\\d{2,4})`);
      const bnMatch = line.match(bnRegex);
      if (bnMatch) {
        const iso = toIsoDate(Number(bnMatch[2]), monthNum, Number(bnMatch[1]));
        if (iso) return classify(iso, 'high');
      }
    }
  }

  return null;
}

/**
 * Extracts merchant/title from the first 1-3 non-noise top lines.
 */
function extractMerchant(lines: readonly string[]): Field<string> | null {
  const candidates: string[] = [];

  for (let i = 0; i < Math.min(lines.length, 6); i += 1) {
    const line = lines[i].trim();
    if (line.length < 3) continue;

    // Skip mostly-numeric lines.
    const alphaCount = (line.match(/[A-Za-z\u0980-\u09FF]/g) ?? []).length;
    const digitCount = (line.match(/\d/g) ?? []).length;
    if (alphaCount < 2 || digitCount > alphaCount) continue;

    if (PHONE_NOISE_REGEX.test(line)) continue;
    if (URL_NOISE_REGEX.test(line)) continue;
    if (ADDRESS_NOISE_REGEX.test(line)) continue;
    if (MERCHANT_NOISE_KEYWORDS.some((kw) => fuzzyContainsKeyword(line, kw))) continue;

    candidates.push(line);
    if (candidates.length >= 2) break;
  }

  if (candidates.length === 0) return null;

  const merchant = candidates[0];
  const confidence: ConfidenceLevel = merchant.length >= 4 ? 'high' : 'low';
  return { value: merchant, confidence };
}

/**
 * Matches receipt text against the user's existing categories only.
 * Never invents categories; returns null when unmatched.
 */
function extractCategory(
  fullText: string,
  categories: readonly CategoryOption[],
): Field<string> | null {
  if (categories.length === 0) return null;

  // 1. Direct match on category name in receipt text.
  for (const cat of categories) {
    const name = cat.name.trim();
    if (name.length >= 3 && fuzzyContainsKeyword(fullText, name)) {
      return { value: cat._id, confidence: 'high' };
    }
  }

  // 2. Synonym group match: receipt keyword -> user's existing category name.
  for (const group of CATEGORY_SYNONYMS) {
    const receiptHit = group.receiptKeywords.some((kw) => fuzzyContainsKeyword(fullText, kw));
    if (!receiptHit) continue;

    for (const cat of categories) {
      const catNameLower = cat.name.toLowerCase();
      const catHit = group.categoryNameHints.some(
        (hint) => catNameLower.includes(hint) || fuzzyContainsKeyword(catNameLower, hint),
      );
      if (catHit) {
        return { value: cat._id, confidence: 'medium' };
      }
    }
  }

  return null;
}

/**
 * Parses OCR lines from an English, Bengali, or mixed receipt into structured
 * transaction fields with confidence scores.
 */
export function parseReceipt(
  rawLines: readonly string[],
  categories: readonly CategoryOption[],
  referenceNow: Date = new Date(),
): ParsedReceipt {
  const normalizedLines = rawLines
    .map((l) => normalizeOcrText(l).trim())
    .filter((l) => l.length > 0);

  const joined = normalizedLines.join('\n');
  const note =
    joined.length > MAX_NOTE_LENGTH
      ? `${joined.slice(0, MAX_NOTE_LENGTH - 1)}…`
      : joined;

  return {
    amount: extractAmount(normalizedLines),
    date: extractDate(normalizedLines, referenceNow),
    merchant: extractMerchant(normalizedLines),
    categoryId: extractCategory(joined, categories),
    note,
  };
}
