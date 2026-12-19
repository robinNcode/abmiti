# ADR-001: Integer Paisa Domain Model with DECIMAL(18,2) / Decimal128 Storage

- **Status:** Accepted
- **Context:** JavaScript `number` (IEEE-754 float) introduces rounding drift (e.g., `0.1 + 0.2 = 0.30000000000000004`), which breaks strict `sum(debit) == sum(credit)` and `Sources == Uses` conservation checks.
- **Decision:** All domain calculations use a `Money` value object backed by `bigint` or safe integer paisa (`1 BDT = 100 paisa`). MySQL stores `DECIMAL(18,2)`; MongoDB stores `mongoose.Types.Decimal128`. Repository mappers convert between storage strings (`"51667.00"`) and integer paisa without ever passing through `parseFloat` arithmetic.
- **Consequences:** Zero floating-point drift across all ledger invariants, Trial Balance, and C1–C5 checks.
