import { Router, Request, Response } from 'express';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { env } from '../config/env';
import { logger } from '../config/logger';
import { extractBearerToken, resolveMcpUserId } from './auth';
import { authService } from '../modules/auth/auth.service';
import { createMcpContext } from './context';
import { createAbmitiMcpServer } from './server';

const isLocalDevelopmentOrigin = (origin: string): boolean => {
  try {
    const url = new URL(origin);
    return (
      url.protocol === 'http:' &&
      (url.hostname === 'localhost' ||
        url.hostname === '127.0.0.1' ||
        url.hostname === '[::1]')
    );
  } catch {
    return false;
  }
};

const isAllowedMcpOrigin = (origin: string): boolean => {
  if (env.NODE_ENV === 'development' && isLocalDevelopmentOrigin(origin)) {
    return true;
  }
  return env.CLIENT_URLS.includes(origin);
};

const MCP_RATE_LIMIT_WINDOW_MS = 60_000;
const MCP_RATE_LIMIT_MAX = env.NODE_ENV === 'development' ? 300 : 60;

interface RateLimitBucket {
  count: number;
  resetAt: number;
}

const mcpRateLimitStore = new Map<string, RateLimitBucket>();

export function resetMcpRateLimitStore(): void {
  mcpRateLimitStore.clear();
}

export function checkMcpRateLimit(
  userId: string,
  now = Date.now(),
  maxRequests = MCP_RATE_LIMIT_MAX,
): { allowed: boolean; retryAfterSeconds: number } {
  const existing = mcpRateLimitStore.get(userId);
  if (!existing || now >= existing.resetAt) {
    // Opportunistically prune expired entries if map grows large
    if (mcpRateLimitStore.size > 1000) {
      for (const [key, bucket] of mcpRateLimitStore.entries()) {
        if (now >= bucket.resetAt) mcpRateLimitStore.delete(key);
      }
    }
    mcpRateLimitStore.set(userId, {
      count: 1,
      resetAt: now + MCP_RATE_LIMIT_WINDOW_MS,
    });
    return { allowed: true, retryAfterSeconds: 0 };
  }

  if (existing.count >= maxRequests) {
    const retryAfterSeconds = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
    return { allowed: false, retryAfterSeconds };
  }

  existing.count += 1;
  return { allowed: true, retryAfterSeconds: 0 };
}

const router = Router();

router.all('/', async (req: Request, res: Response): Promise<void> => {
  // DNS rebinding protection: validate Origin header when present
  const origin = req.headers.origin;
  if (origin && !isAllowedMcpOrigin(origin)) {
    res.status(403).json({
      jsonrpc: '2.0',
      error: { code: -32000, message: `Forbidden origin: ${origin}` },
      id: null,
    });
    return;
  }

  const token = extractBearerToken(req.headers.authorization);
  if (!token) {
    res.status(401).json({
      jsonrpc: '2.0',
      error: { code: -32001, message: 'Unauthorized: Bearer token required' },
      id: null,
    });
    return;
  }

  let userId: string;
  try {
    userId = await resolveMcpUserId(token);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unauthorized';
    res.status(401).json({
      jsonrpc: '2.0',
      error: { code: -32001, message },
      id: null,
    });
    return;
  }

  try {
    const entitlements = await authService.getEntitlements(userId);
    if (entitlements.status !== 'active') {
      res.status(403).json({
        jsonrpc: '2.0',
        error: {
          code: -32003,
          message: 'Forbidden: Active Pro subscription required to use the MCP server',
        },
        id: null,
      });
      return;
    }
  } catch (err) {
    logger.error('MCP subscription check failed', err);
    res.status(500).json({
      jsonrpc: '2.0',
      error: { code: -32603, message: 'Internal error verifying subscription' },
      id: null,
    });
    return;
  }

  const rateStatus = checkMcpRateLimit(userId);
  if (!rateStatus.allowed) {
    res.setHeader('Retry-After', String(rateStatus.retryAfterSeconds));
    res.status(429).json({
      jsonrpc: '2.0',
      error: {
        code: -32000,
        message: 'Too many MCP requests. Please retry shortly.',
      },
      id: null,
    });
    return;
  }

  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
  });
  const mcpServer = createAbmitiMcpServer(createMcpContext(userId));

  res.on('close', () => {
    void transport.close().catch(() => undefined);
    void mcpServer.close().catch(() => undefined);
  });

  try {
    await mcpServer.connect(transport);
    await transport.handleRequest(
      req,
      res,
      req.method === 'POST' ? req.body : undefined,
    );
  } catch (err) {
    logger.error('MCP HTTP transport error', {
      userId,
      error: err instanceof Error ? err.message : String(err),
    });
    if (!res.headersSent) {
      res.status(500).json({
        jsonrpc: '2.0',
        error: { code: -32603, message: 'Internal server error' },
        id: null,
      });
    }
  }
});

export default router;
