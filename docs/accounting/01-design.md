# Phase 2: Double-Entry Accounting V2 — Architecture & Design

**Status:** Proposed (Checkpoint 2)  
**Feature Flag:** `ACCOUNTING_V2` (`env.ACCOUNTING_V2`, default `false` until cutover)  
**Providers:** MySQL (`DB_PROVIDER=mysql`) and MongoDB (`DB_PROVIDER=mongodb`) behind unified repository interfaces in `server/src/shared/types/accounting.repositories.ts`.

---

## 1. Domain Core & `Money` Value Object

### 1.1 `Money` (No Floats)
- **Domain representation:** Integer minor units (`paisa`, where `1 BDT = 100 paisa`). Stored as `number` (safe integer up to `9e15` paisa = 90 trillion BDT) with runtime `Number.isSafeInteger` assertion.
- **Storage representation:**
  - **MySQL:** `DECIMAL(18,2) NOT NULL DEFAULT 0.00`
  - **MongoDB:** `Schema.Types.Decimal128`
- **Conversion:** `Money.fromDecimalString("51667.00")` parses string digits directly to integer paisa (`5166700`) without `parseFloat`. `Money.toDecimalString()` formats integer paisa back to `"51667.00"`.
- **Operations:** `add`, `sub`, `abs`, `negate`, `equals`, `isZero`, `isPositive`, `allocate(weights)` (largest-remainder distribution in paisa for % shares).

### 1.2 Domain Invariants
1. **Balanced Entry:** Every `JournalEntry` has `>= 2` `JournalLine`s, each line has **strictly one** of `debit > 0` or `credit > 0` (the other is `0`), and `sum(lines.debit) === sum(lines.credit)`.
2. **Immutability:** `POSTED` entries cannot be `UPDATE`d or `DELETE`d. Corrections require `PostingService.reverse(entryId)` (creates a mirror entry with `reverses_entry_id` and marks the original `VOID` only via status transition or keeps both `POSTED` with reversal—see §3.1) + a new `POSTED` entry.
3. **Idempotency:** Every `JournalEntry` has a unique `idempotency_key` (`user_id + idempotency_key` unique index). Concurrent requests with the same key return the existing entry without creating a duplicate.
4. **Derived Balances:** `accounts` has no mutable `balance` source of truth. Balances are derived from `POSTED` `journal_lines` (optionally cached in `account_balances_cache` with a `rebuildBalanceCache` command).
5. **Period Lock:** Posting or reversing into a `LOCKED` period is rejected (`PeriodLockedError`, HTTP 409).

---

## 2. Entity-Relationship Diagram (ERD)

```mermaid
erDiagram
    USERS ||--o{ LEDGER_ACCOUNTS : owns
    USERS ||--o{ PERIODS : defines
    USERS ||--o{ JOURNAL_ENTRIES : posts
    USERS ||--o{ SOURCE_EVENTS : ingests
    USERS ||--o{ RECURRING_INCOME_RULES : configures

    LEDGER_ACCOUNTS ||--o{ LEDGER_ACCOUNTS : parent_id
    LEDGER_ACCOUNTS ||--o{ JOURNAL_LINES : debits_credits
    LEDGER_ACCOUNTS ||--o{ RECURRING_INCOME_RULES : target_account

    PERIODS ||--o{ JOURNAL_ENTRIES : contains
    SOURCE_EVENTS ||--o{ JOURNAL_ENTRIES : generates
    JOURNAL_ENTRIES ||--|{ JOURNAL_LINES : has_lines
    JOURNAL_ENTRIES ||--o| JOURNAL_ENTRIES : reverses_entry_id
```

---

## 3. Core Data Model (MySQL & MongoDB)

