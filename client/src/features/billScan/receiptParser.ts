import {
  ADDRESS_NOISE_REGEX,
  AMOUNT_PENALTY_KEYWORDS,
  BENGALI_MONTHS,
  CATEGORY_SYNONYMS,
  CURRENCY_MARKER_REGEX,
  DetectedPaymentSource,
  ENGLISH_MONTHS,
  KNOWN_MERCHANTS,
  MERCHANT_NOISE_KEYWORDS,
  PAYMENT_SOURCE_PATTERNS,
  PHONE_NOISE_REGEX,
  STRONG_TOTAL_KEYWORDS,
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

export interface ParsedReceiptItem {
  name: string;
  qty?: number;
  unitPrice?: number;
  total: number;
}

export interface ReceiptBreakdown {
  subtotal?: number;
  discount?: number;
  vat?: number;
  serviceCharge?: number;
  rounding?: number;
  totalSavings?: number;
}

export interface TicketInfo {
  from?: string;
  to?: string;
  seats?: string;
  journeyDate?: string;
  coachNo?: string;
}

export interface ParsedReceipt {
  amount: Field<number> | null;
  date: Field<string> | null;
  merchant: Field<string> | null;
  categoryId: Field<string> | null;
  paymentSource: Field<DetectedPaymentSource> | null;
  breakdown: ReceiptBreakdown;
  items: ParsedReceiptItem[];
  ticketInfo: TicketInfo | null;
  note: string;
  rawText: string;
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
 * - Multi-word phrases: exact substring check or all words fuzzy-matched.
 * - Single words: edit distance <= 0 for <4 chars, <= 1 for 4-6 chars, <= 2 for >=7 chars.
 */
export function fuzzyContainsKeyword(text: string, keyword: string): boolean {
  const normText = text.toLowerCase();
  const normKey = keyword.toLowerCase().trim();
  if (!normKey) return false;
  if (normText.includes(normKey)) return true;

  const textWords = normText.split(/[\s:;,.!?()[\]{}/\\-]+/).filter(Boolean);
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
    return textWords.some(
      (w) => Math.abs(w.length - target.length) <= maxDist && editDistance(w, target) <= maxDist,
    );
  }

  return keyWords.every((kw) => {
    const maxDist = maxDistFor(kw);
    return textWords.some(
      (w) => Math.abs(w.length - kw.length) <= maxDist && editDistance(w, kw) <= maxDist,
    );
  });
}

interface AmountCandidate {
  value: number;
  lineIndex: number;
  score: number;
}

const AMOUNT_REGEX =
  /(?:৳|tk\.?|bdt|টাকা)?\s*(\d{1,3}(?:,\d{2,3})+|\d+)(?:\.(\d{1,2}))?\s*(?:৳|tk\.?|bdt|টাকা|\/-)?/gi;

/**
 * Extracts and scores amount candidates from normalized lines.
 */
function extractAmount(lines: readonly string[]): Field<number> | null {
  const candidates: AmountCandidate[] = [];

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (PHONE_NOISE_REGEX.test(line) && !CURRENCY_MARKER_REGEX.test(line)) continue;

    let match: RegExpExecArray | null;
    AMOUNT_REGEX.lastIndex = 0;
    while ((match = AMOUNT_REGEX.exec(line)) !== null) {
      const startIdx = match.index;
      const endIdx = startIdx + match[0].length;

      // Skip percentages (e.g. "5.00%"), negative decimals (e.g. "-0.32"),
      // and alphanumeric seat/code suffixes (e.g. "B-3", "C-1", "A-01").
      if (line[endIdx] === '%') continue;
      if (startIdx > 0 && line[startIdx - 1] === '-' && match[2] !== undefined) continue;
      if (startIdx >= 2 && /[A-Za-z]-/.test(line.slice(startIdx - 2, startIdx))) continue;

      const rawInt = match[1].replace(/,/g, '');
      const rawDec = match[2] ?? '';
      const numeric = parseFloat(rawDec ? `${rawInt}.${rawDec}` : rawInt);

      if (!Number.isFinite(numeric) || numeric <= 0 || numeric >= 1_000_000) continue;

      const whole = match[0];
      const hasCurrency = CURRENCY_MARKER_REGEX.test(whole) || CURRENCY_MARKER_REGEX.test(line);
      const hasDecimal = rawDec.length > 0;
      if (!hasCurrency && !hasDecimal && numeric >= 1990 && numeric <= 2099) continue;

      let score = 0;
      // Use a local prefix window so lines like "Fare(tk):700.00 Total(tk):1,400.00"
      // penalize 700.00 and boost 1,400.00 independently.
      const localPrefix = line.slice(Math.max(0, startIdx - 20), startIdx);
      const hasLocalBoost = TOTAL_BOOST_KEYWORDS.some((kw) => fuzzyContainsKeyword(localPrefix, kw));
      const hasLocalPenalty = AMOUNT_PENALTY_KEYWORDS.some((kw) => fuzzyContainsKeyword(localPrefix, kw));

      const lineHasPenalty = AMOUNT_PENALTY_KEYWORDS.some((kw) => fuzzyContainsKeyword(line, kw));
      const lineHasBoost = TOTAL_BOOST_KEYWORDS.some((kw) => fuzzyContainsKeyword(line, kw));

      const hasPenalty = hasLocalBoost ? false : (hasLocalPenalty || lineHasPenalty);
      const hasBoost = !hasPenalty && (hasLocalBoost || lineHasBoost);
      const hasPrevBoost =
        !hasPenalty &&
        !hasBoost &&
        i > 0 &&
        TOTAL_BOOST_KEYWORDS.some((kw) => fuzzyContainsKeyword(lines[i - 1], kw));
      const contextText = i > 0 ? `${lines[i - 1]} ${localPrefix} ${whole}` : `${localPrefix} ${whole}`;
      const hasStrongBoost =
        !hasPenalty &&
        STRONG_TOTAL_KEYWORDS.some((kw) => fuzzyContainsKeyword(contextText, kw));

      if (hasBoost) score += 12;
      else if (hasPrevBoost) score += 7;
      if (hasStrongBoost) score += 4;
      if (hasPenalty) score -= 10;
      if (hasCurrency) score += 3;
      if (hasDecimal) score += 2;
      score += (i / Math.max(lines.length, 1)) * 1.5;

      candidates.push({ value: numeric, lineIndex: i, score });
    }
  }

  if (candidates.length === 0) return null;

  const sorted = [...candidates].sort((a, b) => b.score - a.score || b.value - a.value);
  const best = sorted[0];

  if (best.score >= 12) return { value: best.value, confidence: 'high' };
  if (best.score >= 4) return { value: best.value, confidence: 'medium' };

  const largest = [...candidates].sort((a, b) => b.value - a.value)[0];
  return { value: largest.value, confidence: 'low' };
}

