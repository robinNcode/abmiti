SET @has_auto_renew = (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='subscriptions' AND column_name='auto_renew');
SET @auto_renew_sql = IF(@has_auto_renew=0, 'ALTER TABLE subscriptions ADD COLUMN auto_renew BOOLEAN NOT NULL DEFAULT TRUE', 'SELECT 1');
PREPARE stmt_auto_renew FROM @auto_renew_sql;
EXECUTE stmt_auto_renew;
DEALLOCATE PREPARE stmt_auto_renew;

SET @has_cancelled_at = (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='subscriptions' AND column_name='cancelled_at');
SET @cancelled_at_sql = IF(@has_cancelled_at=0, 'ALTER TABLE subscriptions ADD COLUMN cancelled_at DATETIME NULL', 'SELECT 1');
PREPARE stmt_cancelled_at FROM @cancelled_at_sql;
EXECUTE stmt_cancelled_at;
DEALLOCATE PREPARE stmt_cancelled_at;
