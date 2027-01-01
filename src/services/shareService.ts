import type { PersistedAppState, ShareTemplatePayload } from '../types';

export const DEFAULT_CLOUD_ORIGIN = (
  (import.meta.env.VITE_CLOUD_ORIGIN as string | undefined) || ''
)
  .trim()
  .replace(/\/+$/, '');

export interface BuildShareOptions {
  fromName: string;
  welcomeNote: string;
  includeShortcuts: boolean;
  includeCustomCards: boolean;
}

/**
 * Strictly strips ALL private personal records (todos, follow-ups, notes,
 * subscriptions, habits, focus history, API keys, sync tokens).
 * Only exports visual theme, board card layout, and optional curated shortcuts.
 */
export function buildSanitizedTemplate(
  state: PersistedAppState,
  opts: BuildShareOptions
): ShareTemplatePayload {
  const sanitizedBoards = state.boards.map((board) => ({
    ...board,
    cards: board.cards
      .filter((c) => opts.includeCustomCards || c.type !== 'custom-ai')
      .map((c) =>
        c.type === 'custom-ai' && c.custom
          ? {
              ...c,
              // Wipe any private saved state inside custom AI cards
              custom: { ...c.custom, data: {} },
            }
          : c
      ),
  }));

  return {
    schema: 'newhomepage-share/v1',
    fromName: opts.fromName.trim() || '你的好友',
    welcomeNote:
      opts.welcomeNote.trim() ||
      '送你一套我搭好的 newHomePage 卡片首页！电脑和 iPhone / iPad 都能用，祝你每天高效又开心 ✨',
    createdAt: Date.now(),
    theme: { ...state.theme },
    boards: sanitizedBoards,
    shortcuts: opts.includeShortcuts ? state.data.shortcuts.map((s) => ({ ...s })) : undefined,
  };
}

export function resolveShareOrigin(configuredEndpoint?: string): string {
  const trimmed = configuredEndpoint?.trim().replace(/\/+$/, '').replace(/\/api\/sync$/, '');
  if (trimmed) return trimmed;
  if (typeof window !== 'undefined' && window.location.protocol.startsWith('http') && !window.location.hostname.includes('localhost')) {
    return window.location.origin;
  }
  return DEFAULT_CLOUD_ORIGIN;
}

export async function publishShareTemplate(
  template: ShareTemplatePayload,
  origin: string,
  authToken?: string
): Promise<{ code: string; inviteUrl: string }> {
  if (!origin) {
    throw new Error('请先在云同步设置中配置你的 Cloudflare Pages 域名（或在本地 .env.local 设置 VITE_CLOUD_ORIGIN）');
  }
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (authToken) headers.Authorization = `Bearer ${authToken}`;

  const res = await fetch(`${origin}/api/share`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ template }),
  });

  if (!res.ok) {
    const json = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new Error(json?.error || `创建分享链接失败 (${res.status})`);
  }
  const json = (await res.json()) as { code: string };
  return {
    code: json.code,
    inviteUrl: `${origin}/?invite=${encodeURIComponent(json.code)}`,
  };
}

export async function fetchSharedTemplate(
  code: string,
  origin: string
): Promise<ShareTemplatePayload | null> {
  const res = await fetch(`${origin}/api/share?code=${encodeURIComponent(code)}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`读取分享模板失败 (${res.status})`);
  const json = (await res.json()) as { found?: boolean; template?: ShareTemplatePayload };
  return json.found && json.template ? json.template : null;
}

export function generateFriendlySyncToken(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const pick = (n: number) => {
    const bytes = new Uint8Array(n);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => chars[b % chars.length]).join('');
  };
  return `NHP-${pick(4)}-${pick(4)}`;
}
