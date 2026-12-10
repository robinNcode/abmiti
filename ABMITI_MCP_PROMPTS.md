# Abmiti — MCP Server Implementation Prompts

A sequential 6-phase prompt playbook to build the official **Abmiti Model Context Protocol (MCP) Server** in Node.js/TypeScript.

## Architectural Alignment
- **Reuses SOLID Container:** Every MCP tool, resource, and prompt resolves through `server/src/container.ts` rather than querying MySQL or MongoDB directly.
- **Automatic Per-User Decryption:** Because `DATA_ENCRYPTION_KEY` derives encryption keys per user inside the existing repository/service layer, routing MCP requests through your services guarantees decrypted financial context in memory without leaking plaintext into databases or logs.
- **Dual Transport Support:** Supports both **Remote Streamable HTTP** (`/api/v1/mcp` for hosted/remote AI agents) and **Local `stdio`** (`npm run mcp:stdio` for Claude Desktop, Cursor, and Claude Code).

---

## Phase 1: Architecture, SDK Setup & Per-User Authentication

```text
Read AGENTS.md and inspect server/src/container.ts, server/src/app.ts, server/src/routes.ts, and server/src/modules/auth/.

We are building the official Abmiti MCP (Model Context Protocol) Server in Node.js/TypeScript so every user can analyze their expenses, halal budgets, savings, investments, payables/receivables, and bKash/Nagad/bank accounts from their personal AI assistant (Claude Desktop, Cursor, Claude Code, etc.).

Phase 1 Requirements — Architecture & Per-User Auth:
1. Install the official MCP TypeScript SDK (`@modelcontextprotocol/server` and `@modelcontextprotocol/express`, or `@modelcontextprotocol/sdk` matching our Node 20/Zod version) and `zod`.
2. Design a dedicated `server/src/mcp/` module that reuses our existing services and repositories from `server/src/container.ts` — NEVER query MongoDB or MySQL directly from MCP handlers, so that per-user AES-256-GCM decryption (`DATA_ENCRYPTION_KEY`) and repository rules apply automatically.
3. Implement per-user MCP authentication:
   - Add a Personal Access Token (PAT) feature for users (e.g., `abm_pat_...` stored hashed in DB via a new `mcpToken` repository/service supporting both MySQL and MongoDB, plus REST endpoints `POST /api/v1/auth/mcp-tokens`, `GET /api/v1/auth/mcp-tokens`, `DELETE /api/v1/auth/mcp-tokens/:id`).
   - Support two transports:
     a) **Remote Streamable HTTP endpoint** mounted at `/api/v1/mcp` (stateless per the latest MCP Streamable HTTP spec, validating `Origin` headers to prevent DNS rebinding and resolving `Authorization: Bearer <abm_pat_... or JWT>` into `userId`).
     b) **Local `stdio` entrypoint** (`server/src/mcp/stdio.ts` + npm script `mcp:stdio`) that reads `ABMITI_MCP_TOKEN` from environment variables, resolves the authenticated `userId` via the same auth resolver, and logs all diagnostics strictly to `stderr` (`console.error`) so `stdout` stays pure JSON-RPC.
4. Create `server/src/mcp/context.ts` to pass `{ userId, services }` cleanly into every MCP tool, resource, and prompt handler.

Implement Phase 1 cleanly following our SOLID repository pattern for both MySQL (including a new numbered migration in `server/src/infrastructure/database/mysql/migrations/`) and MongoDB.

Phase 2: Read & Financial Analysis Tools (Expenses, Cash Flow, Accounts, Investments)

Inspect `server/src/modules/entry/`, `server/src/modules/summary/`, `server/src/modules/account/`, and `server/src/modules/category/`.

Now implement Phase 2 of the Abmiti MCP Server in `server/src/mcp/tools/analytics.tools.ts`:

Create well-documented, narrowly scoped MCP tools with strict Zod input schemas (`.describe()` on every parameter) that enforce `context.userId` on every query:

1. `get_monthly_overview`
   - Inputs: `month` (1-12), `year` (YYYY).
   - Returns: Total income, total expense, net savings, total investment, total payable (debt owed), total receivable (money owed to user), savings rate %, and a comparison delta against the previous month.
2. `query_transactions`
   - Inputs: `type` (`income | expense | savings | investment | payable | receivable`), `startDate`, `endDate`, `categoryId`, `source` (`bank | bkash | nagad | cash | card | other`), `accountId`, `searchNote` (in-memory filter after per-user decryption), `minAmount`, `maxAmount`, `limit` (default 25, max 100), `page`.
   - Returns: Decrypted entries with resolved category names, account names, payment sources, and summary totals of the matched slice.
3. `analyze_spending_by_category`
   - Inputs: `month`, `year`, `monthsBack` (optional, 1-12 for multi-month trend).
   - Returns: Ranked breakdown of expenses (and optionally investments/savings) by category, % share of total spending, transaction count, and month-over-month anomaly spikes.
4. `get_accounts_and_net_position`
   - Inputs: none.
   - Returns: All active user accounts (`bank`, `mobile` — bKash, Nagad, Rocket) with decrypted names/providers and current balances, plus net liquid cash, total investments, total receivables, total payables, and net worth position.
5. `get_yearly_financial_trend`
   - Inputs: `year`.
   - Returns: Month-by-month income, expense, savings, investment, and cash-flow surplus/deficit across all 12 months of the year.

Ensure all monetary outputs specify BDT (৳) context clearly and return structured JSON text content optimized for LLM reasoning.

Phase 3: Halal Budget Health, Variance & Actionable Write Tools

Inspect `server/src/modules/budget/` and `server/src/modules/entry/` (especially SMS parsing logic).

Implement Phase 3 of the Abmiti MCP Server across `server/src/mcp/tools/budget.tools.ts` and `server/src/mcp/tools/actions.tools.ts`:

Part A — Halal Budget Analysis Tools:
1. `get_budget_health`
   - Inputs: `month`, `year`.
   - Returns: Active monthly budget, total planned income, unallocated %/amount, and every budget line (`Living Cost`, `Investment`, `Wife Expenses`, `Fun`, `Emergency`, `Sadaqah`, or custom lines) with:
     - `allocationMethod` (`percentage` or `fixed`) & planned amount
     - actual spent/allocated amount
     - remaining amount & % used
     - health status matching Abmiti thresholds: `on_track` (<= 80%), `warning` (80–100%), `over_budget` (> 100%).
2. `get_budget_line_transactions`
   - Inputs: `budgetId`, `lineId`.
   - Returns: All decrypted transactions mapped to that budget line's `linkedCategoryIds` plus its informational `subItems`.

Part B — Controlled Write & SMS Parsing Tools:
3. `parse_financial_sms`
   - Inputs: `smsText` (raw bank, bKash, Nagad, or Rocket SMS).
   - Behavior: Calls Abmiti's existing SMS parser service (`parse-sms`) to extract amount, type, source, account match, and suggested category WITHOUT saving yet, returning a structured preview for user confirmation.
4. `create_ledger_entry`
   - Inputs: `type` (`income | expense | savings | investment | payable | receivable`), `amount` (positive number), `categoryId`, `source`, `accountId` (optional), `note`, `date` (ISO string, defaults to today).
   - Behavior: Validates ownership of `categoryId` and `accountId` for `context.userId`, creates the entry via the entry service (encrypting text fields automatically), and updates account balance if applicable. Include clear tool description advising the AI agent to confirm details with the user before calling `create_ledger_entry`.

Register all Phase 2 and Phase 3 tools in `server/src/mcp/server.ts`.

Phase 4: MCP Resources & Pre-Built Financial Advisor Prompts

Inspect `server/src/mcp/server.ts` and our existing categories/budgets models.

Implement Phase 4 of the Abmiti MCP Server — MCP Resources (`server/src/mcp/resources.ts`) and MCP Prompts (`server/src/mcp/prompts.ts`):

1. MCP Resources (user-scoped, read-only context):
   - `abmiti://profile/overview` — User's name, active categories list (with IDs, names, types), and active accounts summary so the AI never has to guess category or account IDs.
   - `abmiti://budget/current` — Current month's active halal budget plan, line allocations, and real-time variance snapshot.
   - `abmiti://ledger/recent` — Last 20 decrypted ledger entries for immediate conversational context.

