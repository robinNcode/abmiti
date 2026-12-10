/**
 * Bilingual (English + Bengali) keyword and synonym configuration for receipt
 * and bill parsing. Kept declarative so new merchants, utilities, or Bengali
 * phrasing can be added without touching parser logic.
 */

export const TOTAL_BOOST_KEYWORDS: readonly string[] = [
  'grand total',
  'net payable',
  'total payable',
  'amount due',
  'payable',
  'total',
  'মোট টাকা',
  'মোট বিল',
  'সর্বমোট',
  'মোট',
  'প্রদেয়',
  'পরিশোধযোগ্য',
];

export const AMOUNT_PENALTY_KEYWORDS: readonly string[] = [
  'subtotal',
  'sub total',
  'vat',
  'tax',
  'discount',
  'service charge',
  'change',
  'returned',
  'cash',
  'paid',
  'tendered',
  'উপমোট',
  'ভ্যাট',
  'ছাড়',
  'ডিসকাউন্ট',
  'সার্ভিস চার্জ',
  'ফেরত',
];

export const MERCHANT_NOISE_KEYWORDS: readonly string[] = [
  'invoice',
  'receipt',
  'bill no',
  'bill number',
  'cash memo',
  'memo',
  'tax invoice',
  'customer copy',
  'merchant copy',
  'ক্যাশ মেমো',
  'রশিদ',
  'বিল নং',
  'তারিখ',
];

export const ADDRESS_NOISE_REGEX =
  /\b(?:road|rd|street|st|house|plot|sector|block|thana|dhaka|chattogram|sylhet|bangladesh|ave|avenue|lane|floor)\b|রোড|সড়ক|বাড়ি|বাসা|ঢাকা|বাংলাদেশ/i;

export const PHONE_NOISE_REGEX = /(?:\+?880|01[3-9]\d{8}|\b\d{3,5}[-\s]\d{4,8}\b)/;

export const URL_NOISE_REGEX = /(?:https?:\/\/|www\.|\.[a-z]{2,4}\b)/i;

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
  /** Keywords that may appear in the user's existing category name. */
  categoryNameHints: readonly string[];
}

export const CATEGORY_SYNONYMS: readonly CategorySynonymGroup[] = [
  {
    receiptKeywords: ['electricity', 'electric', 'desco', 'dpdc', 'nesco', 'bpdb', 'palli bidyut', 'বিদ্যুৎ', 'ডেসকো', 'ডিপিডিসি'],
    categoryNameHints: ['electricity', 'electric', 'utility', 'utilities', 'bills', 'বিদ্যুৎ', 'বিল'],
  },
  {
    receiptKeywords: ['gas', 'titas', 'karnaphuli', 'bakhrabad', 'jalalabad', 'গ্যাস', 'তিতাস'],
    categoryNameHints: ['gas', 'utility', 'utilities', 'bills', 'গ্যাস', 'বিল'],
  },
  {
    receiptKeywords: ['water', 'wasa', 'dwasa', 'cwasa', 'পানি', 'ওয়াসা'],
    categoryNameHints: ['water', 'utility', 'utilities', 'bills', 'পানি', 'বিল'],
  },
  {
    receiptKeywords: ['recharge', 'topup', 'top-up', 'grameenphone', 'robi', 'banglalink', 'airtel', 'teletalk', 'flexiload', 'রিচার্জ', 'ফ্লেক্সিলোড'],
    categoryNameHints: ['recharge', 'mobile', 'phone', 'telecom', 'রিচার্জ', 'মোবাইল'],
  },
  {
    receiptKeywords: ['pharmacy', 'medicine', 'medical', 'drug', 'hospital', 'clinic', 'diagnostic', 'lazz pharma', 'ফার্মেসি', 'ঔষধ', 'ওষুধ', 'চিকিৎসা', 'হাসপাতাল'],
    categoryNameHints: ['pharmacy', 'health', 'healthcare', 'medical', 'medicine', 'স্বাস্থ্য', 'ঔষধ', 'চিকিৎসা'],
  },
  {
    receiptKeywords: ['supermarket', 'super shop', 'supershop', 'grocery', 'groceries', 'shwapno', 'agora', 'meena bazar', 'unimart', 'চাল', 'ডাল', 'বাজার', 'মুদি', 'স্বপ্ন'],
    categoryNameHints: ['grocery', 'groceries', 'food', 'shopping', 'bazar', 'বাজার', 'মুদি', 'খাবার'],
  },
  {
    receiptKeywords: ['restaurant', 'cafe', 'coffee', 'biryani', 'kacchi', 'burger', 'pizza', 'dine', 'dining', 'রেস্তোরাঁ', 'খাবার', 'হোটেল'],
    categoryNameHints: ['dining', 'restaurant', 'food', 'eating out', 'খাবার', 'রেস্তোরাঁ'],
  },
  {
    receiptKeywords: ['internet', 'broadband', 'wifi', 'fiber', 'isp', 'ইন্টারনেট', 'ওয়াইফাই'],
    categoryNameHints: ['internet', 'wifi', 'utility', 'utilities', 'bills', 'ইন্টারনেট'],
  },
  {
    receiptKeywords: ['uber', 'pathao', 'cng', 'fuel', 'petrol', 'octane', 'diesel', 'bus', 'ticket', 'যাতায়াত', 'ভাড়া', 'জ্বালানি'],
    categoryNameHints: ['transport', 'transportation', 'travel', 'fuel', 'যাতায়াত'],
  },
];
