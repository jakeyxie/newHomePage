/**
 * Cloudflare Pages Function — /api/sync
 * Supports BOTH:
 * 1) Account Login System: `Authorization: Bearer <authToken>` -> `sync:uid:<uid>`
 * 2) Legacy Sync Token:    `X-Sync-Token: <passphrase>`       -> `sync:<sha256>`
 * Also captures lightweight KV-friendly user usage & traffic metrics for Admin Dashboard.
 */

import {
  CORS_HEADERS,
  deriveLegacySyncKey,
  getClientMeta,
  jsonResponse,
  verifyAuthToken,
  type AuthEnv,
  type StoredUserRecord,
} from '../lib/authCrypto';
import { recordUserSyncActivity } from '../lib/telemetry';

interface PagesContext {
  request: Request;
  env: AuthEnv;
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

  if (request.method === 'GET') {
    const url = new URL(request.url);
    const metaOnly = url.searchParams.get('meta') === '1';
    const raw = await env.NHP_SYNC_KV.get(kvKey);
    if (!raw) {
      return jsonResponse({ found: false, updatedAt: 0 }, 200);
    }
    try {
      const parsed = JSON.parse(raw) as { state: unknown; updatedAt: number };
      if (metaOnly) {
        // High-frequency 25s heartbeat: NEVER write telemetry here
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

    let body: { state?: unknown; updatedAt?: number };
    try {
      body = JSON.parse(text) as { state?: unknown; updatedAt?: number };
    } catch {
      return jsonResponse({ error: 'Invalid JSON body.' }, 400);
    }

    if (!body.state || typeof body.state !== 'object') {
      return jsonResponse({ error: 'Missing state object.' }, 400);
    }

    const updatedAt = typeof body.updatedAt === 'number' ? body.updatedAt : Date.now();
    const serialized = JSON.stringify({ state: body.state, updatedAt });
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
