# ADR-003: MongoDB Transaction Fallback When Not Running a Replica Set

- **Status:** Accepted
- **Context:** Double-entry posting requires atomic writes across `journal_entries`, `journal_lines`, and `source_events`. MySQL provides native ACID transactions (`connection.beginTransaction()`), whereas MongoDB multi-document transactions require a replica set (`rs0`). Local dev or single-node Mongo deployments may not have a replica set enabled.
- **Decision:**
  - MySQL: Always use `pool.getConnection()` + `beginTransaction()` / `commit()` / `rollback()`.
  - MongoDB: Detect replica-set capability once at startup (`hello` / `isMaster` check). If replica set is available, wrap posting in `session.withTransaction(...)`. If standalone MongoDB, use a two-phase compensating-write pattern: insert `journal_entries` with `status = 'PENDING'` (or `POSTED` only after lines succeed), insert `journal_lines` (or embed lines in the `journal_entries` document? **No** — keep `journal_lines` as a collection for uniform indexing/querying, and on line-insert failure, delete the `PENDING` header and throw; only `POSTED` entries are ever visible to queries).
- **Consequences:** Identical repository contract on both providers, safe atomicity on MySQL & Mongo replica sets, and documented graceful degradation on standalone Mongo dev instances.
