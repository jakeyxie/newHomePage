/**
 * Cloudflare Pages Function — /api/admin/*
 * Admin-only traffic, user activity, security audit, and invite-gate management API.
 */

import {
  clearLoginLockout,
  CORS_HEADERS,
  generateRegisterCode,
  getClientMeta,
  getRegisterGateConfig,
  isAdminUser,
  jsonResponse,
  maskSecret,
  verifyAuthToken,
  type AuthEnv,
  type LockoutRecord,
  type StoredUserRecord,
} from '../lib/authCrypto';
import {
  emptyDailyStat,
  extractStateMetrics,
  formatTodayUTC8,
  recordAuditEvent,
  type AuditEvent,
  type DailyTrafficStat,
  type UserUsageStats,
} from '../lib/telemetry';

interface PagesContext {
  request: Request;
  env: AuthEnv;
}

function extractBearer(request: Request): string {
  const h = request.headers.get('Authorization') || '';
  return h.startsWith('Bearer ') ? h.slice(7).trim() : '';
}

function getLastNDaysUTC8(n: number): string[] {
  const out: string[] = [];
  const now = Date.now();
  for (let i = n - 1; i >= 0; i--) {
    out.push(formatTodayUTC8(now - i * 24 * 60 * 60 * 1000));
  }
  return out;
}

