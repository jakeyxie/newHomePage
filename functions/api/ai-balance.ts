/**
 * Cloudflare Pages Function — /api/ai-balance
 * Stateless, zero-storage HTTPS balance proxy for AI providers (DeepSeek, OpenRouter,
 * Moonshot/Kimi, SiliconFlow, New API / One API relays) to avoid browser CORS blocks.
 * Strictly blocks non-HTTPS, localhost, and private/metadata IP ranges (SSRF protection).
 */

import { CORS_HEADERS, jsonResponse, type AuthEnv } from '../lib/authCrypto';
import { bumpDailyStat } from '../lib/telemetry';

interface PagesContext {
  request: Request;
  env?: AuthEnv;
}

interface BalanceRequest {
  providerType?: string;
  baseUrl?: string;
  apiKey?: string;
  userId?: string;
}

function isSafePublicHttpsUrl(raw: string): URL | null {
  try {
    const u = new URL(raw);
    if (u.protocol !== 'https:') return null;
    const host = u.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host.endsWith('.localhost') ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host.startsWith('[') ||
      /^127\./.test(host) ||
      /^10\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^169\.254\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
      /^100\.(6[4-9]|[7-9]\d|1[0-1]\d|12[0-7])\./.test(host)
    ) {
      return null;
    }
    return u;
  } catch {
    return null;
  }
}

async function fetchJsonWithTimeout(
  url: string,
  headers: Record<string, string>,
  timeoutMs = 10000
): Promise<{ status: number; ok: boolean; json: Record<string, unknown> | null }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers,
      signal: controller.signal,
    });
    const text = await res.text();
    let json: Record<string, unknown> | null = null;
    try {
      json = JSON.parse(text) as Record<string, unknown>;
    } catch {
      json = null;
    }
    return { status: res.status, ok: res.ok, json };
  } finally {
    clearTimeout(timer);
  }
}

