/**
 * Shared Web Crypto PBKDF2-SHA256 password hashing, HMAC-SHA256 token verification,
 * invite-code registration gate, and brute-force lockout for Cloudflare Pages Functions + KV.
 */

export interface KVListResult {
  keys: Array<{ name: string }>;
  list_complete: boolean;
  cursor?: string;
}

export interface KVNamespaceLike {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
  delete(key: string): Promise<void>;
  list(options?: { prefix?: string; limit?: number; cursor?: string }): Promise<KVListResult>;
}

export interface AuthEnv {
  NHP_SYNC_KV?: KVNamespaceLike;
  NHP_ADMIN_SALT?: string;
  NHP_AUTH_SECRET?: string;
  NHP_REGISTER_CODE?: string;
  NHP_ADMIN_USERS?: string;
}

export interface StoredUserRecord {
  uid: string;
  username: string;
  displayName: string;
  salt: string;
  passwordHash: string;
  recoverySalt: string;
  recoveryHash: string;
  pwdVer: number;
  createdAt: number;
  role?: 'admin' | 'user';
  disabled?: boolean;
  registeredVia?: string;
  lastLoginAt?: number;
  lastLoginIp?: string;
  lastLoginCountry?: string;
  lastLoginDevice?: string;
  loginCount?: number;
}

export interface TokenPayload {
  uid: string;
  username: string;
  pwdVer: number;
  iat: number;
  exp: number;
}

export interface ClientMeta {
  ip: string;
  country: string;
  device: string;
  ua: string;
}

export interface RegisterGateConfig {
  enabled: boolean;
  code: string;
  source: 'override' | 'env' | 'none';
}

export interface LockoutRecord {
  count: number;
  lockedUntil: number;
  lastAttemptAt: number;
}

export const LOGIN_MAX_ATTEMPTS = 5;
export const LOGIN_LOCKOUT_MS = 15 * 60 * 1000; // 15 minutes
export const LOGIN_LOCKOUT_TTL_SEC = 15 * 60; // 900 seconds

export const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, HEAD, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Sync-Token',
  'Access-Control-Max-Age': '86400',
};

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...CORS_HEADERS,
    },
  });
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function base64UrlEncode(bytes: Uint8Array): string {
  let bin = '';
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlDecode(str: string): Uint8Array {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const bin = atob(padded);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

export function timingSafeStringEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  return timingSafeEqual(enc.encode(a), enc.encode(b));
}

export function randomHex(byteLen = 16): string {
  const buf = new Uint8Array(byteLen);
  crypto.getRandomValues(buf);
  return bytesToHex(buf);
}

export function generateRecoveryCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const pick = (n: number) => {
    const buf = new Uint8Array(n);
    crypto.getRandomValues(buf);
    return Array.from(buf, (b) => chars[b % chars.length]).join('');
  };
  return `REC-${pick(4)}-${pick(4)}-${pick(4)}`;
}

export function generateRegisterCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const pick = (n: number) => {
    const buf = new Uint8Array(n);
    crypto.getRandomValues(buf);
    return Array.from(buf, (b) => chars[b % chars.length]).join('');
  };
  return `NHP-${pick(4)}-${pick(4)}`;
}

export function parseDeviceLabel(ua: string, origin?: string): string {
  const s = ua || '';
  if (origin?.startsWith('chrome-extension://')) {
    if (/Windows/i.test(s)) return 'Windows · Chrome 扩展';
    if (/Macintosh/i.test(s)) return 'macOS · Chrome 扩展';
    return 'Chrome 扩展';
  }
  const os = /iPhone/i.test(s)
    ? 'iPhone'
    : /iPad/i.test(s)
      ? 'iPad'
      : /Android/i.test(s)
        ? 'Android'
        : /Windows/i.test(s)
          ? 'Windows'
          : /Macintosh|Mac OS/i.test(s)
            ? 'macOS'
            : /Linux/i.test(s)
              ? 'Linux'
              : '未知设备';
  const browser = /Edg\//i.test(s)
    ? 'Edge'
    : /Chrome\//i.test(s) && !/Edg\//i.test(s)
      ? 'Chrome'
      : /Firefox\//i.test(s)
        ? 'Firefox'
        : /Safari\//i.test(s)
          ? 'Safari'
          : 'Web';
  return `${os} · ${browser}`;
}

