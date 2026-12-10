import { v4 as uuid } from 'uuid';
import { getMySQLPool } from '../../database/mysql/connection';
import { IMcpToken, IMcpTokenCreateInput } from '../../../shared/types';
import { IMcpTokenRepository } from '../../../shared/types/repositories';
import { transformUserData } from '../../../shared/utils/userDataEncryption';

type McpTokenRow = {
  id: string;
  user_id: string;
  name: string;
  token_prefix: string;
  token_hash: string;
  last_used_at: Date | null;
  revoked_at: Date | null;
  created_at: Date;
  updated_at: Date;
};

const toIMcpToken = (source: McpTokenRow): IMcpToken => {
  const row = transformUserData(source.user_id, source, false);
  return {
    _id: row.id,
    userId: row.user_id,
    name: row.name,
    tokenPrefix: row.token_prefix,
    tokenHash: row.token_hash,
    lastUsedAt: row.last_used_at ? new Date(row.last_used_at) : null,
    revokedAt: row.revoked_at ? new Date(row.revoked_at) : null,
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  };
};

export class MySQLMcpTokenRepository implements IMcpTokenRepository {
  private get pool() {
    return getMySQLPool();
  }

  async create(data: IMcpTokenCreateInput): Promise<IMcpToken> {
    const id = uuid();
    const encrypted = transformUserData(data.userId, data, true);
    await this.pool.execute(
      'INSERT INTO mcp_tokens (id, user_id, name, token_prefix, token_hash) VALUES (?, ?, ?, ?, ?)',
      [id, data.userId, encrypted.name, data.tokenPrefix, data.tokenHash],
    );
    const [rows] = await this.pool.execute<any[]>(
      'SELECT id, user_id, name, token_prefix, token_hash, last_used_at, revoked_at, created_at, updated_at FROM mcp_tokens WHERE id = ? LIMIT 1',
      [id],
    );
    return toIMcpToken(rows[0]);
  }

  async findByUser(userId: string): Promise<IMcpToken[]> {
    const [rows] = await this.pool.execute<any[]>(
      'SELECT id, user_id, name, token_prefix, token_hash, last_used_at, revoked_at, created_at, updated_at FROM mcp_tokens WHERE user_id = ? AND revoked_at IS NULL ORDER BY created_at DESC',
      [userId],
    );
    return rows.map(toIMcpToken);
  }

  async findActiveByHash(tokenHash: string): Promise<IMcpToken | null> {
    const [rows] = await this.pool.execute<any[]>(
      'SELECT id, user_id, name, token_prefix, token_hash, last_used_at, revoked_at, created_at, updated_at FROM mcp_tokens WHERE token_hash = ? AND revoked_at IS NULL LIMIT 1',
      [tokenHash],
    );
    return rows[0] ? toIMcpToken(rows[0]) : null;
  }

  async touchLastUsed(id: string): Promise<void> {
    await this.pool.execute(
      'UPDATE mcp_tokens SET last_used_at = CURRENT_TIMESTAMP WHERE id = ?',
      [id],
    );
  }

  async revoke(id: string, userId: string): Promise<boolean> {
    const [result] = await this.pool.execute<any>(
      'UPDATE mcp_tokens SET revoked_at = CURRENT_TIMESTAMP WHERE id = ? AND user_id = ? AND revoked_at IS NULL',
      [id, userId],
    );
    return Number(result.affectedRows ?? 0) > 0;
  }
}
