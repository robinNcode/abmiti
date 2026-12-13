-- migrate:up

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

-- migrate:down
DROP TABLE IF EXISTS recurring_income_rules;
DROP TABLE IF EXISTS journal_lines;
DROP TABLE IF EXISTS journal_entries;
DROP TABLE IF EXISTS periods;
DROP TABLE IF EXISTS source_events;
DROP TABLE IF EXISTS ledger_accounts;
