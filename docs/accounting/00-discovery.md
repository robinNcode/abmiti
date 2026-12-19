# Phase 1: Discovery — Abmiti Accounting & Ledger Audit

**Date:** 2026-12-13  
**Scope:** Read-only audit of `server/`, `client/`, and `mobile/` to document the current single-entry transaction model, balance/total calculations, concrete double-counting & accounting bugs, account/category modeling, and a migration mapping proposal.

---

## 1. Current Transaction & Account Schema

### 1.1 `entries` (Single-Entry Transactions)
Defined in `server/src/shared/types/index.ts:4-5,56-73`, `server/src/modules/entry/entry.model.ts:4-21`, and `server/src/infrastructure/database/mysql/schema.sql:60-81`:
- **Entry types (`EntryType`)**: `'income' | 'expense' | 'savings' | 'payable' | 'receivable' | 'investment'`
- **Payment sources (`PaymentSource`)**: `'bank' | 'bkash' | 'nagad' | 'cash' | 'card' | 'other'`
- **Fields**: `id`/`_id`, `user`/`user_id`, `type`, `amount` (`Number` in Mongo, `DECIMAL(15,2)` in MySQL), `note`, `category`/`category_id`, `source`, `account`/`account_id` (nullable FK to `accounts`), `payable`/`payable_id` (nullable), `receivable`/`receivable_id` (nullable), `sector`, `date`, `parsedFromSms`, `rawSms`, `createdAt`, `updatedAt`.
- **No double-entry primitives**: No debit/credit lines, no `fromAccountId`/`toAccountId`, no `transfer_group_id`, no `idempotency_key`, no `status` (`POSTED`/`VOID`), no immutability (entries are freely updated via `PATCH /entries/:id` and hard-deleted via `DELETE /entries/:id`).

### 1.2 `accounts` (Bank & Mobile Wallets)
Defined in `server/src/modules/account/account.model.ts:4-16` and `server/src/infrastructure/database/mysql/schema.sql:43-58`:
- **Fields**: `id`, `user_id`, `name`, `type` (`'bank' | 'mobile'`), `accountNumber`, `bankName`, `provider` (`'bkash' | 'nagad' | 'rocket'`), `balance` (`DECIMAL(15,2)` / `Number`), `isActive`.
- **Missing**: No `Cash in Hand` account, no `DPS Savings` or `Suspense` account, no `LIABILITY`/`EQUITY`/`INCOME`/`EXPENSE` account types, no account hierarchy (`parent_id`), no `normal_side`.
- **Disconnected from `entries`**: `entryService.create` (`server/src/modules/entry/entry.service.ts:38-64`), `update` (`66-97`), and `remove` (`99-102`) **never** update `accounts.balance`. Only `payableService` (`server/src/modules/payable/payable.service.ts:41-43,119-123,138-140`) and `receivableService` (`server/src/modules/receivable/receivable.service.ts:80-82,141-145`) call `accountRepo.updateBalance`.

### 1.3 `categories`
Defined in `server/src/modules/category/category.model.ts:4-15` and `server/src/infrastructure/database/mysql/schema.sql:28-41`:
- Scoped per user (`user_id`), with `name`, `nameLookupHash`, `icon`, `color`, `type` (`EntryType`), `isDefault`.
- Seeded in `entryService.seedUserDefaults` (`server/src/modules/entry/entry.service.ts:108-137`) with 25 default categories across `income`, `expense`, `savings`, `payable`, `receivable`.

### 1.4 `budgets`
Defined in `server/src/modules/budget/budget.model.ts` and `server/src/infrastructure/database/mysql/schema.sql:83-131`:
- One non-template budget per user per `(month, year)` (`uq_user_month_year_template`).
- `budget_lines` link to `categories` via `budget_line_categories` (a category can belong to at most one line per budget).
- `budget_sub_items` are informational/matching hints (`note` matching in `budget-math.ts:62-107`) and do not directly store actuals.

