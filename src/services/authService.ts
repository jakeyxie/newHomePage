import type { AuthSession, AuthUser, PersistedAppState } from '../types';
import { DEFAULT_CLOUD_ORIGIN } from './shareService';

export function resolveAuthOrigin(endpoint?: string): string {
  const clean = endpoint?.trim().replace(/\/+$/, '').replace(/\/api\/(sync|auth).*$/, '');
  if (clean) return clean;
  if (
    typeof window !== 'undefined' &&
    window.location.protocol.startsWith('http') &&
    !window.location.hostname.includes('localhost')
  ) {
    return window.location.origin;
  }
  return DEFAULT_CLOUD_ORIGIN;
}

async function postAuth<T>(
  origin: string,
  action: string,
  body: Record<string, string>,
  token?: string
): Promise<T> {
  if (!origin) {
    throw new Error('请先配置你的 Cloudflare Pages 云端同步地址（Chrome 扩展可在本地 .env.local 设置 VITE_CLOUD_ORIGIN 后构建）');
  }
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${origin}/api/auth/${action}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });

  const json = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(json.error || `请求失败 (${res.status})`);
  }
  return json;
}

export async function registerAccount(params: {
  username: string;
  password: string;
  displayName?: string;
  endpoint?: string;
}): Promise<{ session: AuthSession; recoveryCode: string }> {
  const origin = resolveAuthOrigin(params.endpoint);
  const res = await postAuth<{ ok: boolean; token: string; user: AuthUser; recoveryCode: string }>(
    origin,
    'register',
    {
      username: params.username,
      password: params.password,
      displayName: params.displayName || '',
    }
  );
  return {
    session: { token: res.token, user: res.user, endpoint: params.endpoint?.trim() || '' },
    recoveryCode: res.recoveryCode,
  };
}

export async function loginAccount(params: {
  username: string;
  password: string;
  endpoint?: string;
}): Promise<AuthSession> {
  const origin = resolveAuthOrigin(params.endpoint);
  const res = await postAuth<{ ok: boolean; token: string; user: AuthUser }>(origin, 'login', {
    username: params.username,
    password: params.password,
  });
  return { token: res.token, user: res.user, endpoint: params.endpoint?.trim() || '' };
}

export async function changeAccountPassword(params: {
  session: AuthSession;
  currentPassword: string;
  newPassword: string;
}): Promise<AuthSession> {
  const origin = resolveAuthOrigin(params.session.endpoint);
  const res = await postAuth<{ ok: boolean; token: string; user: AuthUser }>(
    origin,
    'change-password',
    { currentPassword: params.currentPassword, newPassword: params.newPassword },
    params.session.token
  );
  return { ...params.session, token: res.token, user: res.user };
}

export async function resetAccountPassword(params: {
  username: string;
  recoveryCode: string;
  newPassword: string;
  endpoint?: string;
}): Promise<{ session: AuthSession; recoveryCode: string }> {
  const origin = resolveAuthOrigin(params.endpoint);
  const res = await postAuth<{ ok: boolean; token: string; user: AuthUser; recoveryCode: string }>(
    origin,
    'reset-password',
    {
      username: params.username,
      recoveryCode: params.recoveryCode,
      newPassword: params.newPassword,
    }
  );
  return {
    session: { token: res.token, user: res.user, endpoint: params.endpoint?.trim() || '' },
    recoveryCode: res.recoveryCode,
  };
}

export async function importLegacySyncData(params: {
  session: AuthSession;
  legacyToken: string;
}): Promise<{ state: PersistedAppState; updatedAt: number }> {
  const origin = resolveAuthOrigin(params.session.endpoint);
  return postAuth<{ ok: boolean; state: PersistedAppState; updatedAt: number }>(
    origin,
    'import-legacy',
    { legacyToken: params.legacyToken },
    params.session.token
  );
}
