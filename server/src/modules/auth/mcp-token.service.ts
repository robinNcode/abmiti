import { createHash, randomBytes } from 'crypto';
import { container } from '../../container';
import { IMcpToken } from '../../shared/types';
import { NotFoundError } from '../../shared/utils/errors';

export const MCP_PAT_PREFIX = 'abm_pat_';

export function hashMcpToken(rawToken: string): string {
  return createHash('sha256').update(rawToken, 'utf8').digest('hex');
}

export interface CreatedMcpTokenView {
  _id: string;
  name: string;
  tokenPrefix: string;
  token: string;
  createdAt: Date;
}

export interface McpTokenListItem {
  _id: string;
  name: string;
  tokenPrefix: string;
  lastUsedAt: Date | null;
  createdAt: Date;
}

const toListItem = (t: IMcpToken): McpTokenListItem => ({
  _id: t._id,
  name: t.name,
  tokenPrefix: t.tokenPrefix,
  lastUsedAt: t.lastUsedAt ?? null,
  createdAt: t.createdAt,
});

export const mcpTokenService = {
  async create(userId: string, name: string): Promise<CreatedMcpTokenView> {
    const secret = randomBytes(32).toString('base64url');
    const rawToken = `${MCP_PAT_PREFIX}${secret}`;
    const tokenPrefix = rawToken.slice(0, 14);
    const tokenHash = hashMcpToken(rawToken);

    const created = await container.mcpTokenRepo.create({
      userId,
      name: name.trim(),
      tokenPrefix,
      tokenHash,
    });

    return {
      _id: created._id,
      name: created.name,
      tokenPrefix: created.tokenPrefix,
      token: rawToken,
      createdAt: created.createdAt,
    };
  },

  async list(userId: string): Promise<McpTokenListItem[]> {
    const tokens = await container.mcpTokenRepo.findByUser(userId);
    return tokens.map(toListItem);
  },

  async revoke(userId: string, tokenId: string): Promise<void> {
    const revoked = await container.mcpTokenRepo.revoke(tokenId, userId);
    if (!revoked) {
      throw new NotFoundError('MCP token');
    }
  },
};
