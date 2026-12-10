import { apiClient } from './client';

export interface McpTokenItem {
  _id: string;
  name: string;
  tokenPrefix: string;
  lastUsedAt: string | null;
  createdAt: string;
}

export interface CreatedMcpToken {
  _id: string;
  name: string;
  tokenPrefix: string;
  token: string;
  createdAt: string;
}

export const mcpTokensApi = {
  list: () =>
    apiClient
      .get<{ data: McpTokenItem[] }>('/auth/mcp-tokens')
      .then((r) => r.data.data),

  create: (name: string) =>
    apiClient
      .post<{ data: CreatedMcpToken }>('/auth/mcp-tokens', { name })
      .then((r) => r.data.data),

  revoke: (id: string) =>
    apiClient
      .delete<{ data: { revoked: boolean } }>(`/auth/mcp-tokens/${id}`)
      .then((r) => r.data.data),
};
