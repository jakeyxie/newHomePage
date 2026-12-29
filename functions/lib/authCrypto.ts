/**
 * Shared Web Crypto PBKDF2-SHA256 password hashing & HMAC-SHA256 token verification
 * for Cloudflare Pages Functions + KV.
 */

export interface KVNamespaceLike {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
}

export interface AuthEnv {
  NHP_SYNC_KV?: KVNamespaceLike;
  NHP_ADMIN_SALT?: string;
  NHP_AUTH_SECRET?: string;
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
}

export interface TokenPayload {
  uid: string;
  username: string;
  pwdVer: number;
  iat: number;
  exp: number;
}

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
  if (user.uid !== payload.uid || user.pwdVer !== payload.pwdVer) return null;

  return { user, payload };
}

export async function deriveLegacySyncKey(token: string, salt: string): Promise<string> {
  const bytes = new TextEncoder().encode(`nhp:v1:${salt}:${token.trim()}`);
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return `sync:${bytesToHex(new Uint8Array(hash))}`;
}