2. Reusable MCP Prompt Templates (discoverable by MCP clients):
   - `monthly_halal_audit` (args: `month?`, `year?`) — Instructs the AI to pull `get_monthly_overview`, `get_budget_health`, and `analyze_spending_by_category`, then deliver a structured review covering: (a) halal allocation adherence (Living Cost, Investment, Family, Emergency, Sadaqah), (b) categories in Warning (80-100%) or Over Budget (>100%), and (c) 3 concrete adjustments for next month.
   - `investment_and_savings_review` (args: `year?`) — Instructs the AI to analyze `get_yearly_financial_trend`, `get_accounts_and_net_position`, and `investment`/`savings` transactions to evaluate savings rate consistency, idle cash vs. deployed halal investments, and emergency fund runway in months.
   - `debt_and_receivables_tracker` — Instructs the AI to query `payable` and `receivable` entries, summarize who/what the user owes vs. what is owed to them, and propose a repayment/collection priority plan.
   - `log_sms_transactions` (args: `raw_sms_messages`) — Instructs the AI to parse pasted bKash/Nagad/bank SMS messages via `parse_financial_sms`, match against `abmiti://profile/overview` categories/accounts, present a confirmation table, and log approved entries with `create_ledger_entry`.

Phase 5: Client UI for Generating Personal MCP Tokens & Connection Config

