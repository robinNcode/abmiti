/**
 * Bilingual (English + Bengali) keyword and synonym configuration for receipt,
 * retail invoice, restaurant bill, utility bill, and travel ticket parsing.
 * Kept declarative so new merchants, utilities, or Bengali phrasing can be
 * added without touching parser logic.
 */

export const TOTAL_BOOST_KEYWORDS: readonly string[] = [
  'grand total',
  'net payable',
  'net total',
  'net amount',
  'total payable',
  'amount due',
  'total payment',
  'payable',
  'total(tk)',
  'total tk',
  'total',
  'মোট টাকা',
  'মোট বিল',
  'সর্বমোট',
  'মোট',
  'প্রদেয়',
  'পরিশোধযোগ্য',
];

export const STRONG_TOTAL_KEYWORDS: readonly string[] = [
  'grand total',
  'net payable',
  'net total',
  'net amount',
  'total payable',
  'amount due',
  'total payment',
  'total(tk)',
  'সর্বমোট',
  'প্রদেয়',
  'পরিশোধযোগ্য',
];

export const AMOUNT_PENALTY_KEYWORDS: readonly string[] = [
  'subtotal',
  'sub total',
  'gross total',
  'vat',
  'tax',
  'discount',
  'savings',
  'total savings',
  'you saved',
  'rounding',
  'service charge',
  'change',
  'returned',
  'cash tendered',
  'tendered',
  'fare',
  'unit price',
  'ticket no',
  'coach no',
  'seat',
  'seats',
  'invoice number',
  'invoice no',
  'terminal id',
  'customer id',
  'vat reg',
  'bin',
  'উপমোট',
  'ভ্যাট',
  'ছাড়',
  'ডিসকাউন্ট',
  'সার্ভিস চার্জ',
  'ফেরত',
  'সাশ্রয়',
];

export const MERCHANT_NOISE_KEYWORDS: readonly string[] = [
  'mushak',
  'musak',
  'government of',
  "people's republic",
  'national board of revenue',
  'central vat',
  'vat reg',
  'vat area',
  'bin:',
  'registered address',
  'for any queries',
  'complaints or suggestions',
  'powered by',
  'retail invoice',
  'guest bill',
  'tax invoice',
  'invoice',
  'receipt',
  'bill no',
  'bill number',
  'cash memo',
  'memo',
  'customer copy',
  'merchant copy',
  'passenger copy',
  'guide copy',
  'view dashboard',
  'symbol of aristocracy',
  'cashier',
  'terminal id',
  'invoice number',
  'customer id',
  'table:',
  'firefox',
  'chrome',
  'thank you',
  'welcome',
  'ক্যাশ মেমো',
  'রশিদ',
  'বিল নং',
  'তারিখ',
  'মুসক',
];

export const KNOWN_MERCHANTS: readonly string[] = [
  'shwapno',
  'agora',
  'meena bazar',
  'unimart',
  'prince bazar',
  'daily shopping',
  'kacchi bhai',
  "sultan's dine",
  'sultans dine',
  'sultan dine',
  'chillox',
  'takeout',
  'madchef',
  'kfc',
  'pizza hut',
  'gloria jeans',
  'north end',
  'shyamoli n.r travels',
  'shyamoli paribahan',
  'hanif enterprise',
  'ena transport',
  'green line',
  'desco',
  'dpdc',
  'nesco',
  'bpdb',
  'palli bidyut',
  'titas gas',
  'dhaka wasa',
  'lazz pharma',
  'tamanna pharmacy',
  'arogga',
  'bkash',
  'nagad',
  'rocket',
];

