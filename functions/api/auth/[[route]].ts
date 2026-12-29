import {
  CORS_HEADERS,
  deriveLegacySyncKey,
  generateRecoveryCode,
  getSigningSecret,
  hashSecretPBKDF2,
  jsonResponse,
  randomHex,
  signAuthToken,
  verifyAuthToken,
  verifySecretPBKDF2,
  type AuthEnv,
  type StoredUserRecord,
} from '../../lib/authCrypto';

interface PagesContext {
  request: Request;
  env: AuthEnv;
}

const TOKEN_TTL_MS = 90 * 24 * 60 * 60 * 1000; // 90 days

function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase();
}

function validateUsername(u: string): string | null {
  if (!/^[a-z0-9._@-]{3,40}$/.test(u)) {
    return '账号须为 3–40 位字母、数字或邮箱格式（允许 . _ @ -）';
  }
  return null;
}

function validatePassword(p: string): string | null {
  if (p.length < 6 || p.length > 128) {
    return '密码长度须为 6–128 位';
  }
  return null;
}

function publicUser(u: StoredUserRecord) {
  return { uid: u.uid, username: u.username, displayName: u.displayName };
}

function extractBearer(request: Request): string {
  const h = request.headers.get('Authorization') || '';
  return h.startsWith('Bearer ') ? h.slice(7).trim() : '';
}

