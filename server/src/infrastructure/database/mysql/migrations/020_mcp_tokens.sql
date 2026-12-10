-- migrate:up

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

-- migrate:down
DROP TABLE IF EXISTS mcp_tokens;
