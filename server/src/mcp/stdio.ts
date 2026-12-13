import winston from 'winston';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { env } from '../config/env';
import { logger } from '../config/logger';
import { connectMongoDB } from '../infrastructure/database/mongodb/connection';
import { connectMySQL } from '../infrastructure/database/mysql/connection';
import { resolveMcpUserId } from './auth';
import { createMcpContext } from './context';
import { createAbmitiMcpServer } from './server';

/**
 * Route all diagnostics to stderr so stdout remains pure JSON-RPC for stdio MCP clients.
 */
function redirectLogsToStderr(): void {
  console.log = (...args: unknown[]) => console.error(...args);
  console.info = (...args: unknown[]) => console.error(...args);
  console.debug = (...args: unknown[]) => console.error(...args);

  logger.clear();
  logger.add(
    new winston.transports.Console({
      stderrLevels: ['error', 'warn', 'info', 'http', 'verbose', 'debug', 'silly'],
    }),
  );
}

async function main(): Promise<void> {
  redirectLogsToStderr();

  const token = process.env.ABMITI_MCP_TOKEN?.trim();
  if (!token) {
    console.error('[abmiti-mcp] Missing ABMITI_MCP_TOKEN environment variable.');
    process.exit(1);
  }

  console.error(`[abmiti-mcp] Connecting to ${env.DB_PROVIDER}...`);
  if (env.DB_PROVIDER === 'mysql') {
    await connectMySQL();
  } else {
    await connectMongoDB();
  }

  const userId = await resolveMcpUserId(token);
  console.error(`[abmiti-mcp] Authenticated stdio session for userId=${userId}`);

  const server = createAbmitiMcpServer(createMcpContext(userId));
  const transport = new StdioServerTransport();
  await server.connect(transport);

  console.error('[abmiti-mcp] stdio MCP server ready.');
}

main().catch((err) => {
  console.error('[abmiti-mcp] Fatal startup error:', err instanceof Error ? err.message : err);
  process.exit(1);
});