export function getClientMeta(request: Request): ClientMeta {
  const ip =
    request.headers.get('CF-Connecting-IP') ||
    (request.headers.get('X-Forwarded-For') || '').split(',')[0].trim() ||
    'unknown';
  const country = request.headers.get('CF-IPCountry') || '';
  const ua = request.headers.get('User-Agent') || '';
  const origin = request.headers.get('Origin') || '';
  return {
    ip,
    country,
    device: parseDeviceLabel(ua, origin),
    ua: ua.slice(0, 180),
  };
}

export function isAdminUser(
  username: string,
  env: AuthEnv,
  record?: Pick<StoredUserRecord, 'role'>
): boolean {
  if (record?.role === 'admin') return true;
  const raw = (env.NHP_ADMIN_USERS || '').trim();
  if (!raw) return false;
  const clean = username.trim().toLowerCase();
  return raw
    .split(',')
    .map((x) => x.trim().toLowerCase())
    .filter(Boolean)
    .includes(clean);
}

export async function getRegisterGateConfig(env: AuthEnv): Promise<RegisterGateConfig> {
  if (env.NHP_SYNC_KV) {
    try {
      const raw = await env.NHP_SYNC_KV.get('sys:register_code_override');
      if (raw) {
        const parsed = JSON.parse(raw) as { enabled?: boolean; code?: string };
        const code = String(parsed.code || '').trim();
        return {
          enabled: Boolean(parsed.enabled && code.length > 0),
          code,
          source: 'override',
        };
      }
    } catch {
      // fallback to env var
    }
  }
  const envCode = (env.NHP_REGISTER_CODE || '').trim();
  if (envCode) {
    return { enabled: true, code: envCode, source: 'env' };
  }
  return { enabled: false, code: '', source: 'none' };
}

export function maskSecret(code: string): string {
  if (!code) return '';
  if (code.length <= 4) return '****';
  return `${code.slice(0, 4)}${'*'.repeat(Math.max(3, code.length - 6))}${code.slice(-2)}`;
}

async function readLockout(kv: KVNamespaceLike, key: string): Promise<LockoutRecord | null> {
  const raw = await kv.get(key);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as LockoutRecord;
  } catch {
    return null;
  }
}

export async function checkLoginLockout(
  kv: KVNamespaceLike,
  username: string,
  ip: string
): Promise<{ locked: boolean; retryAfterSec: number; reason?: 'user' | 'ip' }> {
  const now = Date.now();
  const [uRec, iRec] = await Promise.all([
    username ? readLockout(kv, `ratelimit:login:user:${username}`) : Promise.resolve(null),
    ip && ip !== 'unknown' ? readLockout(kv, `ratelimit:login:ip:${ip}`) : Promise.resolve(null),
  ]);

  if (uRec && uRec.lockedUntil > now) {
    return { locked: true, retryAfterSec: Math.ceil((uRec.lockedUntil - now) / 1000), reason: 'user' };
  }
  if (iRec && iRec.lockedUntil > now) {
    return { locked: true, retryAfterSec: Math.ceil((iRec.lockedUntil - now) / 1000), reason: 'ip' };
  }
  return { locked: false, retryAfterSec: 0 };
}

