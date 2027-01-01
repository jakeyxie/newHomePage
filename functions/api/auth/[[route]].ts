import {
  checkLoginLockout,
  clearLoginLockout,
  CORS_HEADERS,
  deriveLegacySyncKey,
  generateRecoveryCode,
  getClientMeta,
  getRegisterGateConfig,
  getSigningSecret,
  hashSecretPBKDF2,
  isAdminUser,
  jsonResponse,
  randomHex,
  recordLoginFailure,
  signAuthToken,
  timingSafeStringEqual,
  verifyAuthToken,
  verifySecretPBKDF2,
  type AuthEnv,
  type StoredUserRecord,
} from '../../lib/authCrypto';
import { bumpDailyStat, recordAuditEvent } from '../../lib/telemetry';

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

function publicUser(u: StoredUserRecord, env: AuthEnv) {
  return {
    uid: u.uid,
    username: u.username,
    displayName: u.displayName,
    isAdmin: isAdminUser(u.username, env, u),
  };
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
  const clientMeta = getClientMeta(request);

  if (action === 'config' && request.method === 'GET') {
    const gate = await getRegisterGateConfig(env);
    return jsonResponse({ ok: true, requireRegisterCode: gate.enabled }, 200);
  }

  if (action === 'me' && request.method === 'GET') {
    const token = extractBearer(request);
    if (!token) return jsonResponse({ error: '未登录' }, 401);
    const verified = await verifyAuthToken(token, env);
    if (!verified) return jsonResponse({ error: '登录态已失效，请重新登录' }, 401);
    return jsonResponse({ ok: true, user: publicUser(verified.user, env) }, 200);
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
    const registerCode = String(body.registerCode || '').trim();
    const inviteCode = String(body.inviteCode || '').trim().toLowerCase();

    const uErr = validateUsername(username);
    if (uErr) return jsonResponse({ error: uErr }, 400);
    const pErr = validatePassword(password);
    if (pErr) return jsonResponse({ error: pErr }, 400);

    // Registration Gate: require NHP_REGISTER_CODE (or live override) OR valid /?invite=<code> share template
    const gate = await getRegisterGateConfig(env);
    let registeredVia = 'open';
    if (gate.enabled) {
      let authorized = false;
      if (registerCode && timingSafeStringEqual(registerCode.toUpperCase(), gate.code.toUpperCase())) {
        authorized = true;
        registeredVia = 'register-code';
      } else if (inviteCode && /^[a-z0-9]{6,16}$/.test(inviteCode)) {
        const shareExists = await env.NHP_SYNC_KV.get(`share:${inviteCode}`);
        if (shareExists) {
          authorized = true;
          registeredVia = `share-invite:${inviteCode}`;
        }
      }

      if (!authorized) {
        await Promise.all([
          bumpDailyStat(env.NHP_SYNC_KV, 'registerBlocked'),
          recordAuditEvent(env.NHP_SYNC_KV, {
            type: 'register_blocked',
            username: username || '(empty)',
            ip: clientMeta.ip,
            country: clientMeta.country,
            device: clientMeta.device,
            detail: registerCode ? '注册邀请码错误' : '未提供注册邀请码',
          }),
        ]);
        return jsonResponse(
          { error: '当前站点已开启注册门禁，请输入有效的注册邀请码，或通过好友专属邀请链接注册' },
          403
        );
      }
    }

    const existing = await env.NHP_SYNC_KV.get(`auth:user:${username}`);
    if (existing) {
      return jsonResponse({ error: '该账号已被注册，请直接登录或更换用户名' }, 409);
    }

    const salt = randomHex(16);
    const passwordHash = await hashSecretPBKDF2(password, salt);
    const recoveryCode = generateRecoveryCode();
    const recoverySalt = randomHex(16);
    const recoveryHash = await hashSecretPBKDF2(recoveryCode, recoverySalt);
    const now = Date.now();

    const record: StoredUserRecord = {
      uid: randomHex(12),
      username,
      displayName,
      salt,
      passwordHash,
      recoverySalt,
      recoveryHash,
      pwdVer: 1,
      createdAt: now,
      role: isAdminUser(username, env) ? 'admin' : 'user',
      registeredVia,
      lastLoginAt: now,
      lastLoginIp: clientMeta.ip,
      lastLoginCountry: clientMeta.country,
      lastLoginDevice: clientMeta.device,
      loginCount: 1,
    };

    await env.NHP_SYNC_KV.put(`auth:user:${username}`, JSON.stringify(record));

    const secret = await getSigningSecret(env);
    const token = await signAuthToken(
      { uid: record.uid, username: record.username, pwdVer: record.pwdVer, iat: now, exp: now + TOKEN_TTL_MS },
      secret
    );

    await Promise.all([
      bumpDailyStat(env.NHP_SYNC_KV, 'registrations', username),
      recordAuditEvent(env.NHP_SYNC_KV, {
        type: 'register_ok',
        username,
        ip: clientMeta.ip,
        country: clientMeta.country,
        device: clientMeta.device,
        detail: `通过 ${registeredVia} 注册成功`,
      }),
    ]);

    return jsonResponse({ ok: true, token, user: publicUser(record, env), recoveryCode }, 200);
  }

  if (action === 'login') {
    const username = normalizeUsername(body.username || '');
    const password = String(body.password || '');
    if (!username || !password) return jsonResponse({ error: '请输入账号和密码' }, 400);

    // 1. Check 15-minute cooldown lock on username OR client IP
    const lock = await checkLoginLockout(env.NHP_SYNC_KV, username, clientMeta.ip);
    if (lock.locked) {
      const mins = Math.max(1, Math.ceil(lock.retryAfterSec / 60));
      await recordAuditEvent(env.NHP_SYNC_KV, {
        type: 'login_locked',
        username,
        ip: clientMeta.ip,
        country: clientMeta.country,
        device: clientMeta.device,
        detail: `冷却期内拦截登录（剩 ${mins} 分钟，触发维度：${lock.reason === 'ip' ? 'IP' : '账号'}）`,
      });
      return jsonResponse(
        {
          error: `密码连续输错次数过多，已触发安全冷却，请 ${mins} 分钟后再试`,
          retryAfterSec: lock.retryAfterSec,
        },
        429
      );
    }

    const raw = await env.NHP_SYNC_KV.get(`auth:user:${username}`);
    if (!raw) {
      const fail = await recordLoginFailure(env.NHP_SYNC_KV, username, clientMeta.ip);
      await Promise.all([
        bumpDailyStat(env.NHP_SYNC_KV, fail.locked ? 'lockouts' : 'loginFails'),
        recordAuditEvent(env.NHP_SYNC_KV, {
          type: fail.locked ? 'login_locked' : 'login_fail',
          username,
          ip: clientMeta.ip,
          country: clientMeta.country,
          device: clientMeta.device,
          detail: fail.locked ? '账号不存在且连续失败 5 次，已锁定 15 分钟' : '账号不存在或密码错误',
        }),
      ]);
      if (fail.locked) {
        return jsonResponse(
          {
            error: '连续输错 5 次密码，已触发安全冷却 15 分钟，请稍后再试',
            retryAfterSec: fail.retryAfterSec,
          },
          429
        );
      }
      return jsonResponse(
        { error: `账号或密码错误（还剩 ${fail.remainingAttempts} 次机会，错满 5 次将冷却 15 分钟）` },
        401
      );
    }

    const record = JSON.parse(raw) as StoredUserRecord;
    if (record.disabled) {
      return jsonResponse({ error: '该账号已被管理员暂停使用，请联系管理员' }, 403);
    }

    const valid = await verifySecretPBKDF2(password, record.salt, record.passwordHash);
    if (!valid) {
      const fail = await recordLoginFailure(env.NHP_SYNC_KV, username, clientMeta.ip);
      await Promise.all([
        bumpDailyStat(env.NHP_SYNC_KV, fail.locked ? 'lockouts' : 'loginFails'),
        recordAuditEvent(env.NHP_SYNC_KV, {
          type: fail.locked ? 'login_locked' : 'login_fail',
          username,
          ip: clientMeta.ip,
          country: clientMeta.country,
          device: clientMeta.device,
          detail: fail.locked
            ? '连续输错 5 次密码，已触发 15 分钟冷却'
            : `密码错误（剩余 ${fail.remainingAttempts} 次）`,
        }),
      ]);
      if (fail.locked) {
        return jsonResponse(
          {
            error: '连续输错 5 次密码，已触发安全冷却 15 分钟，请稍后再试',
            retryAfterSec: fail.retryAfterSec,
          },
          429
        );
      }
      return jsonResponse(
        { error: `账号或密码错误（还剩 ${fail.remainingAttempts} 次机会，错满 5 次将冷却 15 分钟）` },
        401
      );
    }

    // Success: clear failure counters, update user login metadata, issue token
    await clearLoginLockout(env.NHP_SYNC_KV, username, clientMeta.ip);
    const now = Date.now();
    const updatedUser: StoredUserRecord = {
      ...record,
      lastLoginAt: now,
      lastLoginIp: clientMeta.ip,
      lastLoginCountry: clientMeta.country,
      lastLoginDevice: clientMeta.device,
      loginCount: (record.loginCount || 0) + 1,
    };
    await env.NHP_SYNC_KV.put(`auth:user:${username}`, JSON.stringify(updatedUser));

    const secret = await getSigningSecret(env);
    const token = await signAuthToken(
      { uid: updatedUser.uid, username: updatedUser.username, pwdVer: updatedUser.pwdVer, iat: now, exp: now + TOKEN_TTL_MS },
      secret
    );

    await Promise.all([
      bumpDailyStat(env.NHP_SYNC_KV, 'logins', username),
      recordAuditEvent(env.NHP_SYNC_KV, {
        type: 'login_ok',
        username,
        ip: clientMeta.ip,
        country: clientMeta.country,
        device: clientMeta.device,
        detail: `登录成功（累计第 ${updatedUser.loginCount} 次）`,
      }),
    ]);

    return jsonResponse({ ok: true, token, user: publicUser(updatedUser, env) }, 200);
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
    return jsonResponse({ ok: true, token: newToken, user: publicUser(updated, env) }, 200);
  }

  if (action === 'reset-password') {
    const username = normalizeUsername(body.username || '');
    const recoveryCode = String(body.recoveryCode || '').trim().toUpperCase();
    const newPassword = String(body.newPassword || '');
    const pErr = validatePassword(newPassword);
    if (pErr) return jsonResponse({ error: pErr }, 400);

    // Protect password reset endpoint with the same lockout check
    const lock = await checkLoginLockout(env.NHP_SYNC_KV, username, clientMeta.ip);
    if (lock.locked) {
      const mins = Math.max(1, Math.ceil(lock.retryAfterSec / 60));
      return jsonResponse({ error: `尝试过于频繁，请 ${mins} 分钟后再试` }, 429);
    }

    const raw = await env.NHP_SYNC_KV.get(`auth:user:${username}`);
    if (!raw) {
      await recordLoginFailure(env.NHP_SYNC_KV, username, clientMeta.ip);
      return jsonResponse({ error: '账号或恢复码错误' }, 401);
    }

    const record = JSON.parse(raw) as StoredUserRecord;
    const okRec = await verifySecretPBKDF2(recoveryCode, record.recoverySalt, record.recoveryHash);
    if (!okRec) {
      await recordLoginFailure(env.NHP_SYNC_KV, username, clientMeta.ip);
      return jsonResponse({ error: '账号或恢复码错误' }, 401);
    }

    await clearLoginLockout(env.NHP_SYNC_KV, username, clientMeta.ip);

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
      { ok: true, token, user: publicUser(updated, env), recoveryCode: newRecoveryCode },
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
