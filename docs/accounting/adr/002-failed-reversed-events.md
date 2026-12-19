# ADR-002: Do Not Post Failed-Then-Reversed Source Events to the Journal

- **Status:** Accepted
- **Context:** Payment rails (e.g., bKash mobile recharge failure + instant auto-refund, Golden Dataset Entry #5) emit a failed/reversed SMS with a `TrxID` and zero net balance change.
- **Decision:** Record the raw payload in `source_events` with `parse_status = 'FAILED_REVERSED'` and `linked_entry_ids = []`. Do **not** create a `POSTED` + `VOID` pair in `journal_entries`.
- **Justification:**
  1. Keeps `General Journal`, `General Ledger`, `Day Book`, and `Trial Balance` free of synthetic zero-effect noise.
  2. Preserves full auditability and idempotency in `source_events` (re-importing the same `TrxID` is a no-op).
  3. Avoids inflating transaction counts or confusing reconciliation (`C5`) when the SMS itself confirms no net balance change occurred.
- **Consequences:** If a failure and refund arrive as *two separate* SMS messages hours apart where the first was already posted, the second SMS triggers a standard reversing entry (`reverses_entry_id`) via `PostingService.reverse()`.
