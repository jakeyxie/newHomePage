/**
 * Cloudflare Pages Function — /api/sync
 * Supports BOTH:
 * 1) Account Login System: `Authorization: Bearer <authToken>` -> `sync:uid:<uid>`
 * 2) Legacy Sync Token:    `X-Sync-Token: <passphrase>`       -> `sync:<sha256>`
 * Includes automatic rolling cloud backups (`backup:uid:<uid>:*`) so accidental overwrites
 * can ALWAYS be recovered in 1 click, plus lightweight Admin telemetry.
 */

import {
  CORS_HEADERS,
  deriveLegacySyncKey,
  getClientMeta,
  jsonResponse,
  verifyAuthToken,
  type AuthEnv,
  type KVNamespaceLike,
  type StoredUserRecord,
} from '../lib/authCrypto';
import { extractStateMetrics, formatTodayUTC8, recordUserSyncActivity } from '../lib/telemetry';

interface PagesContext {
  request: Request;
  env: AuthEnv;
}

async function saveAutoBackupIfNeeded(
  kv: KVNamespaceLike,
  uid: string,
  prevRaw: string | null,
  nextSerializedLen: number
): Promise<void> {
  if (!prevRaw || prevRaw.length < 400) return;
  try {
    const prevParsed = JSON.parse(prevRaw) as { state?: unknown; updatedAt?: number };
    if (!prevParsed?.state) return;

    const today = formatTodayUTC8();
    const dayKey = `backup:uid:${uid}:day:${today}`;
    const latestKey = `backup:uid:${uid}:latest`;

    // Always capture a daily safety snapshot once per day (retained 45 days)
    const hasDay = await kv.get(dayKey);
    if (!hasDay) {
      await kv.put(dayKey, prevRaw, { expirationTtl: 45 * 24 * 60 * 60 });
    }

    // If payload shrank significantly (>25%) or previous snapshot was >15 min old, save pre-overwrite safety copy
    const significantDrop = prevRaw.length > 1500 && nextSerializedLen < prevRaw.length * 0.75;
    const prevAgeMs = Date.now() - (prevParsed.updatedAt || 0);
    if (significantDrop || prevAgeMs > 15 * 60 * 1000) {
      await kv.put(latestKey, prevRaw, { expirationTtl: 45 * 24 * 60 * 60 });
    }
    if (significantDrop) {
      const guardKey = `backup:uid:${uid}:guard:${Date.now()}`;
      await kv.put(guardKey, prevRaw, { expirationTtl: 45 * 24 * 60 * 60 });
    }
  } catch {
    // never block primary save
  }
}

