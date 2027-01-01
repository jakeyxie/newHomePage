/**
 * Cloudflare Pages Function — /api/share
 * Stores privacy-sanitized newHomePage starter templates under short 8-char codes
 * in the same NHP_SYNC_KV namespace (prefixed with `share:`) for zero-friction sharing.
 * When registration invite gate is enabled, creating a new share link requires being logged in
 * so strangers cannot self-mint share links to bypass registration gating.
 */

import {
  CORS_HEADERS,
  getClientMeta,
  getRegisterGateConfig,
  jsonResponse,
  verifyAuthToken,
  type AuthEnv,
} from '../lib/authCrypto';
import { bumpDailyStat, recordAuditEvent } from '../lib/telemetry';

interface PagesContext {
  request: Request;
  env: AuthEnv;
}

function generateShortCode(): string {
  const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += alphabet[bytes[i] % alphabet.length];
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

  const url = new URL(request.url);

  if (request.method === 'GET') {
    const code = (url.searchParams.get('code') || '').trim().toLowerCase();
    if (!/^[a-z0-9]{6,16}$/.test(code)) {
      return jsonResponse({ error: 'Invalid share code.' }, 400);
    }
    const raw = await env.NHP_SYNC_KV.get(`share:${code}`);
    if (!raw) {
      return jsonResponse({ found: false }, 404);
    }
    try {
      return jsonResponse({ found: true, template: JSON.parse(raw) }, 200);
    } catch {
      return jsonResponse({ found: false }, 404);
    }
  }

  if (request.method === 'POST') {
    const authHeader = request.headers.get('Authorization') || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const verified = token ? await verifyAuthToken(token, env) : null;
    const gate = await getRegisterGateConfig(env);

    if (gate.enabled && !verified) {
      return jsonResponse(
        { error: '已开启注册邀请门禁，请先登录你的账号后再生成好友专属分享链接' },
        401
      );
    }

    const text = await request.text();
    if (text.length > 512 * 1024) {
      return jsonResponse({ error: 'Template exceeds 512 KB limit.' }, 413);
    }
    let body: { template?: Record<string, unknown> };
    try {
      body = JSON.parse(text) as { template?: Record<string, unknown> };
    } catch {
      return jsonResponse({ error: 'Invalid JSON.' }, 400);
    }
    if (!body?.template || body.template.schema !== 'newhomepage-share/v1') {
      return jsonResponse({ error: 'Invalid template schema.' }, 400);
    }

    const code = generateShortCode();
    await env.NHP_SYNC_KV.put(`share:${code}`, JSON.stringify(body.template), {
      expirationTtl: 180 * 24 * 60 * 60,
    });

    const clientMeta = getClientMeta(request);
    await Promise.all([
      bumpDailyStat(env.NHP_SYNC_KV, 'shareCreates', verified?.user.username),
      recordAuditEvent(env.NHP_SYNC_KV, {
        type: 'share_created',
        username: verified?.user.username || 'anonymous',
        ip: clientMeta.ip,
        country: clientMeta.country,
        device: clientMeta.device,
        detail: `生成好友邀请链接 (${code})`,
      }),
    ]);

    return jsonResponse({ ok: true, code }, 200);
  }

  return jsonResponse({ error: 'Method not allowed.' }, 405);
}
