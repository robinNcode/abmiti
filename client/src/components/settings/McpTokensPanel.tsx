import { FormEvent, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import {
  Bot,
  Check,
  Copy,
  KeyRound,
  Plus,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import { CreatedMcpToken, mcpTokensApi } from '@/api/mcpTokens';
import { EmptyState, ProFeatureGate, Spinner } from '@/components/ui';
import { useEntitlement } from '@/features/billScan/useEntitlement';
import { localizedApiError } from '@/utils';

const REMOTE_MCP_URL = 'https://robin.adovasoft.com/abmiti/api/v1/mcp';

function buildMcpJsonSnippet(tokenPlaceholder: string): string {
  return JSON.stringify(
    {
      mcpServers: {
        abmiti: {
          url: REMOTE_MCP_URL,
          headers: {
            Authorization: `Bearer ${tokenPlaceholder}`,
          },
        },
      },
    },
    null,
    2,
  );
}

export default function McpTokensPanel() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const { isEntitled: isMcpEntitled } = useEntitlement('mcp');
  const [tokenName, setTokenName] = useState('');
  const [revealedToken, setRevealedToken] = useState<CreatedMcpToken | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const { data: tokens = [], isLoading } = useQuery({
    queryKey: ['mcp-tokens'],
    queryFn: mcpTokensApi.list,
    enabled: isMcpEntitled,
  });

  const createMutation = useMutation({
    mutationFn: (name: string) => mcpTokensApi.create(name),
    onSuccess: (created) => {
      setRevealedToken(created);
      setTokenName('');
      qc.invalidateQueries({ queryKey: ['mcp-tokens'] });
      toast.success(t('mcpTokenCreated'));
    },
    onError: (err: unknown) => {
      toast.error(localizedApiError(err, t, 'mcpTokenCreateError'));
    },
  });

  const revokeMutation = useMutation({
    mutationFn: (id: string) => mcpTokensApi.revoke(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['mcp-tokens'] });
      toast.success(t('mcpTokenRevoked'));
    },
    onError: (err: unknown) => {
      toast.error(localizedApiError(err, t, 'mcpTokenRevokeError'));
    },
  });

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(key);
      toast.success(t('mcpCopied'));
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === key ? null : prev));
      }, 2000);
    } catch {
      toast.error(t('mcpCopyFailed'));
    }
  };

  const handleCreate = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = tokenName.trim();
    if (!trimmed) {
      toast.error(t('mcpTokenNameRequired'));
      return;
    }
    createMutation.mutate(trimmed);
  };

  const activeTokenPlaceholder = revealedToken?.token ?? '<your-abmiti-mcp-token>';
  const mcpJsonSnippet = buildMcpJsonSnippet(activeTokenPlaceholder);

  if (!isMcpEntitled) {
    return (
      <ProFeatureGate
        featureName="MCP Server & AI Assistant"
        description="Connect AI assistants like Claude or Cursor directly to your Abmiti ledger using Personal Access Tokens. Subscribe to Pro to unlock MCP access."
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Generate New Token Card */}
      <div className="card p-5 sm:p-6 w-full">
        <div className="flex items-start gap-3 mb-4">
          <div className="w-10 h-10 rounded-xl bg-terra/10 text-terra flex items-center justify-center shrink-0">
            <Bot size={20} />
          </div>
          <div className="min-w-0">
            <h2 className="font-display text-lg sm:text-xl font-bold text-ink">
              {t('mcpTitle')}
            </h2>
            <p className="text-sm text-ink/60 mt-0.5">
              {t('mcpSubtitle')}
            </p>
          </div>
        </div>

        <form onSubmit={handleCreate} className="flex flex-col sm:flex-row gap-3 mt-4">
          <input
            type="text"
            value={tokenName}
            onChange={(e) => setTokenName(e.target.value)}
            placeholder={t('mcpTokenNamePlaceholder')}
            maxLength={60}
            className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl border border-paper-mist2 bg-paper text-sm text-ink placeholder:text-ink/40 focus:outline-none focus:ring-2 focus:ring-terra/30 focus:border-terra"
          />
          <button
            type="submit"
            disabled={createMutation.isPending}
            className="btn-primary text-sm justify-center shrink-0"
          >
            {createMutation.isPending ? (
              <Spinner className="w-4 h-4 text-white" />
            ) : (
              <Plus size={15} />
            )}
            <span>{t('mcpGenerateToken')}</span>
          </button>
        </form>

        {/* One-time revealed PAT */}
        {revealedToken && (
          <div className="mt-5 p-4 rounded-xl border border-mustard/40 bg-mustard/10">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 text-ink font-semibold text-sm">
                <ShieldAlert size={16} className="text-terra shrink-0" />
                <span>{t('mcpOneTimeWarning')}</span>
              </div>
              <button
                type="button"
                onClick={() => setRevealedToken(null)}
                aria-label={t('mcpDismiss')}
                className="p-1 rounded-lg text-ink/50 hover:text-ink hover:bg-paper-mist"
              >
                <X size={14} />
              </button>
            </div>
            <div className="mt-3 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <code className="flex-1 min-w-0 px-3 py-2 rounded-lg bg-white border border-paper-mist2 text-xs font-mono text-ink break-all">
                {revealedToken.token}
              </code>
              <button
                type="button"
                onClick={() => handleCopy('raw-token', revealedToken.token)}
                className="px-3.5 py-2 rounded-lg bg-ink text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 hover:bg-ink/90 transition-colors shrink-0"
              >
                {copiedId === 'raw-token' ? <Check size={14} /> : <Copy size={14} />}
                <span>{copiedId === 'raw-token' ? t('mcpCopiedLabel') : t('mcpCopy')}</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Active Tokens List */}
      <div className="card p-5 sm:p-6 w-full">
        <div className="flex items-center justify-between gap-2 mb-4">
          <h3 className="font-display text-base sm:text-lg font-bold text-ink flex items-center gap-2">
            <KeyRound size={17} className="text-sage" />
            <span>{t('mcpActiveTokens')}</span>
          </h3>
          <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-paper-mist text-ink/70">
            {tokens.length}
          </span>
        </div>

        {isLoading ? (
          <div className="flex justify-center py-8">
            <Spinner className="text-terra" />
          </div>
        ) : tokens.length > 0 ? (
          <div className="space-y-3">
            {tokens.map((tok) => (
              <div
                key={tok._id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 border border-paper-mist2 rounded-xl hover:bg-paper-mist/60 transition-colors"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold text-sm text-ink truncate">{tok.name}</p>
                    <code className="text-xs font-mono px-2 py-0.5 rounded bg-paper-mist text-ink/70">
                      {tok.tokenPrefix}••••
                    </code>
                  </div>
                  <p className="text-xs text-ink/55 mt-1">
                    {t('mcpCreatedOn')}{' '}
                    {new Date(tok.createdAt).toLocaleDateString()} ·{' '}
                    {tok.lastUsedAt
                      ? `${t('mcpLastUsedOn')} ${new Date(tok.lastUsedAt).toLocaleDateString()}`
                      : t('mcpNeverUsed')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => revokeMutation.mutate(tok._id)}
                  disabled={revokeMutation.isPending}
                  className="self-start sm:self-center px-3 py-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 text-xs font-medium inline-flex items-center gap-1.5 transition-colors shrink-0"
                >
                  <Trash2 size={13} />
                  <span>{t('mcpRevoke')}</span>
                </button>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState
            icon="🔑"
            title={t('mcpNoTokens')}
            subtitle={t('mcpNoTokensSubtitle')}
          />
        )}
      </div>

      {/* Connection Snippets */}
      <div className="card p-5 sm:p-6 w-full space-y-4">
        <div>
          <h3 className="font-display text-base sm:text-lg font-bold text-ink">
            {t('mcpConnectTitle')}
          </h3>
          <p className="text-sm text-ink/60 mt-0.5">
            {t('mcpConnectSubtitle')}
          </p>
        </div>

        {/* Remote HTTP Endpoint */}
        <div className="p-3.5 rounded-xl bg-paper-mist/70 border border-paper-mist2">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <span className="text-xs font-semibold uppercase tracking-wide text-ink/60">
              {t('mcpEndpointLabel')}
            </span>
            <button
              type="button"
              onClick={() => handleCopy('endpoint', REMOTE_MCP_URL)}
              className="text-xs font-medium text-terra hover:underline inline-flex items-center gap-1"
            >
              {copiedId === 'endpoint' ? <Check size={13} /> : <Copy size={13} />}
              <span>{copiedId === 'endpoint' ? t('mcpCopiedLabel') : t('mcpCopy')}</span>
            </button>
          </div>
          <code className="block text-xs font-mono text-ink break-all">
            {REMOTE_MCP_URL}
          </code>
        </div>

        {/* mcp.json Snippet */}
        <div className="p-3.5 rounded-xl bg-ink text-paper border border-ink">
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-paper/70">
              mcp.json (Claude Desktop / Cursor / Windsurf)
            </span>
            <button
              type="button"
              onClick={() => handleCopy('mcp-json', mcpJsonSnippet)}
              className="text-xs font-medium text-mustard hover:underline inline-flex items-center gap-1"
            >
              {copiedId === 'mcp-json' ? <Check size={13} /> : <Copy size={13} />}
              <span>{copiedId === 'mcp-json' ? t('mcpCopiedLabel') : t('mcpCopy')}</span>
            </button>
          </div>
          <pre className="text-xs font-mono text-paper/95 overflow-x-auto leading-relaxed">
            {mcpJsonSnippet}
          </pre>
        </div>
      </div>
    </div>
  );
}