### 1.5 Mobile & Ingestion Touchpoints
- **Flutter WebView Shell** (`mobile/lib/features/webview/webview_screen.dart:95-103,261-288`): Hosts the React SPA (`/abmiti/`) with `AbmitiNative` and `AbmitiBridge` JS channels and `PopScope` back-navigation handling.
- **SMS Parser** (`server/src/shared/utils/smsParser.ts:5-144`): Regex parsers for `BankCreditParser` (English `"Credited"` only), `BkashParser` (English `"received`/`cash in"` only), `NagadParser`, and `GenericAmountParser`. Does not handle Bengali SMS (e.g., Bank Asia `"উত্তোলন হয়েছে"`), debit/transfer/ATM/fee splits, `balance_after`, `trx_id` deduplication, or failed/reversed SMS.
- **On-device Receipt OCR** (`client/src/features/billScan/receiptParser.ts:78-160` & `mobile/lib/features/bill_scan/`): Normalizes Bengali/English OCR text and extracts amount, date, merchant, and payment source.

---

## 2. Every Place Balances & Totals Are Computed

| Location | File & Lines | What It Computes |
|---|---|---|
| Monthly & Yearly Summary | `server/src/modules/summary/summary.service.ts:58-93,140-170` | Aggregates `entries` by `type`. Computes `expense = expense + investment`, `savings = income - expense`. |
| Yearly Trend | `server/src/modules/summary/summary.service.ts:116-138` | Monthly buckets from `entries`: adds both `expense` and `investment` into `expense`, then `savings = income - expense`. |
| Account Summaries | `server/src/modules/summary/summary.service.ts:172-185` | Queries `entries WHERE type = 'savings'` grouped by `account_id` (`summary.mongo.repo.ts:52-66`, `summary.mysql.repo.ts:58-89`). |
| Category Breakdown & Report | `server/src/infrastructure/repositories/mongodb/summary.mongo.repo.ts:23-38,68-114` & `mysql/summary.mysql.repo.ts:22-42,91-158` | Sums `entries.amount` grouped by `category_id`. |
| Transaction Statement | `server/src/infrastructure/repositories/mongodb/summary.mongo.repo.ts:116-181` & `mysql/summary.mysql.repo.ts:160-229` | Computes sequential `runningBalance` across all filtered entries: adds `income` and `receivable`, subtracts all other types (`expense`, `investment`, `savings`, `payable`). |
| Budget Analysis | `server/src/modules/budget/budget-math.ts:168-200` | Sums `entries` where `type` is `'expense'`, `'savings'`, or `'investment'` as `totalSpent` / `spent`. |
| Net Position | `server/src/infrastructure/repositories/mysql/payable.mysql.repo.ts:119-137` & `mongodb/payable.mongo.repo.ts:94-114` | `liquid = SUM(accounts.balance)`, `receivableOpen = SUM(entries WHERE type='receivable')`, `payableOpen = SUM(payables.principal - paid_amount)`, `netPosition = liquid + receivableOpen - payableOpen`. |
| Client Dashboard & Analytics | `client/src/pages/DashboardPage.tsx:54-125`, `client/src/pages/AnalyticsPage.tsx:79-123` | Renders `summary.income`, `summary.expense`, `summary.investment`, `summary.savings`, and `netPos`. |
| Client Investments Page | `client/src/pages/InvestmentsPage.tsx:20` | Client-side `entries.reduce((sum, e) => sum + e.amount, 0)` on `type='investment'`. |
| Client Statement CSV | `client/src/pages/TransactionStatementPage.tsx:86-94` | Maps `expense`/`investment`/`savings`/`payable` to `Dr` and `income`/`receivable` to `Cr`. |

---

## 3. Concrete Double-Counting & Accounting Bugs (with Reproductions)

### Bug 1: Bank-to-Bank / Bank-to-bKash Transfers Double-Count Income & Expense
- **References**:
  - `server/src/shared/types/index.ts:4` (`EntryType` has no `transfer` type)
  - `server/src/modules/entry/entry.service.ts:38-64` (`create` records a single-sided entry)
  - `server/src/modules/summary/summary.service.ts:70-73`