Inspect `client/src/pages/` (specifically `Settings.tsx` or `Profile.tsx`), `client/src/api/`, and `client/src/i18n.ts`.

Implement Phase 5 — Frontend Settings UI for Abmiti MCP:
1. Create `client/src/api/mcpTokens.ts` calling `GET /auth/mcp-tokens`, `POST /auth/mcp-tokens`, and `DELETE /auth/mcp-tokens/:id`.
2. Add an "AI Assistant (MCP)" section inside user Settings (with English and Bengali `react-i18next` translations):
   - Let the user create a named Personal Access Token (e.g., "My MacBook Claude"), display the raw token **once** upon creation with a copy button, and list active tokens with created/last-used dates and a Revoke button.
   - Provide copyable, pre-filled connection snippets for:
     - **Remote HTTP MCP** (`[https://robin.adovasoft.com/abmiti/api/v1/mcp](https://robin.adovasoft.com/abmiti/api/v1/mcp)` with `Authorization: Bearer <token>`)
     - **Claude Desktop / Cursor (`mcp.json`)** configuration block.
   - Match Abmiti's existing Tailwind brand palette (`terra`, `sage`, `mustard`, `paper`, `ink`) and responsive layout (375px+ for mobile WebView compatibility).


Phase 6: Security Hardening, Rate Limiting & Integration Tests

Inspect `server/src/mcp/`, `server/src/shared/middleware/` (rate limiter & encryption), and existing tests in `server/`.

Implement Phase 6 — Security Hardening & Verification for the Abmiti MCP Server:
1. **Strict Tenant Isolation Audit:** Verify every single MCP tool and resource handler extracts `userId` exclusively from the validated auth token (never from tool input parameters) and passes `userId` to repository/service calls.
2. **Security & Protocol Compliance:**
   - Ensure `DATA_ENCRYPTION_KEY` decrypts fields only in memory for the authenticated `userId` and never logs raw decrypted notes, SMS text, or PAT tokens in Pino/Winston server logs.
   - Enforce `Origin` header validation and existing per-`userId` 60-second rate limiting on `/api/v1/mcp`.
   - Ensure `create_ledger_entry` rejects negative/zero amounts, invalid dates, or cross-user `categoryId`/`accountId` references.
3. **Automated Tests:** Write integration tests in `server/src/mcp/__tests__/mcp.integration.test.ts` testing:
   - Invalid/revoked token rejection (`401`).
   - Cross-user isolation (User A token cannot access User B entries/budgets).
   - End-to-end tool execution (`get_monthly_overview`, `get_budget_health`, `parse_financial_sms`, `create_ledger_entry`) with encrypted database storage.
4. Update `AGENTS.md` and `README.md` with instructions on running `npm run mcp:stdio`, testing with `npx @modelcontextprotocol/inspector`, and connecting personal AI clients.