export async function recordLoginFailure(
  kv: KVNamespaceLike,
  username: string,
  ip: string
): Promise<{ locked: boolean; remainingAttempts: number; retryAfterSec: number }> {
  const now = Date.now();

  const bump = async (key: string): Promise<LockoutRecord> => {
    const prev = await readLockout(kv, key);
    const activeCount =
      prev && now - prev.lastAttemptAt < LOGIN_LOCKOUT_MS ? prev.count + 1 : 1;
    const lockedUntil = activeCount >= LOGIN_MAX_ATTEMPTS ? now + LOGIN_LOCKOUT_MS : 0;
    const next: LockoutRecord = { count: activeCount, lockedUntil, lastAttemptAt: now };
    await kv.put(key, JSON.stringify(next), { expirationTtl: LOGIN_LOCKOUT_TTL_SEC });
    return next;
  };

  const results: LockoutRecord[] = [];
  if (username) results.push(await bump(`ratelimit:login:user:${username}`));
  if (ip && ip !== 'unknown') results.push(await bump(`ratelimit:login:ip:${ip}`));

  const maxCount = results.reduce((m, r) => Math.max(m, r.count), 0);
  const maxLock = results.reduce((m, r) => Math.max(m, r.lockedUntil), 0);
  if (maxLock > now) {
    return {
      locked: true,
      remainingAttempts: 0,
      retryAfterSec: Math.ceil((maxLock - now) / 1000),
    };
  }
  return {
    locked: false,
    remainingAttempts: Math.max(0, LOGIN_MAX_ATTEMPTS - maxCount),
    retryAfterSec: 0,
  };
}

export async function clearLoginLockout(
  kv: KVNamespaceLike,
  username: string,
  ip?: string
): Promise<void> {
  const tasks: Array<Promise<void>> = [];
  if (username) tasks.push(kv.delete(`ratelimit:login:user:${username}`).catch(() => {}));
  if (ip && ip !== 'unknown') tasks.push(kv.delete(`ratelimit:login:ip:${ip}`).catch(() => {}));
  await Promise.all(tasks);
}

export async function hashSecretPBKDF2(secret: string, saltHex: string): Promise<string> {
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const derived = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: hexToBytes(saltHex),
      iterations: 100000,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return bytesToHex(new Uint8Array(derived));
}

export async function verifySecretPBKDF2(
  secret: string,
  saltHex: string,
  expectedHashHex: string
): Promise<boolean> {
  const actual = await hashSecretPBKDF2(secret, saltHex);
  return timingSafeEqual(hexToBytes(actual), hexToBytes(expectedHashHex));
}

export async function getSigningSecret(env: AuthEnv): Promise<string> {
  if (env.NHP_AUTH_SECRET && env.NHP_AUTH_SECRET.length >= 16) {
    return env.NHP_AUTH_SECRET;
  }
  const kv = env.NHP_SYNC_KV!;
  const existing = await kv.get('sys:auth_secret');
  if (existing && existing.length >= 32) return existing;
  const created = randomHex(32);
  await kv.put('sys:auth_secret', created);
  return created;
}

export async function signAuthToken(payload: TokenPayload, secret: string): Promise<string> {
  const bodyB64 = base64UrlEncode(new TextEncoder().encode(JSON.stringify(payload)));
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`nhp1.${bodyB64}`));
  return `nhp1.${bodyB64}.${base64UrlEncode(new Uint8Array(sig))}`;
}

export async function verifyAuthToken(
  token: string,
  env: AuthEnv
): Promise<{ user: StoredUserRecord; payload: TokenPayload } | null> {
  const parts = token.trim().split('.');
  if (parts.length !== 3 || parts[0] !== 'nhp1') return null;

  const secret = await getSigningSecret(env);
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const expectedSig = new Uint8Array(
    await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`nhp1.${parts[1]}`))
  );
  const actualSig = base64UrlDecode(parts[2]);
  if (!timingSafeEqual(expectedSig, actualSig)) return null;

  let payload: TokenPayload;
  try {
    payload = JSON.parse(new TextDecoder().decode(base64UrlDecode(parts[1]))) as TokenPayload;
  } catch {
    return null;
  }
  if (!payload?.uid || !payload?.username || payload.exp < Date.now()) return null;

  const rawUser = await env.NHP_SYNC_KV!.get(`auth:user:${payload.username}`);
  if (!rawUser) return null;
  const user = JSON.parse(rawUser) as StoredUserRecord;
  if (user.uid !== payload.uid || user.pwdVer !== payload.pwdVer || user.disabled) return null;

  return { user, payload };
}

export async function deriveLegacySyncKey(token: string, salt: string): Promise<string> {
  const bytes = new TextEncoder().encode(`nhp:v1:${salt}:${token.trim()}`);
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return `sync:${bytesToHex(new Uint8Array(hash))}`;
}