- **Mechanism**: Because there is no transfer primitive, transferring ৳2,000 from Bank Asia to bKash must either be ignored or logged as an `expense` (Bank Asia) and an `income` (bKash).
- **Reproduction**:
  1. Receive ৳51,667 salary (`type: 'income'`).
  2. Transfer ৳2,000 from Bank Asia to bKash (`type: 'expense'`, ৳2,000) and record bKash deposit (`type: 'income'`, ৳2,000).
  3. `GET /api/v1/summary/monthly` reports `income = 53,667` (inflated by ৳2,000) and `expense = 2,000` (inflated by ৳2,000) when net income and expense should be ৳51,667 and ৳0.

### Bug 2: ATM Cash Withdrawal + Subsequent Cash Spend Double-Counts Expense
- **References**:
  - `server/src/modules/entry/entry.service.ts:38-64`
  - `server/src/modules/summary/summary.service.ts:71`
  - `server/src/infrastructure/repositories/mysql/summary.mysql.repo.ts:206-210`
- **Mechanism**: Withdrawing ৳5,000 from Bank Asia ATM has no `Cash in Hand` asset account to debit. Users log the ATM SMS as `expense` (৳5,000), and when they spend ৳500 cash on groceries, they log another `expense` (৳500).
- **Reproduction**:
  1. Log ATM withdrawal of ৳5,000 as `type: 'expense'`.
  2. Log ৳500 cash grocery purchase as `type: 'expense'`.
  3. Monthly summary reports `expense = 5,500` instead of `500`, and `Cash in Hand` (৳4,500) is invisible.

### Bug 3: Investments Are Counted as Expenses in Summary & Budget
- **References**:
  - `server/src/modules/summary/summary.service.ts:71` (`const expense = (expenseRow?.total ?? 0) + (investmentRow?.total ?? 0);`)
  - `server/src/modules/summary/summary.service.ts:130-131` (yearlyTrend adds `investment` to `expense`)
  - `server/src/modules/summary/summary.service.ts:154` (yearly summary adds `investment` to `expense`)
  - `server/src/modules/budget/budget-math.ts:188-190` (counts `expense`, `savings`, and `investment` as `totalSpent`)
- **Mechanism**: Asset acquisition (`investment`) and savings transfers (`savings`, e.g., DPS ৳5,000) are treated as P&L expenses/outflows, reducing `savings = income - expense` and inflating `expense`.
- **Reproduction**:
  1. Log ৳51,667 `income` and ৳5,000 `investment` (or DPS).
  2. `summaryService.monthly` returns `expense: 5000`, `investment: 5000`, `savings: 46667`, double-counting the ৳5,000 in both `expense` and `investment` cards on `DashboardPage.tsx:108-117`.

### Bug 4: `getNetPosition` Reads Legacy `entries` for Receivables Instead of `receivables` Table
- **References**:
  - `server/src/infrastructure/repositories/mysql/payable.mysql.repo.ts:124-127`
  - `server/src/infrastructure/repositories/mongodb/payable.mongo.repo.ts:101-104`
- **Mechanism**: While `payables` queries `payables WHERE status = 'open'` (`principal - paid_amount`), `receivableOpen` queries `entries WHERE type = 'receivable'`, ignoring the `receivables` table/collection (`017_receivables.sql`) and any collections recorded against it.

### Bug 5: `accounts.balance` Drifts from `entries` & `savings` Entries Are Ignored in Savings Metric
- **References**:
  - `server/src/modules/entry/entry.service.ts:38-64` (does not update `accounts.balance`)
  - `server/src/modules/summary/summary.service.ts:73` (`const savings = income - expense;` ignores `savingsRow`)
  - `server/src/infrastructure/repositories/mysql/summary.mysql.repo.ts:58-89` (`getAccountSummaries` only sums `type = 'savings'`)
- **Mechanism**: Creating an `income` or `expense` entry with `accountId` never updates `accounts.balance`, so `Net Position` (`liquid`) is stale unless manually edited. Meanwhile, `savings` entries are excluded from `summary.savings` and `getTransactionStatement` subtracts `savings` from `runningBalance` (`summary.mysql.repo.ts:206-210`).

---

## 4. How Accounts, Wallets, and Categories Are Modelled Today

