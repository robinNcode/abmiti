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

  it('15. parses Shwapno retail invoice with NBR header, discount, rounding, and Total savings', () => {
    const lines = [
      "Government of the People's Republic of Bangladesh",
      'National Board of Revenue',
      'SHWAPNO',
      'ACI Logistics Limited',
      'Registered Address: 270, Tejgaon I/A, Dhaka-1208',
      'Central VAT Reg. No. : 000005489-0203',
      'RETAIL INVOICE',
      'Terminal ID : D076POS1N',
      'Invoice Number : D0762512160292 Date : 16/12/2025 15:02',
      'SL Item Description Unit Price Qty Total',
      '1 ACI Pure Salt 1kg 42.00 1.00 42.00',
      '2 Sugar Loose Refined (Kg) 95.00 1.00 95.00',
      '3 Bashundhara Toilet Tissue 100.00 1.00 100.00',
      '7 Pran Premium Ghee- 400gm 670.00 1.00 670.00',
      '8 Pusti Soyabean Oil 5ltr 955.00 1.00 955.00',
      'Sub Total : 1,887.02',
      '(-) Discount : 336.70',
      '1,550.32',
      '(+/-)Rounding : -0.32',
      'Net Payable : 1,550.00',
      'eCom Cash : 1,550.00',
      '** DISCOUNT ITEMS **',
      '1 ACI Pure Salt 1kg 10.20',
      'Total savings TK. : 336.70',
    ];
    const res = parseReceipt(lines, CATEGORIES, REF_NOW);
    expect(res.amount).toEqual({ value: 1550, confidence: 'high' });
    expect(res.date).toEqual({ value: '2025-12-16', confidence: 'high' });
    expect(res.merchant).toEqual({ value: 'SHWAPNO', confidence: 'high' });
    expect(res.categoryId?.value).toBe('cat-grocery');
    expect(res.paymentSource?.value).toBe('cash');
    expect(res.breakdown.subtotal).toBe(1887.02);
    expect(res.breakdown.discount).toBe(336.7);
    expect(res.breakdown.totalSavings).toBe(336.7);
    expect(res.items.length).toBe(5);
  });

  it('16. parses Shwapno invoice starting with Mushak - 6.3 and eCom Online', () => {
    const lines = [
      'Mushak - 6.3',
      "Government of the People's Republic of Bangladesh",
      'National Board of Revenue',
      'SHWAPNO',
      'ACI Logistics Limited',
      'RETAIL INVOICE',
      'Cashier : ecomd006 Terminal ID : D006POS3N',
      'Invoice Number : D0062402020112 Date : 02/02/2024 11:13',
      '1 Farm Egg Brown Loose(Pcs) 11.65 12.00 139.80',
      'Sub Total : 434.80',
      '(-) Discount : 30.44',
      '(+/-)Rounding : -0.36',
      'Net Payable : 404.00',
      'eCom Online : 404.00',
      'Your total savings today TK. : 30.44',
    ];
    const res = parseReceipt(lines, CATEGORIES, REF_NOW);
    expect(res.amount).toEqual({ value: 404, confidence: 'high' });
    expect(res.date?.value).toBe('2024-02-02');
    expect(res.merchant?.value).toBe('SHWAPNO');
    expect(res.paymentSource?.value).toBe('bank');
    expect(res.categoryId?.value).toBe('cat-grocery');
  });

  it('17. parses Shwapno 2018 invoice with queries header and VAT', () => {
    const lines = [
      'For any queries, complaints or suggestions',
      'Call : 16469 (9AM - 6PM) or',
      'email: queries@shwapno.com',
      'SHWAPNO',
      'ACI Logistics Ltd.',
      'D058-Uttara Sector - 3 Outlet',
      'Invoice Number : D0581812020937 Date : 02/12/2018 19:27',
      'Sub Total : 1,150.00',
      '(+) VAT : 57.50',
      '(-) Discount : 0.00',
      'Net Payable : 1,207.50',
    ];
    const res = parseReceipt(lines, CATEGORIES, REF_NOW);
    expect(res.amount).toEqual({ value: 1207.5, confidence: 'high' });
    expect(res.date?.value).toBe('2018-12-02');
    expect(res.merchant?.value).toBe('SHWAPNO');
    expect(res.breakdown.vat).toBe(57.5);
  });

  it('18. parses Kacchi Bhai guest bill with Water item as Dining (not Water utility)', () => {
    const lines = [
      'KACCHI BHAI',
      '36/1 Rankin Street,Old Aarong Buillding',
      'Wari Dhaka',
      'Phone#01322-909353',
      'Vat Reg:002885815-0401|MUSHAK-6.3',
      'Table: C-03',
      'Guest Bill',
      '-2 Basmati Kacchi (1 Person) 290.00 580.00-',
      '-1 Badam Sharbat 90.00 90.00-',
      '-1 Water 15.00 15.00-',
      'GROSS Total: 685.00',
      'NET Total: 685.00',
    ];
    const res = parseReceipt(lines, CATEGORIES, REF_NOW);
    expect(res.amount).toEqual({ value: 685, confidence: 'high' });
    expect(res.merchant?.value).toBe('KACCHI BHAI');
    expect(res.categoryId?.value).toBe('cat-dining');
    expect(res.items.length).toBe(3);
    expect(res.note).toContain('Basmati Kacchi');
  });

  it("19. parses Sultan's Dine guest bill with DD-MMM-YY date and VAT", () => {
    const lines = [
      "Sultan's Dine",
      'Bay-land Shopping Center,20',
      '1st Kandirpar Laksam Road,Comilla,Bangladesh.',
      'Phone: 01332505950',
      'BIN: 007264774-0601 Mushak-6.3',
      'Table: A-01',
      'Guest Bill',
      'Date:03-May-26',
      '-1 Beef Chap With Polaw 250.00 250.00-',
      '-5 Kacchi Half.1 Person 299.00 1,495.00-',
      '-1 Water-(Small).V (20) 19.05 19.05-',
      'GROSS Total: 2,294.05',
      '-C22:VAT (Five)5.00%: 114.70',
      'NET Total: 2,408.75',
    ];
    const res = parseReceipt(lines, CATEGORIES, REF_NOW);
    expect(res.amount).toEqual({ value: 2408.75, confidence: 'high' });
    expect(res.date).toEqual({ value: '2026-05-03', confidence: 'high' });
    expect(res.merchant?.value).toBe("Sultan's Dine");
    expect(res.categoryId?.value).toBe('cat-dining');
    expect(res.breakdown.subtotal).toBe(2294.05);
    expect(res.breakdown.vat).toBe(114.7);
  });

  it('20. parses Shyamoli N.R Travels bus ticket with Issue/Journey dates, route, and seats', () => {
    const lines = [
      'Firefox',
      'SHYAMOLI N.R TRAVELS',
      'A Symbol of aristocracy in transportation world',
      'Passenger Copy',
      'Ticket No:261212007',
      'Coach NO:136 GAZI-CTG',
      'Journey:22/07/26 Issue:21/07/26 10:57AM',
      'From:Dhaka To:Chittegong',
      'Fare(tk):700.00/0.00 Total(tk):1,400.00',
      'Seats:B-3,B-4..',
      'Hotline: 02-48112637 / 02-222240009',
    ];
    const res = parseReceipt(lines, CATEGORIES, REF_NOW);
    expect(res.amount).toEqual({ value: 1400, confidence: 'high' });
    expect(res.date?.value).toBe('2026-07-21');
    expect(res.merchant?.value).toBe('SHYAMOLI N.R TRAVELS');
    expect(res.categoryId?.value).toBe('cat-transport');
    expect(res.ticketInfo?.from).toBe('Dhaka');
    expect(res.ticketInfo?.to).toBe('Chittegong');
    expect(res.ticketInfo?.seats).toBe('B-3,B-4');
    expect(res.note).toContain('Dhaka → Chittegong');
  });

  it('21. parses Shyamoli N.R Travels two-copy ticket (Passenger + Guide Copy)', () => {
    const lines = [
      '10/28/25, 9:17 PM',
      'SHYAMOLI N.R TRAVELS',
      'Passenger Copy',
      'View Dashboard',
      'Guide Copy',
      'Ticket No:8054143',
      'Coach No:5543-ULI-CHIL-PACH-GAI-DHK-NARA',
      'Journey:30/10/25 Issue:28/10/25 09:17PM',
      'From:Bogra(Bogura) To:Abdullahpur',
      'Fare(tk):550.00/0.00 Total(tk):1,650.00',
      'Seats:C-1,C-2,C-3,',
    ];
    const res = parseReceipt(lines, CATEGORIES, REF_NOW);
    expect(res.amount).toEqual({ value: 1650, confidence: 'high' });
    expect(res.date?.value).toBe('2025-10-28');
    expect(res.merchant?.value).toBe('SHYAMOLI N.R TRAVELS');
    expect(res.categoryId?.value).toBe('cat-transport');
    expect(res.ticketInfo?.from).toBe('Bogra(Bogura)');
    expect(res.ticketInfo?.to).toBe('Abdullahpur');
  });
});
