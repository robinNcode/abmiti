import { describe, expect, it } from 'vitest';
import { CategoryOption, normalizeOcrText, parseReceipt } from './receiptParser';

const CATEGORIES: CategoryOption[] = [
  { _id: 'cat-elec', name: 'Electricity' },
  { _id: 'cat-gas', name: 'Gas' },
  { _id: 'cat-water', name: 'Water' },
  { _id: 'cat-recharge', name: 'Mobile Recharge' },
  { _id: 'cat-pharmacy', name: 'Pharmacy' },
  { _id: 'cat-grocery', name: 'Groceries' },
  { _id: 'cat-dining', name: 'Dining' },
  { _id: 'cat-transport', name: 'Transport' },
];

const REF_NOW = new Date('2026-12-10T12:00:00Z');

describe('normalizeOcrText', () => {
  it('converts Bengali digits, strips zero-width chars, and fixes O/l inside numeric tokens only', () => {
    const input = 'Total\u200B Tk. ১,২৫O.l5 at Office Road';
    const out = normalizeOcrText(input);
    expect(out).toBe('Total Tk. 1,250.15 at Office Road');
  });
});

describe('parseReceipt', () => {
  it('1. parses bilingual DESCO electricity bill', () => {
    const lines = [
      'DESCO Electricity Bill',
      'Dhaka Electric Supply Company',
      'Account: 410029384',
      'Billing Date: 12/10/2026',
      'Energy Charge: 1450.00',
      'VAT: 72.50',
      'মোট বিল (Total Payable): ৳১,৫২২.৫০',
    ];
    const res = parseReceipt(lines, CATEGORIES, REF_NOW);
    expect(res.amount).toEqual({ value: 1522.5, confidence: 'high' });
    expect(res.date).toEqual({ value: '2026-10-12', confidence: 'medium' });
    expect(res.merchant?.value).toBe('DESCO Electricity Bill');
    expect(res.categoryId?.value).toBe('cat-elec');
  });

  it('2. parses Titas gas bill', () => {
    const lines = [
      'Titas Gas T & D Co. Ltd.',
      'Bill No: 882910',
      'Date: 05-11-2026',
      'Net Payable: Tk. 1,080.00',
    ];
    const res = parseReceipt(lines, CATEGORIES, REF_NOW);
    expect(res.amount).toEqual({ value: 1080, confidence: 'high' });
    expect(res.date?.value).toBe('2026-11-05');
    expect(res.merchant?.value).toBe('Titas Gas T & D Co. Ltd.');
    expect(res.categoryId?.value).toBe('cat-gas');
  });

  it('3. parses mobile recharge receipt', () => {
    const lines = [
      'Grameenphone Flexiload',
      'Mobile: 01711000000',
      'Date: 2026-11-20',
      'Recharge Amount: ৳199',
    ];
    const res = parseReceipt(lines, CATEGORIES, REF_NOW);
    expect(res.amount?.value).toBe(199);
    expect(res.date).toEqual({ value: '2026-11-20', confidence: 'high' });
    expect(res.categoryId?.value).toBe('cat-recharge');
  });

  it('4. parses bKash / Nagad payment receipt', () => {
    const lines = [
      'bKash Payment Receipt',
      'Merchant: Lazz Pharma',
      'TrxID: 9AB23CD45E',
      '22 Nov 2026',
      'Total Paid: Tk 645.00',
      'Charge: Tk 0.00',
    ];
    const res = parseReceipt(lines, CATEGORIES, REF_NOW);
    expect(res.amount?.value).toBe(645);
    expect(res.date).toEqual({ value: '2026-11-22', confidence: 'high' });
    expect(res.merchant?.value).toBe('bKash Payment Receipt');
    expect(res.categoryId?.value).toBe('cat-pharmacy');
  });

  it('5. parses restaurant bill with subtotal, VAT, service charge, and discount', () => {
    const lines = [
      'Sultan Dine',
      'House 12, Road 4, Dhaka',
      '18-11-2026',
      'Subtotal: 1200.00',
      'Service Charge 5%: 60.00',
      'VAT 15%: 180.00',
      'Discount: 100.00',
      'Grand Total: 1,340.00',
      'Cash Tendered: 2000.00',
      'Change: 660.00',
    ];
    const res = parseReceipt(lines, CATEGORIES, REF_NOW);
    expect(res.amount).toEqual({ value: 1340, confidence: 'high' });
    expect(res.date?.value).toBe('2026-11-18');
    expect(res.merchant?.value).toBe('Sultan Dine');
    expect(res.categoryId?.value).toBe('cat-dining');
  });

  it('6. parses supermarket receipt', () => {
    const lines = [
      'Shwapno Super Shop',
      'Invoice # 44912',
      '01.12.2026',
      'Rice 5kg 380.00',
      'Oil 2L 340.00',
      'Total: BDT 720.00',
    ];
    const res = parseReceipt(lines, CATEGORIES, REF_NOW);
    expect(res.amount).toEqual({ value: 720, confidence: 'high' });
    expect(res.date?.value).toBe('2026-12-01');
    expect(res.merchant?.value).toBe('Shwapno Super Shop');
    expect(res.categoryId?.value).toBe('cat-grocery');
  });

  it('7. parses Bengali-digit totals', () => {
    const lines = [
      'মদিনা ফার্মেসি',
      'তারিখ: ০৩/১২/২০২৬',
      'উপমোট: ৫০০ টাকা',
      'ছাড়: ৫০ টাকা',
      'সর্বমোট: ৪৫০/-',
    ];
    const res = parseReceipt(lines, CATEGORIES, REF_NOW);
    expect(res.amount).toEqual({ value: 450, confidence: 'high' });
    expect(res.date?.value).toBe('2026-12-03');
    expect(res.merchant?.value).toBe('মদিনা ফার্মেসি');
    expect(res.categoryId?.value).toBe('cat-pharmacy');
  });

  it('8. parses Bengali Gregorian month names', () => {
    const lines = [
      'ঢাকা ওয়াসা',
      '১৫ মার্চ ২০২৬',
      'মোট প্রদেয়: ৳৮৯০',
    ];
    const res = parseReceipt(lines, CATEGORIES, REF_NOW);
    expect(res.date).toEqual({ value: '2026-03-15', confidence: 'high' });
    expect(res.amount?.value).toBe(890);
    expect(res.categoryId?.value).toBe('cat-water');
  });

  it('9. uses day-first on ambiguous dates (05/06/2026 -> 2026-06-05)', () => {
    const lines = [
      'Corner Cafe',
      '05/06/2026',
      'Total: 250.00',
    ];
    const res = parseReceipt(lines, CATEGORIES, REF_NOW);
    expect(res.date).toEqual({ value: '2026-06-05', confidence: 'medium' });
  });

  it('10. handles missing total gracefully with low confidence fallback', () => {
    const lines = [
      'Local Grocery Store',
      '10/11/2026',
      'Sugar 140.00',
      'Salt 40.00',
    ];
    const res = parseReceipt(lines, CATEGORIES, REF_NOW);
    expect(res.amount).toEqual({ value: 140, confidence: 'low' });
  });

  it('11. survives noisy OCR with fuzzy keyword matching and O/l digit fixes', () => {
    const lines = [
      'Unimart Express',
      '14-11-26',
      'Grand Totl: Tk 1,2O5.5O',
    ];
    const res = parseReceipt(lines, CATEGORIES, REF_NOW);
    expect(res.amount?.value).toBe(1205.5);
    expect(res.date?.value).toBe('2026-11-14');
  });

  it('12. handles handwritten-style cash memo without crashing or fabricating', () => {
    const lines = [
      'ক্যাশ মেমো',
      'রশিদ নং ১২',
      'চাল 350',
      'ডাল 120',
    ];
    const res = parseReceipt(lines, CATEGORIES, REF_NOW);
    expect(res.amount).toEqual({ value: 350, confidence: 'low' });
    expect(res.date).toBeNull();
    expect(res.merchant).toBeNull();
    expect(res.note).toContain('চাল 350');
  });

  it('13. rejects future dates and never invents categories', () => {
    const lines = [
      'Unknown Shop XYZ',
      '25/12/2027',
      'Total: 500.00',
    ];
    const res = parseReceipt(lines, CATEGORIES, REF_NOW);
    expect(res.date).toBeNull();
    expect(res.categoryId).toBeNull();
  });

  it('14. parses real Chillox restaurant thermal receipt', () => {
    const lines = [
      'Chillox',
      '1st Floor, Ehsan Plaza,',
      '30 Rankin St, Dhaka-1203',
      'Phone# 09678361361',
      'BIN:004822191-0301 MUSAK-6.3',
      'Date:09-Dec-26 Time:8:03 PM',
      '-2 Crispy Chicken Cheese',
      'Burger 325.00 650.00',
      'GROSS Total: 650.00',
      '-Vat.(Included)5.00%: 30.95',
      'Total Payment: 650.00',
      '-Cash: 650.00',
      '-RETURNED AMOUNT: 350.00',
    ];
    const res = parseReceipt(lines, CATEGORIES, REF_NOW);
    expect(res.amount).toEqual({ value: 650, confidence: 'high' });
    expect(res.date).toEqual({ value: '2026-12-09', confidence: 'high' });
    expect(res.merchant).toEqual({ value: 'Chillox', confidence: 'high' });
    expect(res.categoryId).toEqual({ value: 'cat-dining', confidence: 'medium' });
  });
});
