# Accounting V2 — Assumptions & Decisions Log

This log tracks every design assumption and architectural decision made during Phase 1–2.

## Confirmed / Adopted Defaults (from Section 8)

- **A1 — Monthly Rule Interpretation (Q1):**
  - Every `POSTED` journal entry has `sum(debit) == sum(credit)`, so the Trial Balance for any period always balances.
  - In the Salary Allocation (Funds Flow) report, `Sources (Opening Balances + Salary + Other Income) == Uses (Expenses + Savings/DPS + Cash in Hand + Closing Bank/Wallets + Suspense)`, with every line also expressed as `% of Salary`.
- **A2 — Default Period Mode (Q2):**
  - `CALENDAR` (1st to end of month) is the default for statutory-style reports (Income Statement / P&L, Balance Sheet, Trial Balance).
  - `SALARY_CYCLE` (salary credit date to the day before the next salary credit) is the default for Salary Allocation (Funds Flow).
  - Every report supports switching between both modes.
- **A3 — bKash Send-Money Fee (Q3):**
  - Default assumed fee is `0` when no fee/charge appears in the SMS or screenshot (e.g., Priyo number / free tier, as in Golden Dataset Entry #12).
  - Whenever an SMS or screenshot explicitly includes a fee/charge, the parser emits `fee > 0` and `PostingService` creates a separate expense line/entry to `5100 Bank Charges` (or `5120 Mobile Wallet Fees`).
- **A4 — Transfer Matching Windows (Q4):**
  - Single configurable default window of `24 hours` (`TRANSFER_MATCH_WINDOW_HOURS=24`), with optional per-channel override (e.g., instant MFS/NPSB vs. BEFTN).
- **A5 — Salary Anchor Edge Cases (Q5):**
  - **No salary credit in period:** `salary = 0`, `% of salary = null/N/A`, Sources fall back to `Opening + Other Income`, and Control Check **C2** emits a `WARN` status (`NO_SALARY_ANCHOR`) without blocking C1/C3/C4/C5.
  - **Multiple large credits in period (e.g., salary + Eid bonus):** **C2** anchors on the single largest credit matching `recurring_income_rules` (or largest credit in `SALARY_ACCOUNT`); additional credits matching the rule or tagged as bonus are recorded under `4010 Salary` or `4015 Bonus & Allowances` and included in `Sources`.
- **A6 — Monetary Representation:**
  - Domain layer uses integer minor units (paisa: `1 BDT = 100 paisa`) inside a `Money` value object.
  - MySQL uses `DECIMAL(18,2)` (converted via exact string/integer arithmetic, never IEEE-754 floats); MongoDB uses `Decimal128`.
- **A7 — Failed-Then-Reversed Transactions:**
  - Stored in `source_events` with `parse_status = 'FAILED_REVERSED'` and **not** posted to `journal_entries` (see ADR-002).
- **A8 — Feature Flag & Legacy Compatibility:**
  - All V2 routes, services, and UI are gated behind `ACCOUNTING_V2` (server env + client feature flag) so legacy `entries` screens continue working until cutover.
- **A9 — Budget Integration:**
  - When `ACCOUNTING_V2=true`, budget actuals are computed from `POSTED` `journal_lines` on `EXPENSE` accounts (and optionally linked `DPS Savings` / `Investment` asset transfers if a budget line is explicitly linked to them), never from legacy `entries`.