export const ADDRESS_NOISE_REGEX =
  /\b(?:road|rd|street|st|house|plot|sector|block|thana|dhaka|chattogram|chittagong|sylhet|comilla|cumilla|bogra|bogura|cox'?s?\s*bazar|bangladesh|ave|avenue|lane|floor|outlet|building|buillding|shopping\s*center|tejgaon|gulshan|uttara|malibag|wari|rankin)\b|রোড|সড়ক|বাড়ি|বাসা|ঢাকা|বাংলাদেশ/i;

export const PHONE_NOISE_REGEX =
  /(?:\+?880|01[3-9]\d{8}|\b0\d{1,3}[-\s]\d{5,9}\b|\b\d{3,5}[-\s]\d{4,8}\b|\bhotline\b|\bphone#?\b|\bmobile\b|\bcall\s*:)/i;

export const URL_NOISE_REGEX = /(?:https?:\/\/|www\.|@[a-z0-9.-]+\.[a-z]{2,4}|\.[a-z]{2,4}\b|email\s*:)/i;

export const CURRENCY_MARKER_REGEX = /(?:৳|tk\.?|bdt|টাকা|\/-)/i;

export const BENGALI_MONTHS: Readonly<Record<string, number>> = {
  জানুয়ারি: 1,
  জানুয়ারী: 1,
  ফেব্রুয়ারি: 2,
  ফেব্রুয়ারী: 2,
  মার্চ: 3,
  এপ্রিল: 4,
  মে: 5,
  জুন: 6,
  জুলাই: 7,
  আগস্ট: 8,
  সেপ্টেম্বর: 9,
  অক্টোবর: 10,
  নভেম্বর: 11,
  ডিসেম্বর: 12,
};

export const ENGLISH_MONTHS: Readonly<Record<string, number>> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

export interface CategorySynonymGroup {
  /** Keywords that appear in the receipt text. */
  receiptKeywords: readonly string[];
  /** Strong domain-specific keywords (weighted 2x when scoring). */
  strongKeywords?: readonly string[];
  /** Keywords that may appear in the user's existing category name. */
  categoryNameHints: readonly string[];
}

export const CATEGORY_SYNONYMS: readonly CategorySynonymGroup[] = [
  {
    receiptKeywords: ['electricity', 'electric', 'desco', 'dpdc', 'nesco', 'bpdb', 'palli bidyut', 'বিদ্যুৎ', 'ডেসকো', 'ডিপিডিসি'],
    strongKeywords: ['desco', 'dpdc', 'nesco', 'bpdb', 'palli bidyut', 'electricity', 'বিদ্যুৎ', 'ডেসকো', 'ডিপিডিসি'],
    categoryNameHints: ['electricity', 'electric', 'utility', 'utilities', 'bills', 'বিদ্যুৎ', 'বিল'],
  },
  {
    receiptKeywords: ['gas', 'titas', 'karnaphuli', 'bakhrabad', 'jalalabad', 'গ্যাস', 'তিতাস'],
    strongKeywords: ['titas', 'karnaphuli', 'bakhrabad', 'jalalabad', 'গ্যাস', 'তিতাস'],
    categoryNameHints: ['gas', 'utility', 'utilities', 'bills', 'গ্যাস', 'বিল'],
  },
  {
    receiptKeywords: ['wasa', 'dwasa', 'cwasa', 'water bill', 'ওয়াসা', 'পানির বিল'],
    strongKeywords: ['wasa', 'dwasa', 'cwasa', 'ওয়াসা', 'পানির বিল'],
    categoryNameHints: ['water', 'utility', 'utilities', 'bills', 'পানি', 'বিল'],
  },
  {
    receiptKeywords: ['recharge', 'topup', 'top-up', 'grameenphone', 'robi', 'banglalink', 'airtel', 'teletalk', 'flexiload', 'রিচার্জ', 'ফ্লেক্সিলোড'],
    strongKeywords: ['flexiload', 'recharge', 'grameenphone', 'banglalink', 'রিচার্জ', 'ফ্লেক্সিলোড'],
    categoryNameHints: ['recharge', 'mobile', 'phone', 'telecom', 'রিচার্জ', 'মোবাইল'],
  },
  {
    receiptKeywords: ['pharmacy', 'medicine', 'medical', 'drug', 'hospital', 'clinic', 'diagnostic', 'lazz pharma', 'arogga', 'ফার্মেসি', 'ঔষধ', 'ওষুধ', 'চিকিৎসা', 'হাসপাতাল'],
    strongKeywords: ['pharmacy', 'lazz pharma', 'diagnostic', 'hospital', 'ফার্মেসি', 'ঔষধ', 'হাসপাতাল'],
    categoryNameHints: ['pharmacy', 'health', 'healthcare', 'medical', 'medicine', 'স্বাস্থ্য', 'ঔষধ', 'চিকিৎসা'],
  },
  {
    receiptKeywords: [
      'supermarket', 'super shop', 'supershop', 'superstore', 'grocery', 'groceries',
      'shwapno', 'aci logistics', 'agora', 'meena bazar', 'unimart', 'retail invoice',
      'soyabean oil', 'pure salt', 'toilet tissue', 'spinach', 'amaranth',
      'চাল', 'ডাল', 'বাজার', 'মুদি', 'স্বপ্ন',
    ],
    strongKeywords: ['shwapno', 'aci logistics', 'agora', 'meena bazar', 'unimart', 'supermarket', 'supershop', 'retail invoice', 'স্বপ্ন', 'মুদি'],
    categoryNameHints: ['grocery', 'groceries', 'food', 'shopping', 'bazar', 'বাজার', 'মুদি', 'খাবার'],
  },
  {
    receiptKeywords: [
      'restaurant', 'cafe', 'coffee', 'biryani', 'kacchi', 'kacchi bhai',
      "sultan's dine", 'sultans dine', 'sultan dine', 'chillox',
      'burger', 'pizza', 'dine', 'dining', 'guest bill', 'table:',
      'polaw', 'kabab', 'borhani', 'sharbat', 'tehari',
      'রেস্তোরাঁ', 'খাবার', 'হোটেল',
    ],
    strongKeywords: ['guest bill', 'restaurant', 'kacchi', 'kacchi bhai', "sultan's dine", 'sultan dine', 'chillox', 'biryani', 'রেস্তোরাঁ'],
    categoryNameHints: ['dining', 'restaurant', 'food', 'eating out', 'খাবার', 'রেস্তোরাঁ'],
  },
  {
    receiptKeywords: ['internet', 'broadband', 'wifi', 'fiber', 'isp', 'ইন্টারনেট', 'ওয়াইফাই'],
    strongKeywords: ['broadband', 'internet', 'fiber', 'ইন্টারনেট'],
    categoryNameHints: ['internet', 'wifi', 'utility', 'utilities', 'bills', 'ইন্টারনেট'],
  },
  {
    receiptKeywords: [
      'uber', 'pathao', 'cng', 'fuel', 'petrol', 'octane', 'diesel',
      'bus', 'ticket', 'travels', 'paribahan', 'shyamoli', 'coach',
      'passenger copy', 'journey', 'departure', 'boarding', 'seats',
      'transportation', 'railway', 'train', 'launch', 'flight', 'airlines',
      'যাতায়াত', 'ভাড়া', 'জ্বালানি', 'পরিবহন', 'টিকিট',
    ],
    strongKeywords: ['shyamoli', 'paribahan', 'travels', 'passenger copy', 'coach', 'uber', 'pathao', 'ticket', 'পরিবহন', 'টিকিট'],
    categoryNameHints: ['transport', 'transportation', 'travel', 'fuel', 'যাতায়াত'],
  },
];

export type DetectedPaymentSource = 'cash' | 'bank' | 'bkash' | 'nagad' | 'card' | 'other';

export const PAYMENT_SOURCE_PATTERNS: ReadonlyArray<{
  source: DetectedPaymentSource;
  pattern: RegExp;
}> = [
  { source: 'bkash', pattern: /\bbkash\b|বিকাশ/i },
  { source: 'nagad', pattern: /\bnagad\b|নগদ/i },
  { source: 'other', pattern: /\brocket\b|রকেট/i },
  { source: 'card', pattern: /\b(?:visa|mastercard|amex|debit\s*card|credit\s*card|pos\s*sale|card\s*payment)\b/i },
  { source: 'bank', pattern: /\b(?:ecom\s*online|online\s*payment|bank\s*transfer|eft|npsb|beftn)\b/i },
  { source: 'cash', pattern: /\b(?:ecom\s*cash|cash\s*tendered|cash\s*payment|-?\s*cash\s*:)\b/i },
];
