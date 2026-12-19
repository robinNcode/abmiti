-- Abmiti MySQL Schema
-- Run this once when DB_PROVIDER=mysql
-- All tables use CHARACTER SET utf8mb4 so emoji (📦 🏠 ⭐) are stored correctly.

CREATE TABLE IF NOT EXISTS users (
  id         VARCHAR(36)   NOT NULL PRIMARY KEY,
  name       TEXT          NOT NULL,
  email      VARCHAR(255)  NOT NULL,
  password   VARCHAR(255)  NULL,
  budget     DECIMAL(15,2) NOT NULL DEFAULT 0,
  avatar     TEXT          DEFAULT NULL,
  quick_expenses JSON      DEFAULT NULL,
  google_id  VARCHAR(255)  DEFAULT NULL,
  user_type  ENUM('admin','user') NOT NULL DEFAULT 'user',
  created_at TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_users_email (email),
  UNIQUE KEY uq_users_google_id (google_id)
) CHARACTER SET utf8mb4;

CREATE TABLE IF NOT EXISTS contact_messages (id VARCHAR(36) PRIMARY KEY, name VARCHAR(120) NOT NULL, email VARCHAR(255) NOT NULL, message TEXT NOT NULL, is_resolved BOOLEAN NOT NULL DEFAULT FALSE, created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP) CHARACTER SET utf8mb4;
CREATE TABLE IF NOT EXISTS blog_posts (id VARCHAR(36) PRIMARY KEY, title VARCHAR(255) NOT NULL, slug VARCHAR(255) NOT NULL UNIQUE, excerpt TEXT, content LONGTEXT NOT NULL, published BOOLEAN NOT NULL DEFAULT FALSE, created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP) CHARACTER SET utf8mb4;
CREATE TABLE IF NOT EXISTS site_config (config_key VARCHAR(80) PRIMARY KEY, config_value JSON NOT NULL) CHARACTER SET utf8mb4;
CREATE TABLE IF NOT EXISTS notifications (id VARCHAR(36) PRIMARY KEY, title VARCHAR(255) NOT NULL, message TEXT NOT NULL, target_user_id VARCHAR(36) NULL, read_by JSON NOT NULL, cleared_by JSON DEFAULT NULL, created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP, INDEX idx_notification_target (target_user_id)) CHARACTER SET utf8mb4;
CREATE TABLE IF NOT EXISTS payments (id VARCHAR(36) PRIMARY KEY, user_id VARCHAR(36) NOT NULL, transaction_id VARCHAR(80) NOT NULL UNIQUE, amount DECIMAL(12,2) NOT NULL, plan VARCHAR(30) NOT NULL, status VARCHAR(20) NOT NULL, gateway_data JSON NULL, created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP) CHARACTER SET utf8mb4;
CREATE TABLE IF NOT EXISTS subscriptions (id VARCHAR(36) PRIMARY KEY, user_id VARCHAR(36) NOT NULL, transaction_id VARCHAR(80) NOT NULL UNIQUE, plan VARCHAR(30) NOT NULL, starts_at TIMESTAMP NOT NULL, expires_at TIMESTAMP NOT NULL, status VARCHAR(20) NOT NULL, auto_renew BOOLEAN NOT NULL DEFAULT TRUE, cancelled_at TIMESTAMP NULL, created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP) CHARACTER SET utf8mb4;

CREATE TABLE IF NOT EXISTS categories (
  id         VARCHAR(36)  NOT NULL PRIMARY KEY,
  user_id    VARCHAR(36)  NOT NULL,
  name       TEXT         NOT NULL,
  name_lookup_hash CHAR(64) NOT NULL,
  icon       VARCHAR(20)  NOT NULL DEFAULT '📦',
  color      VARCHAR(20)  NOT NULL DEFAULT '#c2552a',
  type       ENUM('income','expense','savings','investment','payable','receivable') NOT NULL,
  is_default TINYINT(1)   NOT NULL DEFAULT 0,
  created_at TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_user_category_hash (user_id, name_lookup_hash, type),
  INDEX idx_cat_user_type (user_id, type),
  CONSTRAINT fk_categories_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) CHARACTER SET utf8mb4;