export async function onRequest(context: PagesContext): Promise<Response> {
  const { request, env } = context;

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  if (request.method === 'HEAD') {
    return new Response(null, { status: 200, headers: CORS_HEADERS });
  }

  if (!env.NHP_SYNC_KV) {
    return jsonResponse(
      {
        error: 'KV namespace NHP_SYNC_KV is not bound yet. Bind it in Cloudflare Pages Settings -> Functions.',
      },
      500
    );
  }

  let kvKey = '';
  let authedUser: StoredUserRecord | null = null;
  const authHeader = request.headers.get('Authorization') || '';
  if (authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    const verified = await verifyAuthToken(bearer, env);
    if (!verified) {
      return jsonResponse({ error: '登录已失效或密码已更改，请重新登录' }, 401);
    }
    authedUser = verified.user;
    kvKey = `sync:uid:${verified.user.uid}`;
  } else {
    const token = request.headers.get('X-Sync-Token')?.trim() || '';
    if (token.length < 6) {
      return jsonResponse({ error: '请登录账号或提供至少 6 位同步口令' }, 401);
    }
    kvKey = await deriveLegacySyncKey(token, env.NHP_ADMIN_SALT || 'newhomepage-default-salt');
  }

  const clientMeta = getClientMeta(request);
  const url = new URL(request.url);

  // List personal cloud snapshots (?backups=1) for logged-in account
  if (request.method === 'GET' && url.searchParams.get('backups') === '1') {
    if (!authedUser) {
      return jsonResponse({ error: '请先登录账号查看云端历史快照' }, 401);
    }
    const prefix = `backup:uid:${authedUser.uid}:`;
    const listRes = await env.NHP_SYNC_KV.list({ prefix, limit: 30 });
    const raws = await Promise.all(listRes.keys.map((k) => env.NHP_SYNC_KV!.get(k.name)));
    const backups = listRes.keys
      .map((k, idx) => {
        const raw = raws[idx];
        if (!raw) return null;
        try {
          const parsed = JSON.parse(raw) as { state?: { data?: { meals?: { dailyLogs?: Record<string, unknown> } } }; updatedAt?: number };
          const metrics = extractStateMetrics(parsed.state);
          const mealDays = Object.keys(parsed.state?.data?.meals?.dailyLogs || {}).length;
          return {
            key: k.name,
            label: k.name.replace(prefix, ''),
            updatedAt: parsed.updatedAt || 0,
            bytes: raw.length,
            boardCount: metrics.boardCount,
            cardCount: metrics.cardCount,
            todoCount: metrics.todoCount,
            focusMinutesTotal: metrics.focusMinutesTotal,
            mealDays,
          };
        } catch {
          return null;
        }
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x))
      .sort((a, b) => b.updatedAt - a.updatedAt);

    return jsonResponse({ ok: true, backups }, 200);
  }

  // Restore a specific personal cloud snapshot
  if (request.method === 'POST') {
    if (!authedUser) {
      return jsonResponse({ error: '请先登录账号' }, 401);
    }
    let body: { action?: string; key?: string };
    try {
      body = (await request.json()) as { action?: string; key?: string };
    } catch {
      return jsonResponse({ error: 'Invalid JSON.' }, 400);
    }
    if (body.action === 'restore-backup' && body.key) {
      const expectedPrefix = `backup:uid:${authedUser.uid}:`;
      if (!body.key.startsWith(expectedPrefix)) {
        return jsonResponse({ error: '无权访问该快照' }, 403);
      }
      const raw = await env.NHP_SYNC_KV.get(body.key);
      if (!raw) return jsonResponse({ error: '未找到该云端快照' }, 404);
      const parsed = JSON.parse(raw) as { state?: Record<string, unknown> };
      if (!parsed?.state) return jsonResponse({ error: '快照内容损坏' }, 400);

      const now = Date.now();
      const restored = { ...parsed.state, updatedAt: now };
      await env.NHP_SYNC_KV.put(kvKey, JSON.stringify({ state: restored, updatedAt: now }));
      return jsonResponse({ ok: true, state: restored, updatedAt: now }, 200);
    }
    return jsonResponse({ error: 'Unknown action.' }, 400);
  }

  if (request.method === 'GET') {
    const metaOnly = url.searchParams.get('meta') === '1';
    const raw = await env.NHP_SYNC_KV.get(kvKey);
    if (!raw) {
      return jsonResponse({ found: false, updatedAt: 0 }, 200);
    }
    try {
      const parsed = JSON.parse(raw) as { state: unknown; updatedAt: number };
      if (metaOnly) {
        return jsonResponse({ found: true, updatedAt: parsed.updatedAt || 0 }, 200);
      }
      if (authedUser) {
        await recordUserSyncActivity(env, {
          uid: authedUser.uid,
          username: authedUser.username,
          displayName: authedUser.displayName,
          kind: 'get',
          meta: clientMeta,
          stateObj: parsed.state,
          payloadBytes: raw.length,
        });
      }
      return jsonResponse({ found: true, state: parsed.state, updatedAt: parsed.updatedAt }, 200);
    } catch {
      return jsonResponse({ found: false, updatedAt: 0 }, 200);
    }
  }

  if (request.method === 'PUT') {
    const text = await request.text();
    if (text.length > 5 * 1024 * 1024) {
      return jsonResponse({ error: 'Payload exceeds 5 MB limit.' }, 413);
    }

    let body: { state?: { updatedAt?: number }; updatedAt?: number };
    try {
      body = JSON.parse(text) as { state?: { updatedAt?: number }; updatedAt?: number };
    } catch {
      return jsonResponse({ error: 'Invalid JSON body.' }, 400);
    }

    if (!body.state || typeof body.state !== 'object') {
      return jsonResponse({ error: 'Missing state object.' }, 400);
    }

    // Refuse overwriting real cloud data with an unedited brand-new default state (updatedAt <= 0)
    const incomingTs = typeof body.updatedAt === 'number' ? body.updatedAt : body.state.updatedAt || 0;
    const prevRaw = await env.NHP_SYNC_KV.get(kvKey);
    if (prevRaw && incomingTs <= 0) {
      return jsonResponse({ error: 'Refused to overwrite existing cloud data with unedited default state.' }, 409);
    }

    const updatedAt = incomingTs > 0 ? incomingTs : Date.now();
    const serialized = JSON.stringify({ state: body.state, updatedAt });

    if (authedUser && prevRaw) {
      await saveAutoBackupIfNeeded(env.NHP_SYNC_KV, authedUser.uid, prevRaw, serialized.length);
    }

    await env.NHP_SYNC_KV.put(kvKey, serialized);

    if (authedUser) {
      await recordUserSyncActivity(env, {
        uid: authedUser.uid,
        username: authedUser.username,
        displayName: authedUser.displayName,
        kind: 'put',
        meta: clientMeta,
        stateObj: body.state,
        payloadBytes: serialized.length,
      });
    }
    return jsonResponse({ ok: true, updatedAt }, 200);
  }

  return jsonResponse({ error: 'Method not allowed.' }, 405);
}