### 3.1 `ledger_accounts` (V2 Chart of Accounts)
*(Named `ledger_accounts` in SQL / `LedgerAccount` in Mongo so legacy `accounts` table remains untouched during `ACCOUNTING_V2` rollout.)*
- `id` (UUID / ObjectId), `user_id`
- `code` (VARCHAR(20), unique per user, e.g. `1010`, `1100`, `4010`, `5100`)
- `name` (TEXT / string)
- `type` (`'ASSET' | 'LIABILITY' | 'EQUITY' | 'INCOME' | 'EXPENSE'`)
- `parent_id` (nullable FK to `ledger_accounts.id` — supports hierarchy & multiple accounts per institution, e.g., `1100 Bank Asia` → `1101 Bank Asia Salary A/C *1234`)
- `normal_side` (`'DEBIT' | 'CREDIT'` — `DEBIT` for `ASSET`/`EXPENSE`; `CREDIT` for `LIABILITY`/`EQUITY`/`INCOME`)
- `is_system` (boolean — structural accounts cannot be deleted)
- `is_active` (boolean)
- `currency` (`'BDT'`, default)
- `meta` (JSON: `{ institution?, maskedAccountNumber?, role?: 'SALARY_ACCOUNT' | 'CASH' | 'WALLET' | 'DPS' | 'SUSPENSE', legacyAccountId?, legacyCategoryId? }`)