CREATE TABLE IF NOT EXISTS accounts (
  id             VARCHAR(36)   NOT NULL PRIMARY KEY,
  user_id        VARCHAR(36)   NOT NULL,
  name           TEXT          NOT NULL,
  type           ENUM('bank','mobile') NOT NULL,
  account_number TEXT          DEFAULT NULL,
  bank_name      TEXT          DEFAULT NULL,
  provider       ENUM('bkash','nagad','rocket') DEFAULT NULL,
  balance        DECIMAL(15,2) NOT NULL DEFAULT 0,
  is_active      TINYINT(1)   NOT NULL DEFAULT 1,
  created_at     TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_accounts_user_type     (user_id, type),
  INDEX idx_accounts_user_active   (user_id, is_active),
  CONSTRAINT fk_accounts_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) CHARACTER SET utf8mb4;

CREATE TABLE IF NOT EXISTS entries (
  id              VARCHAR(36)   NOT NULL PRIMARY KEY,
  user_id         VARCHAR(36)   NOT NULL,
  type            ENUM('income','expense','savings','investment','payable','receivable') NOT NULL,
  amount          DECIMAL(15,2) NOT NULL,
  note            TEXT          NOT NULL,
  category_id     VARCHAR(36)   NOT NULL,
  source          ENUM('bank','bkash','nagad','cash','card','other') NOT NULL DEFAULT 'cash',
  account_id      VARCHAR(36)   DEFAULT NULL,
  sector          TEXT          NOT NULL,
  date            DATE          NOT NULL,
  parsed_from_sms TINYINT(1)   NOT NULL DEFAULT 0,
  raw_sms         TEXT          DEFAULT NULL,
  created_at      TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_entries_user_date      (user_id, date DESC),
  INDEX idx_entries_user_type_date (user_id, type, date DESC),
  INDEX idx_entries_user_category  (user_id, category_id),
  CONSTRAINT fk_entries_user     FOREIGN KEY (user_id)     REFERENCES users(id)      ON DELETE CASCADE,
  CONSTRAINT fk_entries_category FOREIGN KEY (category_id) REFERENCES categories(id),
  CONSTRAINT fk_entries_account  FOREIGN KEY (account_id)  REFERENCES accounts(id)   ON DELETE SET NULL
) CHARACTER SET utf8mb4;

CREATE TABLE IF NOT EXISTS budgets (
  id            VARCHAR(36) PRIMARY KEY,
  user_id       VARCHAR(36) NOT NULL,
  month         TINYINT UNSIGNED NOT NULL,
  year          SMALLINT UNSIGNED NOT NULL,
  total_income  DECIMAL(15,2) NOT NULL DEFAULT 0,
  is_template   TINYINT(1) NOT NULL DEFAULT 0,
  template_name TEXT DEFAULT NULL,
  notes         TEXT,
  created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_user_month_year_template (user_id, month, year, is_template),
  CONSTRAINT fk_budgets_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) CHARACTER SET utf8mb4;

CREATE TABLE IF NOT EXISTS budget_lines (
  id                VARCHAR(36) PRIMARY KEY,
  budget_id         VARCHAR(36) NOT NULL,
  name              TEXT         NOT NULL,
  icon              VARCHAR(20) DEFAULT '📦',
  color             VARCHAR(7) DEFAULT '#4A7C59',
  allocation_method ENUM('percentage','fixed') NOT NULL,
  allocation_value  DECIMAL(10,4) NOT NULL,
  sort_order        SMALLINT DEFAULT 0,
  is_active         TINYINT(1) DEFAULT 1,
  note              TEXT,
  INDEX idx_budget_lines_budget (budget_id),
  CONSTRAINT fk_budget_lines_budget FOREIGN KEY (budget_id) REFERENCES budgets(id) ON DELETE CASCADE
) CHARACTER SET utf8mb4;

