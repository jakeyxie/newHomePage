import type { AuthSession, AuthUser, PersistedAppState } from '../types';
import { DEFAULT_CLOUD_ORIGIN } from './shareService';

export function resolveAuthOrigin(endpoint?: string): string {
  const clean = endpoint?.trim().replace(/\/+$/, '').replace(/\/api\/(sync|auth|admin).*$/, '');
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

export async function fetchAuthConfig(endpoint?: string): Promise<{ requireRegisterCode: boolean }> {
  const origin = resolveAuthOrigin(endpoint);
  if (!origin) return { requireRegisterCode: false };
  try {
    const res = await fetch(`${origin}/api/auth/config`);
    if (!res.ok) return { requireRegisterCode: false };
    const json = (await res.json()) as { requireRegisterCode?: boolean };
    return { requireRegisterCode: Boolean(json.requireRegisterCode) };
  } catch {
    return { requireRegisterCode: false };
  }
}

export async function fetchCurrentUser(session: AuthSession): Promise<AuthUser | null> {
  const origin = resolveAuthOrigin(session.endpoint);
  if (!origin) return null;
  try {
    const res = await fetch(`${origin}/api/auth/me`, {
      headers: { Authorization: `Bearer ${session.token}` },
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { ok?: boolean; user?: AuthUser };
    return json.ok && json.user ? json.user : null;
  } catch {
    return null;
  }
}

export async function registerAccount(params: {
  username: string;
  password: string;
  displayName?: string;
  registerCode?: string;
  inviteCode?: string;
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
      registerCode: params.registerCode || '',
      inviteCode: params.inviteCode || '',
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

// --- Admin Management API Client ---

export interface AdminDailyStat {
  date: string;
  logins: number;
  loginFails: number;
  lockouts: number;
  registrations: number;
  registerBlocked: number;
  syncPuts: number;
  syncGets: number;
  aiBalanceCalls: number;
  shareCreates: number;
  activeUsers: string[];
  activeUserCount: number;
}

export interface AdminUserRow {
  uid: string;
  username: string;
  displayName: string;
  isAdmin: boolean;
  disabled: boolean;
  createdAt: number;
  registeredVia: string;
  loginCount: number;
  lastLoginAt: number;
  lastLoginIp: string;
  lastLoginCountry: string;
  lastLoginDevice: string;
  lastActiveAt: number;
  syncPuts: number;
  syncGets: number;
  boardCount: number;
  cardCount: number;
  todoCount: number;
  focusMinutesTotal: number;
  payloadBytes: number;
  isLocked: boolean;
}

export interface AdminAuditEvent {
  ts: number;
  type:
    | 'login_ok'
    | 'login_fail'
    | 'login_locked'
    | 'register_ok'
    | 'register_blocked'
    | 'share_created'
    | 'admin_action';
  username: string;
  ip: string;
  country: string;
  device: string;
  detail: string;
}

export interface AdminOverviewData {
  generatedAt: number;
  summary: {
    totalUsers: number;
    activeUsersToday: number;
    activeUsers7d: number;
    loginsToday: number;
    syncOpsToday: number;
    blockedToday: number;
    totalRequests14d: number;
    totalStorageBytes: number;
    activeShareLinks: number;
    activeLockoutsCount: number;
  };
  security: {
    registerGateEnabled: boolean;
    registerCodeSource: 'override' | 'env' | 'none';
    registerCodeMasked: string;
    registerCodePlain: string;
    maxLoginAttempts: number;
    lockoutMinutes: number;
  };
  dailyStats: AdminDailyStat[];
  users: AdminUserRow[];
  recentEvents: AdminAuditEvent[];
}

export async function fetchAdminOverview(session: AuthSession): Promise<AdminOverviewData> {
  const origin = resolveAuthOrigin(session.endpoint);
  const res = await fetch(`${origin}/api/admin/overview`, {
    headers: { Authorization: `Bearer ${session.token}` },
  });
  const json = (await res.json().catch(() => ({}))) as AdminOverviewData & { error?: string };
  if (!res.ok) throw new Error(json.error || `获取后台数据失败 (${res.status})`);
  return json;
}

export async function updateAdminRegisterCode(
  session: AuthSession,
  payload: { enabled?: boolean; code?: string; regenerate?: boolean }
): Promise<{ registerGateEnabled: boolean; registerCodePlain: string; registerCodeMasked: string }> {
  const origin = resolveAuthOrigin(session.endpoint);
  const res = await fetch(`${origin}/api/admin/register-code`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${session.token}`,
    },
    body: JSON.stringify(payload),
  });
  const json = (await res.json().catch(() => ({}))) as {
    registerGateEnabled: boolean;
    registerCodePlain: string;
    registerCodeMasked: string;
    error?: string;
  };
  if (!res.ok) throw new Error(json.error || `更新注册邀请码失败 (${res.status})`);
  return json;
}

export async function updateAdminUserStatus(
  session: AuthSession,
  payload: { username: string; action: 'disable' | 'enable' | 'unlock' }
): Promise<{ ok: boolean }> {
  const origin = resolveAuthOrigin(session.endpoint);
  const res = await fetch(`${origin}/api/admin/user-status`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${session.token}`,
    },
    body: JSON.stringify(payload),
  });
  const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
  if (!res.ok) throw new Error(json.error || `操作失败 (${res.status})`);
  return { ok: true };
}

export interface CloudBackupItem {
  key: string;
  label: string;
  updatedAt: number;
  bytes: number;
  boardCount: number;
  cardCount: number;
  todoCount: number;
  focusMinutesTotal: number;
  mealDays: number;
}

export async function fetchCloudBackups(session: AuthSession): Promise<CloudBackupItem[]> {
  const origin = resolveAuthOrigin(session.endpoint);
  const res = await fetch(`${origin}/api/sync?backups=1`, {
    headers: { Authorization: `Bearer ${session.token}` },
  });
  const json = (await res.json().catch(() => ({}))) as {
    backups?: CloudBackupItem[];
    error?: string;
  };
  if (!res.ok) throw new Error(json.error || `获取云端快照失败 (${res.status})`);
  return json.backups || [];
}

export async function restoreCloudBackup(
  session: AuthSession,
  key: string
): Promise<{ state: PersistedAppState; updatedAt: number }> {
  const origin = resolveAuthOrigin(session.endpoint);
  const res = await fetch(`${origin}/api/sync`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${session.token}`,
    },
    body: JSON.stringify({ action: 'restore-backup', key }),
  });
  const json = (await res.json().catch(() => ({}))) as {
    state?: PersistedAppState;
    updatedAt?: number;
    error?: string;
  };
  if (!res.ok || !json.state) throw new Error(json.error || `恢复快照失败 (${res.status})`);
  return { state: json.state, updatedAt: json.updatedAt || Date.now() };
}