function toIsoDate(year: number, month: number, day: number, referenceNow: Date): string | null {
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

  const tomorrow = referenceNow.getTime() + 24 * 60 * 60 * 1000;
  if (d.getTime() > tomorrow) return null;

  const mm = String(month).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  return `${fullYear}-${mm}-${dd}`;
}

interface DateCandidate {
  iso: string;
  baseConfidence: ConfidenceLevel;
  priority: number;
  order: number;
}

/**
 * Extracts a plausible receipt date (ISO `yyyy-mm-dd`).
 * Inspects all date tokens per line and prioritizes explicit transaction/issue
 * dates over journey dates.
 */
function extractDate(lines: readonly string[], referenceNow: Date = new Date()): Field<string> | null {
  const oneYearAgo = referenceNow.getTime() - 365 * 24 * 60 * 60 * 1000;
  const candidates: DateCandidate[] = [];
  let order = 0;

  const pushCandidate = (iso: string | null, baseConfidence: ConfidenceLevel, priority: number) => {
    if (!iso) return;
    candidates.push({ iso, baseConfidence, priority, order: order++ });
  };

  for (const line of lines) {
    const lower = line.toLowerCase();
    const isJourneyOnly = /\bjourney\b/i.test(lower) && !/\b(?:issue|date|billing)\b/i.test(lower);
    const hasExplicitDateLabel = /\b(?:issue|date|billing\s*date)\b|তারিখ/i.test(lower);
    const linePriority = isJourneyOnly ? 0 : hasExplicitDateLabel ? 2 : 1;

    // 1. ISO yyyy-mm-dd
    for (const m of line.matchAll(/\b(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b/g)) {
      pushCandidate(toIsoDate(Number(m[1]), Number(m[2]), Number(m[3]), referenceNow), 'high', linePriority);
    }

    // 2. dd/mm/yyyy, dd-mm-yyyy, dd.mm.yyyy (including 2-digit year)
    for (const m of line.matchAll(/\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})\b/g)) {
      const day = Number(m[1]);
      const month = Number(m[2]);
      const year = Number(m[3]);
      const resolved =
        month > 12 && day <= 12
          ? toIsoDate(year, day, month, referenceNow)
          : toIsoDate(year, month, day, referenceNow);
      if (resolved) {
        const ambiguous = day <= 12 && month <= 12 && day !== month;
        // If "Issue:" and "Journey:" share a line, give tokens after "Issue" priority 2
        // and tokens before "Issue" on a journey line priority 0.
        const idx = m.index ?? 0;
        const issueIdx = lower.indexOf('issue');
        const journeyIdx = lower.indexOf('journey');
        const tokenPriority =
          issueIdx >= 0
            ? idx >= issueIdx
              ? 2
              : journeyIdx >= 0
                ? 0
                : linePriority
            : linePriority;
        pushCandidate(resolved, ambiguous ? 'medium' : 'high', tokenPriority);
      }
    }

    // 3. dd MMM yyyy or dd-MMM-yyyy (English month names)
    for (const m of line.matchAll(/\b(\d{1,2})[\s-]+([A-Za-z]{3,9})[\s,-]+(\d{2,4})\b/g)) {
      const month = ENGLISH_MONTHS[m[2].toLowerCase()];
      if (month) {
        pushCandidate(toIsoDate(Number(m[3]), month, Number(m[1]), referenceNow), 'high', linePriority);
      }
    }

    // 4. Bengali month names
    for (const [bnName, monthNum] of Object.entries(BENGALI_MONTHS)) {
      const bnRegex = new RegExp(`(\\d{1,2})\\s*${bnName}[,\\s-]+(\\d{2,4})`, 'g');
      for (const m of line.matchAll(bnRegex)) {
        pushCandidate(toIsoDate(Number(m[2]), monthNum, Number(m[1]), referenceNow), 'high', linePriority);
      }
    }
  }

  if (candidates.length === 0) return null;

  candidates.sort((a, b) => b.priority - a.priority || a.order - b.order);
  const best = candidates[0];
  const ts = Date.parse(`${best.iso}T00:00:00Z`);
  if (ts < oneYearAgo) {
    return { value: best.iso, confidence: 'low' };
  }
  return { value: best.iso, confidence: best.baseConfidence };
}