CREATE TABLE IF NOT EXISTS budget_line_categories (
  budget_line_id VARCHAR(36) NOT NULL,
  budget_id      VARCHAR(36) NOT NULL,
  category_id    VARCHAR(36) NOT NULL,
  PRIMARY KEY (budget_line_id, category_id),
  UNIQUE KEY uq_budget_line_categories_budget_category (budget_id, category_id),
  CONSTRAINT fk_budget_line_categories_line FOREIGN KEY (budget_line_id) REFERENCES budget_lines(id) ON DELETE CASCADE,
  CONSTRAINT fk_budget_line_categories_budget FOREIGN KEY (budget_id) REFERENCES budgets(id) ON DELETE CASCADE,
  CONSTRAINT fk_budget_line_categories_category FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE CASCADE
) CHARACTER SET utf8mb4;

CREATE TABLE IF NOT EXISTS budget_sub_items (
  id              VARCHAR(36) PRIMARY KEY,
  budget_line_id  VARCHAR(36) NOT NULL,
  name            TEXT         NOT NULL,
  expected_amount DECIMAL(15,2) NOT NULL,
  note            TEXT,
  CONSTRAINT fk_budget_sub_items_line FOREIGN KEY (budget_line_id) REFERENCES budget_lines(id) ON DELETE CASCADE
) CHARACTER SET utf8mb4;

CREATE TABLE IF NOT EXISTS mcp_tokens (
  id           VARCHAR(36)  NOT NULL PRIMARY KEY,
  user_id      VARCHAR(36)  NOT NULL,
  name         TEXT         NOT NULL,
  token_prefix VARCHAR(24)  NOT NULL,
  token_hash   CHAR(64)     NOT NULL,
  last_used_at TIMESTAMP    NULL DEFAULT NULL,
  revoked_at   TIMESTAMP    NULL DEFAULT NULL,
  created_at   TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at   TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_mcp_tokens_hash (token_hash),
  INDEX idx_mcp_tokens_user (user_id, revoked_at),
  CONSTRAINT fk_mcp_tokens_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) CHARACTER SET utf8mb4;


-- Accounting V2 (Double-Entry Ledger)
CREATE TABLE IF NOT EXISTS ledger_accounts (
  id          VARCHAR(36)  NOT NULL PRIMARY KEY,
  user_id     VARCHAR(36)  NOT NULL,
  code        VARCHAR(20)  NOT NULL,
  name        TEXT         NOT NULL,
  type        ENUM('ASSET','LIABILITY','EQUITY','INCOME','EXPENSE') NOT NULL,
  parent_id   VARCHAR(36)  NULL,
  normal_side ENUM('DEBIT','CREDIT') NOT NULL,
  is_system   TINYINT(1)   NOT NULL DEFAULT 0,
  is_active   TINYINT(1)   NOT NULL DEFAULT 1,
  currency    VARCHAR(10)  NOT NULL DEFAULT 'BDT',
  meta        JSON         NULL,
  created_at  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_ledger_accounts_user_code (user_id, code),
  INDEX idx_ledger_accounts_user_type (user_id, type, is_active),
  CONSTRAINT fk_ledger_accounts_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) CHARACTER SET utf8mb4;

CREATE TABLE IF NOT EXISTS source_events (
  id               VARCHAR(36)  NOT NULL PRIMARY KEY,
  user_id          VARCHAR(36)  NOT NULL,
  channel          ENUM('SMS','SCREENSHOT','IMPORT') NOT NULL,
  sender           VARCHAR(120) NOT NULL,
  raw_payload      TEXT         NOT NULL,
  payload_hash     CHAR(64)     NOT NULL,
  parsed_json      JSON         NULL,
  parse_status     ENUM('PARSED','NEEDS_REVIEW','IGNORED','FAILED_REVERSED') NOT NULL,
  confidence       ENUM('high','medium','low') NOT NULL DEFAULT 'medium',
  linked_entry_ids JSON         NOT NULL,
  event_timestamp  TIMESTAMP    NOT NULL,
  created_at       TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_source_events_user_hash (user_id, payload_hash),
  INDEX idx_source_events_user_status (user_id, parse_status),
  INDEX idx_source_events_user_time (user_id, event_timestamp),
  CONSTRAINT fk_source_events_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) CHARACTER SET utf8mb4;

