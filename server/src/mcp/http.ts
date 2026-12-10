import { Router, Request, Response } from 'express';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { env } from '../config/env';
import { logger } from '../config/logger';
import { extractBearerToken, resolveMcpUserId } from './auth';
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