### 3.2 `journal_entries`
- `id`, `user_id`
- `entry_date` (DATE / UTC midnight or ISO date of economic event)
- `posted_at` (TIMESTAMP)
- `description` (TEXT)
- `status` (`'POSTED' | 'VOID'`) — Note: when voided, `status` transitions to `'VOID'` **and** a reversing entry (`reverses_entry_id = original.id`) is posted atomically, OR both remain `POSTED` with `reverses_entry_id` set so net effect is zero; we mark the original `VOID` *only* as a metadata flag while **always** requiring the reversing entry in `journal_lines` so reports filtering `status = 'POSTED'` see the original + reversal if posted in a later period, or exclude `VOID` only if voided in-place? **Strict accounting rule:** Never hide posted history—both the original (kept `POSTED`, or `VOID` if never netted) and the reversal are `POSTED`, and `reverses_entry_id` links them. Even simpler and cleaner: `status` is `'POSTED'` for all active/reversing entries; `VOID` is only used if an entry is voided (which posts a `POSTED` reversing entry and sets `original.status = 'VOID'`? Wait: if reports filter `status = 'POSTED'`, then excluding `VOID` *and* including the reversing `POSTED` entry would double-subtract! Therefore: **all posted entries including reversals have `status = 'POSTED'`; `is_reversed` / `reversed_by_entry_id` indicates an entry was reversed, and `VOID` is reserved for aborted/pre-post drafts or excluded together with its reversal.** We will keep `status IN ('POSTED', 'VOID')` where a `VOID` entry has its lines excluded *only* if no reversal was posted, OR better: **reversals are `POSTED` entries with `reverses_entry_id`**, and `void(entryId)` sets `status = 'VOID'` on the original? No—if `original` becomes `VOID` and reversal is `POSTED`, then `SUM(POSTED)` would count the reversal without the original! So: **Reversing an entry keeps the original `POSTED` (immutable!) and inserts a new `POSTED` reversing entry with `reverses_entry_id = original.id`. `VOID` is only set if an entry is voided *before* period close AND has no reversal, or both original and reversal are excluded.** Keeping original `POSTED` + inserting `POSTED` reversal guarantees 100% immutability: zero `UPDATE`s on `journal_entries` except `status` if voiding is ever needed; we'll enforce **zero UPDATE/DELETE on `POSTED` rows** and implement `void()` as posting a `POSTED` reversal with `reverses_entry_id`.)
- `source_type` (`'MANUAL' | 'SMS' | 'SCREENSHOT' | 'IMPORT' | 'MIGRATION' | 'SYSTEM'`)
- `source_event_id` (nullable FK → `source_events.id`)
- `reverses_entry_id` (nullable FK → `journal_entries.id`)
- `transfer_group_id` (nullable UUID — links matched own-account transfer pairs or multi-leg transfers)
- `idempotency_key` (VARCHAR(128), `UNIQUE(user_id, idempotency_key)`)
- `period_id` (nullable FK → `periods.id`)
- `created_by` (`user_id`)

### 3.3 `journal_lines`
- `id`, `entry_id` (FK → `journal_entries.id` ON DELETE RESTRICT), `user_id`, `account_id` (FK → `ledger_accounts.id`), `entry_date` (denormalized from `journal_entries.entry_date` for fast indexed range queries!)
- `debit` (`DECIMAL(18,2)` / `Decimal128`, `>= 0`)
- `credit` (`DECIMAL(18,2)` / `Decimal128`, `>= 0`)
- `memo` (TEXT)
- **MySQL CHECK constraints:**
  `CHECK ((debit > 0 AND credit = 0) OR (credit > 0 AND debit = 0))`
  *(Plus domain check `sum(debit) == sum(credit)` and `lines.length >= 2` inside `JournalEntry` aggregate before persistence, and MySQL trigger/assertion or transactional verification.)*

### 3.4 `source_events`
- `id`, `user_id`
- `channel` (`'SMS' | 'SCREENSHOT' | 'IMPORT'`)
- `sender` (e.g., `'BankAsia'`, `'BRACBANK'`, `'bKash'`)
- `raw_payload` (encrypted/stored text)
- `payload_hash` (SHA-256 of `sender + normalized_body + timestamp`, unique per user)
- `parsed_json` (JSON `ParsedEvent`)
- `parse_status` (`'PARSED' | 'NEEDS_REVIEW' | 'IGNORED' | 'FAILED_REVERSED'`)
- `confidence` (`'high' | 'medium' | 'low'`)
- `linked_entry_ids` (JSON array of `journal_entries.id`)
- `event_timestamp` (TIMESTAMP)

### 3.5 `periods`
- `id`, `user_id`
- `mode` (`'CALENDAR' | 'SALARY_CYCLE'`)
- `label` (e.g., `'2026-12'`)
- `start_date` (DATE), `end_date` (DATE)
- `status` (`'OPEN' | 'LOCKED'`)
- `salary_entry_id` (nullable FK → `journal_entries.id`)

### 3.6 `recurring_income_rules`
- `id`, `user_id`, `account_id` (e.g., `1100 Bank Asia`), `income_account_id` (e.g., `4010 Salary`)
- `label` (`'Salary'`)
- `expected_amount` (`DECIMAL(18,2)` / `Decimal128`, nullable for "largest credit" mode)
- `tolerance_pct` (`DECIMAL(5,2)`, e.g., `15.00`)
- `window_start_day` (TINYINT, e.g., `1`), `window_end_day` (TINYINT, e.g., `15`)
- `detection_mode` (`'LARGEST_CREDIT_IN_WINDOW' | 'AMOUNT_TOLERANCE' | 'BOTH'`)
- `is_active` (boolean)

---

## 4. Seed Chart of Accounts (`is_system` for structural)

| Code | Name | Type | Normal Side | System | Role / Notes |
|---|---|---|---|---|---|
| `1010` | Cash in Hand | `ASSET` | `DEBIT` | Yes | Physical cash wallet |
| `1100` | Bank Asia | `ASSET` | `DEBIT` | No | `meta.role = 'SALARY_ACCOUNT'` |
| `1110` | BRAC Bank | `ASSET` | `DEBIT` | No | Bank account |
| `1200` | bKash Wallet | `ASSET` | `DEBIT` | No | Mobile wallet (`meta.provider = 'bkash'`) |
| `1300` | DPS Savings | `ASSET` | `DEBIT` | No | DPS / term savings asset |
| `1400` | Receivables | `ASSET` | `DEBIT` | Yes | Money owed to user |
| `1900` | Suspense / Unclassified | `ASSET` | `DEBIT` | Yes | Unclassified inflows/outflows awaiting review |
| `2000` | Payables | `LIABILITY` | `CREDIT` | Yes | Money user owes |
| `3000` | Opening Balance Equity | `EQUITY` | `CREDIT` | Yes | Offset for initial opening balances |
| `3900` | Retained Earnings | `EQUITY` | `CREDIT` | Yes | Computed prior-period net income |
| `4010` | Salary | `INCOME` | `CREDIT` | Yes | Primary salary income |
| `4090` | Cashback & Rewards | `INCOME` | `CREDIT` | No | MFS/bank cashback |
| `5100` | Bank Charges | `EXPENSE` | `DEBIT` | No | Transfer & bank service fees |
| `5110` | ATM Fees | `EXPENSE` | `DEBIT` | No | ATM withdrawal charges |
| `5200` | Mobile Recharge | `EXPENSE` | `DEBIT` | No | Telecom/airtime |
| `5300` | Utilities | `EXPENSE` | `DEBIT` | No | Parent for utilities |
| `5310` | Utilities: Internet | `EXPENSE` | `DEBIT` | No | Child of `5300` |
| `5400` | Personal: Dues Paid to Friends/Family | `EXPENSE` | `DEBIT` | No | Third-party transfers / dues |
| `5010–5090` | Budget Categories (`Home`, `Food`, `Transport`, `Education`, `Health`, `Shopping`, `Entertainment`, `Travel`, `Charity/Sadaqah`, `Other`) | `EXPENSE` | `DEBIT` | No | Mapped 1:1 from existing seed categories |

---

## 5. Accounting Rules & Golden Dataset Verification

### 5.1 Opening Balance Derivation (Rule 9)
From the first SMS `balance_after` on each account minus that first transaction's signed effect:
- **Bank Asia** (first event #1: `+51,667.00` credit → `balance_after = 51,702.25`): `51,702.25 - 51,667.00 = 35.25`
- **BRAC Bank** (first event #8: `+8,000.00` credit → `balance_after = 8,018.50`): `8,018.50 - 8,000.00 = 18.50`
- **bKash Wallet** (first event #4: `+2,000.00` deposit → `balance_after = 2,013.23`): `2,013.23 - 2,000.00 = 13.23`
- **Opening Entry (2026-12-08, `source_type = 'SYSTEM'`):**
  - Dr `1100 Bank Asia` `35.25`
  - Dr `1110 BRAC Bank` `18.50`
  - Dr `1200 bKash Wallet` `13.23`
  - Cr `3000 Opening Balance Equity` `66.98`

### 5.2 Transfer Matcher & Rules 1–8
- **Transfer Matcher (`TransferMatcher`):** Pairs an outgoing `ParsedEvent` on own account $A$ and an incoming `ParsedEvent` on own account $B$ with identical `amount`, within `windowHours` (default `24h`), neither already matched. Links both under a shared `transfer_group_id` and posts **one** asset-to-asset entry (`Dr B / Cr A`).
- **Third-Party Transfers (Rule 1):** Outflow to an external account (e.g., `A/C ***8323`) has no matching own-account inflow → classified via counterparty/category (or `1900 Suspense` + Review Queue if unknown). Never treated as an internal transfer.
- **ATM / Counter Withdrawal (Rule 2):** Unmatched Bank Asia `"উত্তোলন হয়েছে"` with ATM/cash pattern (e.g., ৳5,000) → `Dr 1010 Cash in Hand / Cr 1100 Bank Asia`.
- **Small Fixed Fee Pattern (Rule 4):** Unmatched Bank Asia `"উত্তোলন হয়েছে"` of small fee amount (e.g., ৳15) → `Dr 5110 ATM Fees / Cr 1100 Bank Asia`. Combined transfer + fee SMS (`8,000 + 10 charge`) emits transfer (`Dr BRAC 8,000 / Cr Bank Asia 8,000`) + fee (`Dr Bank Charges 10 / Cr Bank Asia 10`).
- **Failed-Then-Reversed (Rule 5):** Stored in `source_events` with `parse_status = 'FAILED_REVERSED'`, zero journal entries.
- **Salary Anchor (Rule 7):** Largest credit into `SALARY_ACCOUNT` or match against `recurring_income_rules` → `Dr 1100 Bank Asia / Cr 4010 Salary`. Unknown credits/debits → `1900 Suspense` + `NEEDS_REVIEW`.

---

## 6. Monthly Control Rules (C1–C5)

Computed by `PeriodControlService` for any period (`CALENDAR` or `SALARY_CYCLE`):
- **C1 (Balance):** `sum(POSTED debits) === sum(POSTED credits)`. Blocking error banner if false.
- **C2 (Salary Anchor):** Identifies anchor salary entry in period (`SALARY_ACCOUNT` largest credit / `recurring_income_rules` match). `WARN` if missing (`salary = 0`).
- **C3 (Funds Conservation):**
  `Sources = Opening Asset Balances + Period Income (Salary + Cashback + Other)`
  `Uses = Period Expenses + Period DPS/Savings Contributions + Closing Cash in Hand + Closing Bank/Wallet Balances + Closing Suspense`
  `assert(Sources === Uses)` (`diff === 0`). Non-zero diff is a blocking defect.
- **C4 (Overdraw Guard):** No `ASSET` account has a negative closing balance (nor negative running balance mid-period, surfaced as a warning/flag).
- **C5 (SMS Reconciliation):** For each account with `source_events` carrying `balance_after`, compare ledger running balance at `event_timestamp` against `balance_after`. Surface exact `drift` per account (`0.00` expected).

---

## 7. Reports & Performance

### 7.1 Reports (100% Derived from `POSTED` `journal_lines`)
All support date-range & account filters, `CALENDAR` vs `SALARY_CYCLE` period mode, EN/BN labels, and CSV/PDF export:
1. **Day Book (Daily Transactions):** Entries grouped by day with daily totals and opening/closing cash + bank position.
2. **General Journal:** Chronological `POSTED` entries with all Dr/Cr lines.
3. **General Ledger:** Per-account opening balance, chronological lines, running balance, and entry drill-down.
4. **Trial Balance:** All accounts with debit/credit totals (`totalDebits === totalCredits`).
5. **Income Statement (P&L):** `INCOME` − `EXPENSE` = `Net Income` (defaults to `CALENDAR`).
6. **Balance Sheet:** As of date: `Assets = Liabilities + (Equity + Current-Period Net Income)` (defaults to `CALENDAR`).
7. **Salary Allocation (Funds Flow):** `Sources` vs `Uses` with `% of Salary` and C1–C5 pass/fail badges (defaults to `SALARY_CYCLE`).
8. **Cash & Bank Summary / Net Worth:** Current derived balances by account + Receivables − Payables.
9. **Cash Flow Statement (Stretch):** Direct method operating/investing/financing cash movements.

### 7.2 Performance at 100k+ Lines
- **Indexes:**
  - `journal_lines`: `(user_id, account_id, entry_date)`, `(entry_id)`
  - `journal_entries`: `(user_id, entry_date, status)`, `UNIQUE(user_id, idempotency_key)`, `(user_id, transfer_group_id)`
  - `source_events`: `UNIQUE(user_id, payload_hash)`
- **Pagination:** Keyset/cursor or `(entry_date, id)` paginated queries on General Journal, Day Book, and General Ledger (`limit <= 100`).
- **Period Rollups:** At 100k lines, `account_balances_cache(user_id, account_id, as_of_date, balance)` or period-opening snapshots avoid scanning from epoch on every Ledger/Balance Sheet call.

---

## 8. Input Ingestion Pipeline (`ParsedEvent`)

Pure parser functions in `server/src/modules/accounting/parsers/` (plus client/mobile OCR bridge feeding the same endpoint):
```ts
export interface ParsedEvent {
  institution: 'BANK_ASIA' | 'BRAC_BANK' | 'BKASH' | 'NAGAD' | 'ROCKET' | 'OTHER';
  accountRef?: string;
  direction: 'CREDIT' | 'DEBIT' | 'REVERSAL';
  amountPaisa: number;
  feePaisa: number;
  balanceAfterPaisa?: number;
  timestamp: Date;
  counterparty?: string;
  reference?: string;
  trxId?: string;
  rawText: string;
}
```
- **Bank Asia (EN + BN `"উত্তোলন হয়েছে"`):** Does NOT infer "cash withdrawal" from `"উত্তোলন হয়েছে"` alone. Emits `DEBIT` with `amountPaisa` + `feePaisa` (e.g., `8000` + `10`). `TransferMatcher` checks if a matching `CREDIT` arrived on bKash/BRAC within the window; otherwise fee heuristics (`15` → ATM Fee) or `Cash in Hand` / `Review Queue` apply.
- **BRAC Bank SMS:** Parses `Credited from OTHER BANK` and `DPS installment` patterns.
- **bKash SMS & Screenshot OCR:** Reuses `normalizeOcrText` from `client/src/features/billScan/receiptParser.ts` for `"মোবাইল রিচার্জ"`, `"সেন্ড মানি"`, `TrxID`, `রেফারেন্স`, and failed/refunded SMS.

---

## 9. Legacy Migration & `ACCOUNTING_V2` Cutover

1. **Dry-Run (`POST /api/v1/accounting/migrate/dry-run`):** Reads legacy `accounts`, `categories`, `entries`, `payables`, `receivables`. Maps accounts/categories, runs `TransferMatcher` on `entries` to collapse double-counted pairs, flags ambiguous entries for `Suspense`, and returns a before/after monthly Income & Expense diff report.
2. **Apply (`POST /api/v1/accounting/migrate/apply`):** Idempotently writes `source_type = 'MIGRATION'` journal entries inside transactions. Never deletes legacy `entries`.
3. **Cutover:** Enable `ACCOUNTING_V2=true` after verifying golden dataset + dry-run diff. Legacy routes remain available until user sign-off.

---

## 10. API Surface (`/api/v1/accounting/*`, gated by `ACCOUNTING_V2`)

- **Accounts:** `GET /accounting/accounts`, `POST /accounting/accounts`, `PATCH /accounting/accounts/:id`, `POST /accounting/accounts/seed`
- **Journal:** `GET /accounting/journal`, `GET /accounting/journal/:id`, `POST /accounting/journal`, `POST /accounting/journal/:id/reverse`
- **Periods & Rules:** `GET /accounting/periods`, `POST /accounting/periods/:id/lock`, `GET /accounting/rules/salary`, `PUT /accounting/rules/salary`
- **Ingestion & Review Queue:** `POST /accounting/ingest/sms`, `POST /accounting/ingest/ocr`, `GET /accounting/review-queue`, `POST /accounting/review-queue/:eventId/classify`
- **Reports & Controls:** `GET /accounting/reports/day-book`, `GET /accounting/reports/ledger/:accountId`, `GET /accounting/reports/trial-balance`, `GET /accounting/reports/income-statement`, `GET /accounting/reports/balance-sheet`, `GET /accounting/reports/salary-allocation`, `GET /accounting/reports/net-worth`, `GET /accounting/controls/:periodId` (C1–C5), plus `?format=csv|pdf`
- **Migration:** `POST /accounting/migrate/dry-run`, `POST /accounting/migrate/apply`

---

## 11. Risks & Mitigations

| Risk | Mitigation |
|---|---|
| MongoDB standalone (non-replica-set) lacks multi-doc transactions | Startup replica-set detection + compensating write fallback (ADR-003). |
| Float precision loss in JS or SQL/Mongo conversion | Strict `Money` integer paisa value object + string-based `DECIMAL(18,2)`/`Decimal128` mappers (ADR-001). |
| Duplicate SMS/screenshot imports | `UNIQUE(user_id, idempotency_key)` and `UNIQUE(user_id, payload_hash)` enforced at DB level. |
| Bank Asia `"উত্তোলন হয়েছে"` misclassified as cash | Defer classification until `TransferMatcher` runs; unmatched non-ATM debits go to `1900 Suspense` + Review Queue. |
| Legacy `entries` & `budgets` regression | Everything gated behind `ACCOUNTING_V2`; legacy endpoints untouched until cutover. |