export async function onRequest(context: PagesContext): Promise<Response> {
  const { request, env } = context;

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  if (request.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed.' }, 405);
  }

  let body: BalanceRequest;
  try {
    body = (await request.json()) as BalanceRequest;
  } catch {
    return jsonResponse({ error: '请求格式错误' }, 400);
  }

  const providerType = String(body.providerType || '').trim().toLowerCase();
  const apiKey = String(body.apiKey || '').trim();
  const userId = String(body.userId || '').trim();

  if (!apiKey || apiKey.length < 6 || apiKey.length > 512) {
    return jsonResponse({ error: '请提供有效的 API Key' }, 400);
  }

  if (env?.NHP_SYNC_KV) {
    await bumpDailyStat(env.NHP_SYNC_KV, 'aiBalanceCalls');
  }

  const authHeaders: Record<string, string> = {
    Authorization: `Bearer ${apiKey}`,
    Accept: 'application/json',
    'User-Agent': 'newHomePage-BalanceCheck/1.0',
  };

  try {
    if (providerType === 'deepseek') {
      const r = await fetchJsonWithTimeout('https://api.deepseek.com/user/balance', authHeaders);
      if (!r.ok) {
        return jsonResponse({ error: `DeepSeek 返回错误 (${r.status})，请检查 API Key` }, r.status >= 400 && r.status < 500 ? r.status : 502);
      }
      const infos = (r.json?.balance_infos as Array<{ currency?: string; total_balance?: string }> | undefined) || [];
      const primary = infos[0];
      if (!primary) return jsonResponse({ error: 'DeepSeek 未返回余额信息' }, 502);
      return jsonResponse({
        ok: true,
        balance: Number(primary.total_balance) || 0,
        currency: primary.currency || 'CNY',
      });
    }

    if (providerType === 'openrouter') {
      const r = await fetchJsonWithTimeout('https://openrouter.ai/api/v1/credits', authHeaders);
      if (!r.ok) {
        return jsonResponse({ error: `OpenRouter 返回错误 (${r.status})，请检查 API Key` }, r.status >= 400 && r.status < 500 ? r.status : 502);
      }
      const d = (r.json?.data as { total_credits?: number; total_usage?: number } | undefined) || {};
      const total = Number(d.total_credits ?? 0);
      const used = Number(d.total_usage ?? 0);
      return jsonResponse({
        ok: true,
        balance: Math.max(0, Number((total - used).toFixed(4))),
        used: Number(used.toFixed(4)),
        total: Number(total.toFixed(4)),
        currency: 'USD',
      });
    }

    if (providerType === 'moonshot') {
      const r = await fetchJsonWithTimeout('https://api.moonshot.cn/v1/users/me/balance', authHeaders);
      if (!r.ok) {
        return jsonResponse({ error: `Moonshot 返回错误 (${r.status})，请检查 API Key` }, r.status >= 400 && r.status < 500 ? r.status : 502);
      }
      const d = (r.json?.data as { available_balance?: number } | undefined) || {};
      return jsonResponse({
        ok: true,
        balance: Number(d.available_balance ?? 0),
        currency: 'CNY',
      });
    }

    if (providerType === 'siliconflow') {
      const r = await fetchJsonWithTimeout('https://api.siliconflow.cn/v1/user/info', authHeaders);
      if (!r.ok) {
        return jsonResponse({ error: `硅基流动返回错误 (${r.status})，请检查 API Key` }, r.status >= 400 && r.status < 500 ? r.status : 502);
      }
      const d = (r.json?.data as { totalBalance?: string | number; balance?: string | number } | undefined) || {};
      const rawBal = d.totalBalance ?? d.balance ?? 0;
      return jsonResponse({
        ok: true,
        balance: Number(rawBal) || 0,
        currency: 'CNY',
      });
    }

    if (providerType === 'newapi') {
      const rawBase = String(body.baseUrl || '').trim().replace(/\/+$/, '').replace(/\/v1$/, '');
      const safe = isSafePublicHttpsUrl(rawBase);
      if (!safe) {
        return jsonResponse({ error: '中转站必须为有效的公网 HTTPS 域名' }, 400);
      }
      const base = `${safe.origin}${safe.pathname.replace(/\/+$/, '')}`;
      const relayHeaders: Record<string, string> = { ...authHeaders };
      if (userId) relayHeaders['New-Api-User'] = userId;

      // Try standard OpenAI/One-API billing subscription endpoint first
      const sub = await fetchJsonWithTimeout(`${base}/v1/dashboard/billing/subscription`, relayHeaders);
      if (sub.ok && sub.json) {
        const total = Number(sub.json.hard_limit_usd ?? sub.json.system_hard_limit_usd ?? 0);
        const end = new Date();
        const start = new Date(end.getTime() - 90 * 24 * 60 * 60 * 1000);
        const fmt = (dt: Date) => dt.toISOString().slice(0, 10);
        let used = 0;
        const usage = await fetchJsonWithTimeout(
          `${base}/v1/dashboard/billing/usage?start_date=${fmt(start)}&end_date=${fmt(end)}`,
          relayHeaders
        );
        if (usage.ok && usage.json) {
          used = Number(usage.json.total_usage ?? 0) / 100;
        }
        return jsonResponse({
          ok: true,
          balance: Math.max(0, Number((total - used).toFixed(4))),
          used: Number(used.toFixed(4)),
          total: Number(total.toFixed(4)),
          currency: 'USD',
        });
      }

      // Fallback: New API /api/user/self endpoint (when user passes Access Token + New-Api-User)
      const self = await fetchJsonWithTimeout(`${base}/api/user/self`, relayHeaders);
      if (self.ok && self.json) {
        const d = (self.json.data as { quota?: number; used_quota?: number } | undefined) || {};
        if (typeof d.quota === 'number') {
          // One API / New API default quota_per_unit = 500000 per $1
          const balanceUsd = Number((d.quota / 500000).toFixed(4));
          const usedUsd = typeof d.used_quota === 'number' ? Number((d.used_quota / 500000).toFixed(4)) : null;
          return jsonResponse({
            ok: true,
            balance: balanceUsd,
            used: usedUsd,
            total: usedUsd !== null ? Number((balanceUsd + usedUsd).toFixed(4)) : null,
            currency: 'USD',
          });
        }
      }

      return jsonResponse(
        { error: `中转站查询失败 (HTTP ${sub.status})，请确认域名、Key 或 New-Api-User` },
        sub.status >= 400 && sub.status < 500 ? sub.status : 502
      );
    }

    return jsonResponse({ error: '不支持的服务商类型' }, 400);
  } catch (err) {
    const msg = err instanceof Error && err.name === 'AbortError' ? '查询超时，请稍后重试' : '上游余额接口暂不可达';
    return jsonResponse({ error: msg }, 502);
  }
}
