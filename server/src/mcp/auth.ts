import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { container } from '../container';
import { JwtPayload } from '../shared/types';
import { UnauthorizedError } from '../shared/utils/errors';
import { hashMcpToken, MCP_PAT_PREFIX } from '../modules/auth/mcp-token.service';

export function extractBearerToken(authHeader?: string): string | null {
  if (!authHeader) return null;
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

/**
 * Resolves either an Abmiti Personal Access Token (`abm_pat_...`)
 * or a standard Abmiti access JWT into a verified `userId`.
 */
export async function resolveMcpUserId(rawToken: string): Promise<string> {
  const token = rawToken.trim();
  if (!token) {
    throw new UnauthorizedError('Missing authentication token');
  }

  if (token.startsWith(MCP_PAT_PREFIX)) {
    const tokenHash = hashMcpToken(token);
    const pat = await container.mcpTokenRepo.findActiveByHash(tokenHash);
    if (!pat) {
      throw new UnauthorizedError('Invalid or revoked MCP token');
    }

    const user = await container.userRepo.findById(pat.userId);
    if (!user) {
      throw new UnauthorizedError('User not found');
    }

    // Update lastUsedAt without failing the request if timestamp update errors
    void container.mcpTokenRepo.touchLastUsed(pat._id).catch(() => undefined);
    return String(user._id);
  }

  let payload: JwtPayload;
  try {
    const decoded = jwt.verify(token, env.JWT_SECRET);
    if (typeof decoded !== 'object' || decoded === null || Array.isArray(decoded)) {
      throw new UnauthorizedError('Invalid or expired token');
    }
    payload = decoded as JwtPayload;
    if (typeof payload.userId !== 'string' || !payload.userId) {
      throw new UnauthorizedError('Invalid or expired token');
    }
  } catch {
    throw new UnauthorizedError('Invalid or expired token');
  }

  const user = await container.userRepo.findById(payload.userId);
  if (!user) {
    throw new UnauthorizedError('User not found');
  }

  return String(user._id);
}