- **Accounts (`accounts`)**: Represent only user-created `'bank'` or `'mobile'` (`bkash`, `nagad`, `rocket`) containers with a mutable `balance` column. There is no `Cash in Hand` account, no `DPS Savings` asset account, and no chart-of-accounts structure.
- **Categories (`categories`)**: Flat per-user list partitioned by `EntryType` (`income`, `expense`, `savings`, `investment`, `payable`, `receivable`). Default seed (`entryService.seedUserDefaults`, `server/src/modules/entry/entry.service.ts:109-135`):
  - **Income (5)**: `Salary`, `Freelance`, `Business`, `Gift`, `Other`
  - **Expense (11)**: `Home`, `Food`, `Transport`, `Utility`, `Education`, `Health`, `Shopping`, `Entertainment`, `Travel`, `Loan`, `Other`
  - **Savings (3)**: `Bank Savings`, `Mobile Savings`, `Other Savings`
  - **Payable (3)**: `Loan Payable`, `Bill Payable`, `Other Payable`
  - **Receivable (3)**: `Loan Receivable`, `Payment Receivable`, `Other Receivable`
- **System-created categories**: `Payable Settlement` (`expense`, `payable.service.ts:9`), `Receivable Collection` (`income`, `receivable.service.ts:8`).

---

## 5. Mapping Proposal: Existing Categories → Chart of Accounts (V2)

| Legacy Category (`type`) | Proposed V2 Account | Account Type | Code | Notes |
|---|---|---|---|---|
| `Salary` (`income`) | **Salary** | `INCOME` | `4010` | System/anchor income account |
| `Freelance` (`income`) | **Freelance Income** | `INCOME` | `4020` | |
| `Business` (`income`) | **Business Income** | `INCOME` | `4030` | |
| `Gift` (`income`) | **Gifts & Grants** | `INCOME` | `4040` | |
| `Other` (`income`) | **Other Income** | `INCOME` | `4080` | Also `Cashback & Rewards` (`4090`) |
| `Home` (`expense`) | **Living: Home & Rent** | `EXPENSE` | `5010` | |
| `Food` (`expense`) | **Food & Groceries** | `EXPENSE` | `5020` | |
| `Transport` (`expense`) | **Transport** | `EXPENSE` | `5030` | |
| `Utility` (`expense`) | **Utilities** (parent) | `EXPENSE` | `5300` | Sub-account `5310 Utilities: Internet` |
| `Education` (`expense`) | **Education** | `EXPENSE` | `5040` | |
| `Health` (`expense`) | **Healthcare** | `EXPENSE` | `5050` | |
| `Shopping` (`expense`) | **Shopping & Personal** | `EXPENSE` | `5060` | |
| `Entertainment` (`expense`) | **Entertainment** | `EXPENSE` | `5070` | |
| `Travel` (`expense`) | **Travel** | `EXPENSE` | `5080` | |
| `Loan` (`expense`) | **Loan Repayment / Dues** | `EXPENSE` / `LIABILITY` | `5400` / `2010` | Mapped to `5400 Personal: Dues Paid` or Liability settlement if linked to a `Payable` |
| `Other` (`expense`) | **Miscellaneous Expense** | `EXPENSE` | `5900` | Plus `5100 Bank Charges`, `5110 ATM Fees`, `5200 Mobile Recharge` |
| `Bank Savings` / `Mobile Savings` / `Other Savings` (`savings`) | **DPS Savings** / **Savings Accounts** | `ASSET` | `1300` | Asset-to-asset transfer (not expense) |
| `Payable Settlement` / `Loan Payable` / `Bill Payable` | **Payables** | `LIABILITY` | `2000` | |
| `Receivable Collection` / `Loan Receivable` | **Receivables** | `ASSET` | `1400` | |
| *(New structural)* | **Cash in Hand** | `ASSET` | `1010` | `is_system = true` |
| *(New structural)* | **Bank Asia**, **BRAC Bank**, **bKash Wallet** | `ASSET` | `1100`, `1110`, `1200` | Migrated from user's `accounts` |
| *(New structural)* | **Suspense / Unclassified** | `ASSET` | `1900` | `is_system = true` |
| *(New structural)* | **Opening Balance Equity**, **Retained Earnings** | `EQUITY` | `3000`, `3900` | `is_system = true` |

*(Custom user-created categories not in the default list will be auto-provisioned as `INCOME` or `EXPENSE` accounts under codes `4500+` / `5500+` during migration.)*