CREATE TABLE IF NOT EXISTS periods (
  id              VARCHAR(36) NOT NULL PRIMARY KEY,
  user_id         VARCHAR(36) NOT NULL,
  mode            ENUM('CALENDAR','SALARY_CYCLE') NOT NULL,
  label           VARCHAR(40) NOT NULL,
  start_date      DATE        NOT NULL,
  end_date        DATE        NOT NULL,
  status          ENUM('OPEN','LOCKED') NOT NULL DEFAULT 'OPEN',
  salary_entry_id VARCHAR(36) NULL,
  created_at      TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_periods_user_mode_label (user_id, mode, label),
  INDEX idx_periods_user_dates (user_id, mode, start_date, end_date),
  CONSTRAINT fk_periods_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) CHARACTER SET utf8mb4;

CREATE TABLE IF NOT EXISTS journal_entries (
  id                VARCHAR(36)  NOT NULL PRIMARY KEY,
  user_id           VARCHAR(36)  NOT NULL,
  entry_date        DATE         NOT NULL,
  posted_at         TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  description       TEXT         NOT NULL,
  status            ENUM('POSTED','VOID') NOT NULL DEFAULT 'POSTED',
  source_type       ENUM('MANUAL','SMS','SCREENSHOT','IMPORT','MIGRATION','SYSTEM') NOT NULL,
  source_event_id   VARCHAR(36)  NULL,
  reverses_entry_id VARCHAR(36)  NULL,
  transfer_group_id VARCHAR(36)  NULL,
  idempotency_key   VARCHAR(128) NOT NULL,
  period_id         VARCHAR(36)  NULL,
  created_by        VARCHAR(36)  NOT NULL,
  UNIQUE KEY uq_journal_entries_user_idem (user_id, idempotency_key),
  INDEX idx_journal_entries_date_status (user_id, entry_date, status),
  INDEX idx_journal_entries_transfer_grp (user_id, transfer_group_id),
  INDEX idx_journal_entries_reverses (user_id, reverses_entry_id),
  CONSTRAINT fk_journal_entries_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) CHARACTER SET utf8mb4;

CREATE TABLE IF NOT EXISTS journal_lines (
  id          VARCHAR(36)   NOT NULL PRIMARY KEY,
  entry_id    VARCHAR(36)   NOT NULL,
  user_id     VARCHAR(36)   NOT NULL,
  account_id  VARCHAR(36)   NOT NULL,
  entry_date  DATE          NOT NULL,
  debit       DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  credit      DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  memo        TEXT          NOT NULL,
  INDEX idx_journal_lines_account_date (user_id, account_id, entry_date),
  INDEX idx_journal_lines_entry (entry_id),
  CONSTRAINT chk_journal_lines_one_side CHECK ((debit > 0 AND credit = 0) OR (credit > 0 AND debit = 0)),
  CONSTRAINT fk_journal_lines_entry FOREIGN KEY (entry_id) REFERENCES journal_entries(id) ON DELETE RESTRICT,
  CONSTRAINT fk_journal_lines_account FOREIGN KEY (account_id) REFERENCES ledger_accounts(id) ON DELETE RESTRICT
) CHARACTER SET utf8mb4;

CREATE TABLE IF NOT EXISTS recurring_income_rules (
  id                VARCHAR(36)   NOT NULL PRIMARY KEY,
  user_id           VARCHAR(36)   NOT NULL,
  account_id        VARCHAR(36)   NOT NULL,
  income_account_id VARCHAR(36)   NOT NULL,
  label             VARCHAR(80)   NOT NULL,
  expected_amount   DECIMAL(18,2) NULL,
  tolerance_pct     DECIMAL(5,2)  NOT NULL DEFAULT 15.00,
  window_start_day  TINYINT       NOT NULL DEFAULT 1,
  window_end_day    TINYINT       NOT NULL DEFAULT 15,
  detection_mode    ENUM('LARGEST_CREDIT_IN_WINDOW','AMOUNT_TOLERANCE','BOTH') NOT NULL DEFAULT 'LARGEST_CREDIT_IN_WINDOW',
  is_active         TINYINT(1)    NOT NULL DEFAULT 1,
  created_at        TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at        TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_recurring_income_user (user_id, is_active),
  CONSTRAINT fk_recurring_income_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) CHARACTER SET utf8mb4;