export async function onRequest(context: PagesContext): Promise<Response> {
  const { request, env } = context;

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  if (!env.NHP_SYNC_KV) {
    return jsonResponse({ error: 'KV namespace NHP_SYNC_KV is not bound.' }, 500);
  }

  const token = extractBearer(request);
  const verified = token ? await verifyAuthToken(token, env) : null;
  if (!verified) {
    return jsonResponse({ error: '请先登录管理员账号' }, 401);
  }
  if (!isAdminUser(verified.user.username, env, verified.user)) {
    return jsonResponse({ error: '无管理员权限（仅限系统管理员访问）' }, 403);
  }

  const kv = env.NHP_SYNC_KV;
  const url = new URL(request.url);
  const action = url.pathname.replace(/^\/api\/admin\/?/, '').replace(/\/+$/, '');
  const clientMeta = getClientMeta(request);

  if ((action === '' || action === 'overview') && request.method === 'GET') {
    const [userKeysRes, shareKeysRes, lockKeysRes, eventsRaw, gate] = await Promise.all([
      kv.list({ prefix: 'auth:user:', limit: 200 }),
      kv.list({ prefix: 'share:', limit: 200 }),
      kv.list({ prefix: 'ratelimit:login:', limit: 200 }),
      kv.get('stats:events'),
      getRegisterGateConfig(env),
    ]);

    const days = getLastNDaysUTC8(14);
    const dailyRawList = await Promise.all(days.map((d) => kv.get(`stats:daily:${d}`)));
    const dailyStats = days.map((date, idx) => {
      const raw = dailyRawList[idx];
      const parsed: DailyTrafficStat = raw
        ? { ...emptyDailyStat(date), ...(JSON.parse(raw) as Partial<DailyTrafficStat>) }
        : emptyDailyStat(date);
      return {
        date: parsed.date,
        logins: parsed.logins || 0,
        loginFails: parsed.loginFails || 0,
        lockouts: parsed.lockouts || 0,
        registrations: parsed.registrations || 0,
        registerBlocked: parsed.registerBlocked || 0,
        syncPuts: parsed.syncPuts || 0,
        syncGets: parsed.syncGets || 0,
        aiBalanceCalls: parsed.aiBalanceCalls || 0,
        shareCreates: parsed.shareCreates || 0,
        activeUsers: parsed.activeUsers || [],
        activeUserCount: (parsed.activeUsers || []).length,
      };
    });

    // Load active lockout entries
    const now = Date.now();
    const lockedUsernames = new Set<string>();
    let activeLockoutsCount = 0;
    const lockRaws = await Promise.all(lockKeysRes.keys.map((k) => kv.get(k.name)));
    lockKeysRes.keys.forEach((k, idx) => {
      const raw = lockRaws[idx];
      if (!raw) return;
      try {
        const rec = JSON.parse(raw) as LockoutRecord;
        if (rec.lockedUntil > now) {
          activeLockoutsCount++;
          if (k.name.startsWith('ratelimit:login:user:')) {
            lockedUsernames.add(k.name.replace('ratelimit:login:user:', ''));
          }
        }
      } catch {
        // ignore
      }
    });

    // Load user profiles + activity stats (fallback to sync payload metadata if stats:user not written yet)
    const userRaws = await Promise.all(userKeysRes.keys.map((k) => kv.get(k.name)));
    const userRecords: StoredUserRecord[] = userRaws
      .map((raw) => {
        if (!raw) return null;
        try {
          return JSON.parse(raw) as StoredUserRecord;
        } catch {
          return null;
        }
      })
      .filter((u): u is StoredUserRecord => Boolean(u));

    const userStatsRaws = await Promise.all(
      userRecords.map((u) => kv.get(`stats:user:${u.uid}`))
    );

    const users = await Promise.all(
      userRecords.map(async (u, idx) => {
        let st: UserUsageStats | null = null;
        if (userStatsRaws[idx]) {
          try {
            st = JSON.parse(userStatsRaws[idx]!) as UserUsageStats;
          } catch {
            st = null;
          }
        }

        // One-time bootstrap read of existing sync payload size/counts if stats:user hasn't recorded yet
        let boardCount = st?.boardCount ?? 0;
        let cardCount = st?.cardCount ?? 0;
        let todoCount = st?.todoCount ?? 0;
        let focusMinutesTotal = st?.focusMinutesTotal ?? 0;
        let payloadBytes = st?.payloadBytes ?? 0;
        let lastSyncUpdatedAt = 0;

        if (!st) {
          const syncRaw = await kv.get(`sync:uid:${u.uid}`);
          if (syncRaw) {
            payloadBytes = syncRaw.length;
            try {
              const parsed = JSON.parse(syncRaw) as { state?: unknown; updatedAt?: number };
              lastSyncUpdatedAt = parsed.updatedAt || 0;
              const m = extractStateMetrics(parsed.state);
              boardCount = m.boardCount;
              cardCount = m.cardCount;
              todoCount = m.todoCount;
              focusMinutesTotal = m.focusMinutesTotal;
            } catch {
              // ignore
            }
          }
        }

        return {
          uid: u.uid,
          username: u.username,
          displayName: u.displayName,
          isAdmin: isAdminUser(u.username, env, u),
          disabled: Boolean(u.disabled),
          createdAt: u.createdAt,
          registeredVia: u.registeredVia || 'legacy',
          loginCount: u.loginCount || 0,
          lastLoginAt: u.lastLoginAt || 0,
          lastLoginIp: u.lastLoginIp || st?.lastIp || '',
          lastLoginCountry: u.lastLoginCountry || st?.lastCountry || '',
          lastLoginDevice: u.lastLoginDevice || st?.lastDevice || '',
          lastActiveAt: Math.max(u.lastLoginAt || 0, st?.lastActiveAt || 0, lastSyncUpdatedAt),
          syncPuts: st?.syncPuts || 0,
          syncGets: st?.syncGets || 0,
          boardCount,
          cardCount,
          todoCount,
          focusMinutesTotal,
          payloadBytes,
          isLocked: lockedUsernames.has(u.username),
        };
      })
    );

    users.sort((a, b) => (b.lastActiveAt || b.createdAt) - (a.lastActiveAt || a.createdAt));

    const recentEvents: AuditEvent[] = eventsRaw ? (JSON.parse(eventsRaw) as AuditEvent[]) : [];
    const todayStat = dailyStats[dailyStats.length - 1];
    const active7dSet = new Set<string>();
    dailyStats.slice(-7).forEach((d) => d.activeUsers.forEach((u) => active7dSet.add(u)));

    const totalStorageBytes = users.reduce((sum, u) => sum + (u.payloadBytes || 0), 0);
    const totalRequests14d = dailyStats.reduce(
      (sum, d) =>
        sum + d.logins + d.loginFails + d.registrations + d.syncPuts + d.syncGets + d.aiBalanceCalls + d.shareCreates,
      0
    );

    return jsonResponse({
      ok: true,
      generatedAt: now,
      summary: {
        totalUsers: users.length,
        activeUsersToday: todayStat?.activeUserCount || 0,
        activeUsers7d: active7dSet.size,
        loginsToday: todayStat?.logins || 0,
        syncOpsToday: (todayStat?.syncPuts || 0) + (todayStat?.syncGets || 0),
        blockedToday:
          (todayStat?.loginFails || 0) +
          (todayStat?.lockouts || 0) +
          (todayStat?.registerBlocked || 0),
        totalRequests14d,
        totalStorageBytes,
        activeShareLinks: shareKeysRes.keys.length,
        activeLockoutsCount,
      },
      security: {
        registerGateEnabled: gate.enabled,
        registerCodeSource: gate.source,
        registerCodeMasked: maskSecret(gate.code),
        registerCodePlain: gate.code,
        maxLoginAttempts: 5,
        lockoutMinutes: 15,
      },
      dailyStats,
      users,
      recentEvents: recentEvents.slice(0, 80),
    });
  }

  if (action === 'register-code' && request.method === 'POST') {
    let body: { enabled?: boolean; code?: string; regenerate?: boolean };
    try {
      body = (await request.json()) as { enabled?: boolean; code?: string; regenerate?: boolean };
    } catch {
      return jsonResponse({ error: '请求格式错误' }, 400);
    }

    const current = await getRegisterGateConfig(env);
    const nextCode = body.regenerate
      ? generateRegisterCode()
      : String(body.code ?? current.code).trim().toUpperCase();
    const nextEnabled = typeof body.enabled === 'boolean' ? body.enabled : current.enabled;

    if (nextEnabled && nextCode.length < 4) {
      return jsonResponse({ error: '开启邀请码门禁时，邀请码至少需要 4 位字符' }, 400);
    }

    await kv.put(
      'sys:register_code_override',
      JSON.stringify({ enabled: nextEnabled, code: nextCode, updatedAt: Date.now() })
    );

    await recordAuditEvent(kv, {
      type: 'admin_action',
      username: verified.user.username,
      ip: clientMeta.ip,
      country: clientMeta.country,
      device: clientMeta.device,
      detail: nextEnabled ? `更新注册邀请码门禁（已开启）` : '临时关闭注册邀请码门禁',
    });

    return jsonResponse({
      ok: true,
      registerGateEnabled: nextEnabled,
      registerCodePlain: nextCode,
      registerCodeMasked: maskSecret(nextCode),
    });
  }

  if (action === 'user-status' && request.method === 'POST') {
    let body: { username?: string; action?: 'disable' | 'enable' | 'unlock' };
    try {
      body = (await request.json()) as { username?: string; action?: 'disable' | 'enable' | 'unlock' };
    } catch {
      return jsonResponse({ error: '请求格式错误' }, 400);
    }

    const target = String(body.username || '').trim().toLowerCase();
    if (!target) return jsonResponse({ error: '缺少目标账号' }, 400);

    if (body.action === 'unlock') {
      await clearLoginLockout(kv, target);
      await recordAuditEvent(kv, {
        type: 'admin_action',
        username: verified.user.username,
        ip: clientMeta.ip,
        country: clientMeta.country,
        device: clientMeta.device,
        detail: `解除账号 ${target} 的登录冷却锁定`,
      });
      return jsonResponse({ ok: true, message: `已解除 ${target} 的登录锁定` });
    }

    if (target === verified.user.username) {
      return jsonResponse({ error: '不能禁用当前管理员自己的账号' }, 400);
    }

    const raw = await kv.get(`auth:user:${target}`);
    if (!raw) return jsonResponse({ error: '未找到该用户' }, 404);
    const rec = JSON.parse(raw) as StoredUserRecord;
    const disabled = body.action === 'disable';
    const updated: StoredUserRecord = {
      ...rec,
      disabled,
      pwdVer: disabled ? rec.pwdVer + 1 : rec.pwdVer,
    };
    await kv.put(`auth:user:${target}`, JSON.stringify(updated));

    await recordAuditEvent(kv, {
      type: 'admin_action',
      username: verified.user.username,
      ip: clientMeta.ip,
      country: clientMeta.country,
      device: clientMeta.device,
      detail: `${disabled ? '禁用' : '恢复启用'}账号 ${target}`,
    });

    return jsonResponse({ ok: true, disabled });
  }

  return jsonResponse({ error: 'Unknown admin endpoint.' }, 404);
}
