/**
 * Cloudflare Pages Function — /api/share
 * Stores privacy-sanitized newHomePage starter templates under short 8-char codes
 * in the same NHP_SYNC_KV namespace (prefixed with `share:`) for zero-friction sharing.
 */

interface KVNamespaceLike {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
}

interface Env {
  NHP_SYNC_KV?: KVNamespaceLike;
}

interface PagesContext {
  request: Request;
  env: Env;
}

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Max-Age': '86400',
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...CORS_HEADERS,
    },
  });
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
    // Keep share templates valid for 180 days
    await env.NHP_SYNC_KV.put(`share:${code}`, JSON.stringify(body.template), {
      expirationTtl: 180 * 24 * 60 * 60,
    });
    return jsonResponse({ ok: true, code }, 200);
  }

  return jsonResponse({ error: 'Method not allowed.' }, 405);
}