export async function onRequest(context: PagesContext): Promise<Response> {
  const { request, env } = context;

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }
  if (!env.NHP_SYNC_KV) {
    return jsonResponse({ error: 'KV namespace NHP_SYNC_KV is not bound.' }, 500);
  }

  const url = new URL(request.url);
  const action = url.pathname.replace(/^\/api\/auth\/?/, '').replace(/\/+$/, '');

  if (action === 'me' && request.method === 'GET') {
    const token = extractBearer(request);
    if (!token) return jsonResponse({ error: '未登录' }, 401);
    const verified = await verifyAuthToken(token, env);
    if (!verified) return jsonResponse({ error: '登录态已失效，请重新登录' }, 401);
    return jsonResponse({ ok: true, user: publicUser(verified.user) }, 200);
  }

  if (request.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed.' }, 405);
  }

  let body: Record<string, string>;
  try {
    body = (await request.json()) as Record<string, string>;
  } catch {
    return jsonResponse({ error: '请求格式错误' }, 400);
  }

  if (action === 'register') {
    const username = normalizeUsername(body.username || '');
    const password = String(body.password || '');
    const displayName = (body.displayName || '').trim() || username.split('@')[0];

    const uErr = validateUsername(username);
    if (uErr) return jsonResponse({ error: uErr }, 400);
    const pErr = validatePassword(password);
    if (pErr) return jsonResponse({ error: pErr }, 400);

    const existing = await env.NHP_SYNC_KV.get(`auth:user:${username}`);
    if (existing) {
      return jsonResponse({ error: '该账号已被注册，请直接登录或更换用户名' }, 409);
    }

    const salt = randomHex(16);
    const passwordHash = await hashSecretPBKDF2(password, salt);
    const recoveryCode = generateRecoveryCode();
    const recoverySalt = randomHex(16);
    const recoveryHash = await hashSecretPBKDF2(recoveryCode, recoverySalt);

    const record: StoredUserRecord = {
      uid: randomHex(12),
      username,
      displayName,
      salt,
      passwordHash,
      recoverySalt,
      recoveryHash,
      pwdVer: 1,
      createdAt: Date.now(),
    };

    await env.NHP_SYNC_KV.put(`auth:user:${username}`, JSON.stringify(record));

    const secret = await getSigningSecret(env);
    const now = Date.now();
    const token = await signAuthToken(
      { uid: record.uid, username: record.username, pwdVer: record.pwdVer, iat: now, exp: now + TOKEN_TTL_MS },
      secret
    );

    return jsonResponse({ ok: true, token, user: publicUser(record), recoveryCode }, 200);
  }

  if (action === 'login') {
    const username = normalizeUsername(body.username || '');
    const password = String(body.password || '');
    if (!username || !password) return jsonResponse({ error: '请输入账号和密码' }, 400);

    const raw = await env.NHP_SYNC_KV.get(`auth:user:${username}`);
    if (!raw) return jsonResponse({ error: '账号或密码错误' }, 401);

    const record = JSON.parse(raw) as StoredUserRecord;
    const valid = await verifySecretPBKDF2(password, record.salt, record.passwordHash);
    if (!valid) return jsonResponse({ error: '账号或密码错误' }, 401);

    const secret = await getSigningSecret(env);
    const now = Date.now();
    const token = await signAuthToken(
      { uid: record.uid, username: record.username, pwdVer: record.pwdVer, iat: now, exp: now + TOKEN_TTL_MS },
      secret
    );
    return jsonResponse({ ok: true, token, user: publicUser(record) }, 200);
  }

  if (action === 'change-password') {
    const token = extractBearer(request);
    const verified = token ? await verifyAuthToken(token, env) : null;
    if (!verified) return jsonResponse({ error: '请先登录' }, 401);

    const currentPassword = String(body.currentPassword || '');
    const newPassword = String(body.newPassword || '');
    const pErr = validatePassword(newPassword);
    if (pErr) return jsonResponse({ error: pErr }, 400);

    const okOld = await verifySecretPBKDF2(
      currentPassword,
      verified.user.salt,
      verified.user.passwordHash
    );
    if (!okOld) return jsonResponse({ error: '当前密码不正确' }, 403);

    const newSalt = randomHex(16);
    const newHash = await hashSecretPBKDF2(newPassword, newSalt);
    const updated: StoredUserRecord = {
      ...verified.user,
      salt: newSalt,
      passwordHash: newHash,
      pwdVer: verified.user.pwdVer + 1,
    };
    await env.NHP_SYNC_KV.put(`auth:user:${updated.username}`, JSON.stringify(updated));

    const secret = await getSigningSecret(env);
    const now = Date.now();
    const newToken = await signAuthToken(
      { uid: updated.uid, username: updated.username, pwdVer: updated.pwdVer, iat: now, exp: now + TOKEN_TTL_MS },
      secret
    );
    return jsonResponse({ ok: true, token: newToken, user: publicUser(updated) }, 200);
  }

  if (action === 'reset-password') {
    const username = normalizeUsername(body.username || '');
    const recoveryCode = String(body.recoveryCode || '').trim().toUpperCase();
    const newPassword = String(body.newPassword || '');
    const pErr = validatePassword(newPassword);
    if (pErr) return jsonResponse({ error: pErr }, 400);

    const raw = await env.NHP_SYNC_KV.get(`auth:user:${username}`);
    if (!raw) return jsonResponse({ error: '账号或恢复码错误' }, 401);

    const record = JSON.parse(raw) as StoredUserRecord;
    const okRec = await verifySecretPBKDF2(recoveryCode, record.recoverySalt, record.recoveryHash);
    if (!okRec) return jsonResponse({ error: '账号或恢复码错误' }, 401);

    const newSalt = randomHex(16);
    const newHash = await hashSecretPBKDF2(newPassword, newSalt);
    const newRecoveryCode = generateRecoveryCode();
    const newRecSalt = randomHex(16);
    const newRecHash = await hashSecretPBKDF2(newRecoveryCode, newRecSalt);

    const updated: StoredUserRecord = {
      ...record,
      salt: newSalt,
      passwordHash: newHash,
      recoverySalt: newRecSalt,
      recoveryHash: newRecHash,
      pwdVer: record.pwdVer + 1,
    };
    await env.NHP_SYNC_KV.put(`auth:user:${updated.username}`, JSON.stringify(updated));

    const secret = await getSigningSecret(env);
    const now = Date.now();
    const token = await signAuthToken(
      { uid: updated.uid, username: updated.username, pwdVer: updated.pwdVer, iat: now, exp: now + TOKEN_TTL_MS },
      secret
    );
    return jsonResponse(
      { ok: true, token, user: publicUser(updated), recoveryCode: newRecoveryCode },
      200
    );
  }

  if (action === 'import-legacy') {
    const token = extractBearer(request);
    const verified = token ? await verifyAuthToken(token, env) : null;
    if (!verified) return jsonResponse({ error: '请先登录' }, 401);

    const legacyToken = String(body.legacyToken || '').trim();
    if (legacyToken.length < 6) return jsonResponse({ error: '请输入至少 6 位旧同步口令' }, 400);

    const legacyKey = await deriveLegacySyncKey(
      legacyToken,
      env.NHP_ADMIN_SALT || 'newhomepage-default-salt'
    );
    const raw = await env.NHP_SYNC_KV.get(legacyKey);
    if (!raw) return jsonResponse({ error: '未在该旧口令下找到云端数据' }, 404);

    const parsed = JSON.parse(raw) as { state: unknown; updatedAt: number };
    const now = Date.now();
    await env.NHP_SYNC_KV.put(
      `sync:uid:${verified.user.uid}`,
      JSON.stringify({ state: parsed.state, updatedAt: now })
    );
    return jsonResponse({ ok: true, state: parsed.state, updatedAt: now }, 200);
  }

  return jsonResponse({ error: 'Unknown auth action.' }, 404);
}