/**
 * Extracts merchant/title from the top lines, preferring known Bangladeshi brands
 * and filtering NBR/Mushak/invoice/address/URL noise.
 */
function extractMerchant(lines: readonly string[]): Field<string> | null {
  const topLines = lines.slice(0, 12);

  // 1. Known merchant/brand match in clean top lines (ignoring URLs/emails/phone footers).
  for (const raw of topLines) {
    const line = raw.trim();
    if (line.length < 3) continue;
    if (URL_NOISE_REGEX.test(line) || PHONE_NOISE_REGEX.test(line)) continue;

    const lower = line.toLowerCase();
    if (KNOWN_MERCHANTS.some((brand) => lower.includes(brand))) {
      return { value: line, confidence: 'high' };
    }
  }

  // 2. Fallback: first clean non-noise header line.
  const candidates: string[] = [];
  for (const raw of topLines) {
    const line = raw.trim();
    if (line.length < 3) continue;

    const alphaCount = (line.match(/[A-Za-z\u0980-\u09FF]/g) ?? []).length;
    const digitCount = (line.match(/\d/g) ?? []).length;
    if (alphaCount < 2 || digitCount >= alphaCount) continue;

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
 * Matches receipt text against the user's existing categories by scoring all
 * synonym groups instead of returning the first match.
 */
function extractCategory(
  fullText: string,
  categories: readonly CategoryOption[],
): Field<string> | null {
  if (categories.length === 0) return null;

  const scores = new Map<string, number>();
  const addScore = (catId: string, delta: number) => {
    scores.set(catId, (scores.get(catId) ?? 0) + delta);
  };

  // 1. Direct match on category name in receipt text.
  for (const cat of categories) {
    const name = cat.name.trim();
    if (name.length >= 3 && fuzzyContainsKeyword(fullText, name)) {
      addScore(cat._id, 2);
    }
  }

  // 2. Score every synonym group and accumulate into matching user categories.
  for (const group of CATEGORY_SYNONYMS) {
    let groupScore = 0;
    const strongSet = new Set(group.strongKeywords ?? []);

    for (const kw of group.receiptKeywords) {
      if (fuzzyContainsKeyword(fullText, kw)) {
        groupScore += strongSet.has(kw) ? 2 : 1;
      }
    }

    if (groupScore === 0) continue;

    for (const cat of categories) {
      const catNameLower = cat.name.toLowerCase();
      const catHit = group.categoryNameHints.some(
        (hint) => catNameLower.includes(hint) || fuzzyContainsKeyword(catNameLower, hint),
      );
      if (catHit) {
        addScore(cat._id, groupScore);
      }
    }
  }

  let bestCatId: string | null = null;
  let bestScore = 0;
  for (const [catId, score] of scores.entries()) {
    if (score > bestScore) {
      bestScore = score;
      bestCatId = catId;
    }
  }

  if (!bestCatId) return null;
  return { value: bestCatId, confidence: bestScore >= 4 ? 'high' : 'medium' };
}

function extractPaymentSource(fullText: string): Field<DetectedPaymentSource> | null {
  for (const { source, pattern } of PAYMENT_SOURCE_PATTERNS) {
    if (pattern.test(fullText)) {
      return { value: source, confidence: 'high' };
    }
  }
  return null;
}

function lastNumberOnLine(line: string): number | undefined {
  const matches = [...line.matchAll(/(\d{1,3}(?:,\d{2,3})+|\d+)(?:\.(\d{1,2}))?/g)];
  if (matches.length === 0) return undefined;
  const last = matches[matches.length - 1];
  const raw = last[2] ? `${last[1].replace(/,/g, '')}.${last[2]}` : last[1].replace(/,/g, '');
  const val = parseFloat(raw);
  return Number.isFinite(val) ? val : undefined;
}

function extractBreakdown(lines: readonly string[]): ReceiptBreakdown {
  const breakdown: ReceiptBreakdown = {};

  for (const line of lines) {
    const lower = line.toLowerCase();
    const val = lastNumberOnLine(line);
    if (val === undefined) continue;

    if (/\b(?:sub\s*total|gross\s*total)\b|উপমোট/i.test(lower) && breakdown.subtotal === undefined) {
      breakdown.subtotal = val;
    } else if (/\b(?:total\s*savings|your\s*total\s*savings)\b|সাশ্রয়/i.test(lower)) {
      breakdown.totalSavings = val;
    } else if (/\bdiscount\b|ছাড়|ডিসকাউন্ট/i.test(lower) && breakdown.discount === undefined) {
      breakdown.discount = val;
    } else if (/\bvat\b|ভ্যাট/i.test(lower) && !/\bvat\s*(?:reg|area|against)\b/i.test(lower) && breakdown.vat === undefined) {
      breakdown.vat = val;
    } else if (/\bservice\s*charge\b|সার্ভিস\s*চার্জ/i.test(lower) && breakdown.serviceCharge === undefined) {
      breakdown.serviceCharge = val;
    } else if (/\brounding\b/i.test(lower) && breakdown.rounding === undefined) {
      const isNeg = /-\s*\d/.test(line.split(/rounding/i)[1] ?? '');
      breakdown.rounding = isNeg ? -val : val;
    }
  }

  return breakdown;
}

function extractItems(lines: readonly string[]): ParsedReceiptItem[] {
  const items: ParsedReceiptItem[] = [];
  let inDiscountSection = false;

  for (const line of lines) {
    if (/\bdiscount\s*items\b/i.test(line)) {
      inDiscountSection = true;
      continue;
    }
    if (inDiscountSection) continue;
    if (AMOUNT_PENALTY_KEYWORDS.some((kw) => fuzzyContainsKeyword(line, kw))) continue;
    if (TOTAL_BOOST_KEYWORDS.some((kw) => fuzzyContainsKeyword(line, kw))) continue;
    if (PHONE_NOISE_REGEX.test(line)) continue;

    // Pattern A: Retail tabular item: "1 ACI Pure Salt 1kg 42.00 1.00 42.00"
    const retailMatch = line.match(
      /^\d{1,2}\s+([A-Za-z\u0980-\u09FF].+?)\s+(\d+(?:,\d{3})*(?:\.\d{1,2})?)\s+(\d+(?:\.\d{1,2})?)\s+(\d+(?:,\d{3})*(?:\.\d{1,2})?)-?$/,
    );
    if (retailMatch) {
      const name = retailMatch[1].trim();
      const unitPrice = parseFloat(retailMatch[2].replace(/,/g, ''));
      const qty = parseFloat(retailMatch[3]);
      const total = parseFloat(retailMatch[4].replace(/,/g, ''));
      if (name.length >= 2 && Number.isFinite(total) && total > 0) {
        items.push({ name, qty, unitPrice, total });
        continue;
      }
    }

    // Pattern B: Restaurant item: "-2 Basmati Kacchi (1 Person) 290.00 580.00-"
    const restMatch = line.match(
      /^[-•]?\s*(\d{1,2})\s+([A-Za-z\u0980-\u09FF].+?)\s+(\d+(?:,\d{3})*(?:\.\d{1,2})?)\s+(\d+(?:,\d{3})*(?:\.\d{1,2})?)-?$/,
    );
    if (restMatch) {
      const qty = parseInt(restMatch[1], 10);
      const name = restMatch[2].trim();
      const unitPrice = parseFloat(restMatch[3].replace(/,/g, ''));
      const total = parseFloat(restMatch[4].replace(/,/g, ''));
      if (name.length >= 2 && Number.isFinite(total) && total > 0) {
        items.push({ name, qty, unitPrice, total });
      }
    }
  }

  return items;
}

function extractTicketInfo(fullText: string): TicketInfo | null {
  const fromMatch = fullText.match(/\bFrom\s*:\s*([A-Za-z0-9\s()'.,-]+?)(?:\s+To\s*:|\n|$)/i);
  const toMatch = fullText.match(/\bTo\s*:\s*([A-Za-z0-9\s()'.,-]+?)(?:\n|$)/i);
  const seatsMatch = fullText.match(/\bSeats?\s*:\s*([^\n]+?)(?:\n|$)/i);
  const coachMatch = fullText.match(/\bCoach\s*No\s*:\s*([A-Za-z0-9\-]+)/i);
  const journeyMatch = fullText.match(/\bJourney\s*:\s*(\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4})/i);

  if (!fromMatch && !toMatch && !seatsMatch && !coachMatch) return null;

  return {
    from: fromMatch?.[1].trim(),
    to: toMatch?.[1].trim(),
    seats: seatsMatch?.[1].replace(/[.,\s]+$/, '').trim(),
    coachNo: coachMatch?.[1].trim(),
    journeyDate: journeyMatch?.[1].trim(),
  };
}

function buildReceiptNote(
  lines: readonly string[],
  items: readonly ParsedReceiptItem[],
  ticketInfo: TicketInfo | null,
  breakdown: ReceiptBreakdown,
): string {
  const parts: string[] = [];

  if (ticketInfo && (ticketInfo.from || ticketInfo.to)) {
    const route = [ticketInfo.from, ticketInfo.to].filter(Boolean).join(' → ');
    if (route) parts.push(route);
    if (ticketInfo.seats) parts.push(`Seats: ${ticketInfo.seats}`);
    if (ticketInfo.journeyDate) parts.push(`Journey: ${ticketInfo.journeyDate}`);
  } else if (items.length > 0) {
    const preview = items
      .slice(0, 4)
      .map((it) => (it.qty && it.qty > 1 ? `${it.name} ×${it.qty}` : it.name))
      .join(', ');
    parts.push(items.length > 4 ? `${preview} (+${items.length - 4} more)` : preview);
  }

  if (breakdown.discount && breakdown.discount > 0) {
    parts.push(`Discount: ${breakdown.discount}`);
  }
  if (breakdown.vat && breakdown.vat > 0) {
    parts.push(`VAT: ${breakdown.vat}`);
  }

  if (parts.length > 0) {
    const summary = parts.join(' • ');
    return summary.length > MAX_NOTE_LENGTH
      ? `${summary.slice(0, MAX_NOTE_LENGTH - 1)}…`
      : summary;
  }

  const joined = lines.join('\n');
  return joined.length > MAX_NOTE_LENGTH
    ? `${joined.slice(0, MAX_NOTE_LENGTH - 1)}…`
    : joined;
}

/**
 * Parses OCR lines from an English, Bengali, or mixed receipt/ticket into
 * structured transaction fields with confidence scores, breakdown, and items.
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
  const items = extractItems(normalizedLines);
  const breakdown = extractBreakdown(normalizedLines);
  const ticketInfo = extractTicketInfo(joined);

  return {
    amount: extractAmount(normalizedLines),
    date: extractDate(normalizedLines, referenceNow),
    merchant: extractMerchant(normalizedLines),
    categoryId: extractCategory(joined, categories),
    paymentSource: extractPaymentSource(joined),
    breakdown,
    items,
    ticketInfo,
    note: buildReceiptNote(normalizedLines, items, ticketInfo, breakdown),
    rawText: joined,
  };
}
