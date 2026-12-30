import type { AIQuotaItem, AIQuotaProviderType } from '../types';
import { resolveShareOrigin } from './shareService';

export interface BalanceQueryResult {
  balance: number;
  used?: number | null;
  total?: number | null;
  currency: string;
}

export interface ProviderPreset {
  type: AIQuotaProviderType;
  label: string;
  defaultName: string;
  defaultCurrency: string;
  needsBaseUrl?: boolean;
  needsKey: boolean;
  hint: string;
}

export const AI_PROVIDER_PRESETS: ProviderPreset[] = [
  {
    type: 'deepseek',
    label: 'DeepSeek',
    defaultName: 'DeepSeek API',
    defaultCurrency: 'CNY',
    needsKey: true,
    hint: '直连 /user/balance 实时查人民币/美元余额',
  },
  {
    type: 'openrouter',
    label: 'OpenRouter',
    defaultName: 'OpenRouter',
    defaultCurrency: 'USD',
    needsKey: true,
    hint: '查询 Credits 总额与已用额度 (USD)',
  },
  {
    type: 'moonshot',
    label: 'Kimi / Moonshot',
    defaultName: 'Moonshot Kimi',
    defaultCurrency: 'CNY',
    needsKey: true,
    hint: '实时查月之暗面可用余额与代金券',
  },
  {
    type: 'siliconflow',
    label: '硅基流动',
    defaultName: 'SiliconFlow',
    defaultCurrency: 'CNY',
    needsKey: true,
    hint: '查询硅基流动账户总余额 (CNY)',
  },
  {
    type: 'newapi',
    label: 'New API / One API',
    defaultName: 'API 中转站',
    defaultCurrency: 'USD',
    needsBaseUrl: true,
    needsKey: true,
    hint: '兼容 OpenAI Billing 与 New API 额度接口',
  },
  {
    type: 'manual',
    label: '手动额度追踪',
    defaultName: 'Claude / Gemini 套餐',
    defaultCurrency: '%',
    needsKey: false,
    hint: '适合 Claude、Antigravity、ChatGPT 等订阅制额度与重置倒计时',
  },
];

async function queryDirectly(item: AIQuotaItem, apiKey: string): Promise<BalanceQueryResult> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${apiKey}`,
    Accept: 'application/json',
  };

  if (item.providerType === 'deepseek') {
    const res = await fetch('https://api.deepseek.com/user/balance', { headers });
    if (!res.ok) throw new Error(`DeepSeek HTTP ${res.status}`);
    const data = (await res.json()) as {
      balance_infos?: Array<{ currency: string; total_balance: string }>;
    };
    const info = data.balance_infos?.[0];
    if (!info) throw new Error('未返回余额字段');
    return {
      balance: Number(info.total_balance) || 0,
      currency: info.currency || 'CNY',
    };
  }

  if (item.providerType === 'openrouter') {
    const res = await fetch('https://openrouter.ai/api/v1/credits', { headers });
    if (!res.ok) throw new Error(`OpenRouter HTTP ${res.status}`);
    const data = (await res.json()) as {
      data?: { total_credits?: number; total_usage?: number };
    };
    const total = Number(data.data?.total_credits ?? 0);
    const used = Number(data.data?.total_usage ?? 0);
    return {
      balance: Math.max(0, Number((total - used).toFixed(4))),
      used: Number(used.toFixed(4)),
      total: Number(total.toFixed(4)),
      currency: 'USD',
    };
  }

  if (item.providerType === 'moonshot') {
    const res = await fetch('https://api.moonshot.cn/v1/users/me/balance', { headers });
    if (!res.ok) throw new Error(`Moonshot HTTP ${res.status}`);
    const data = (await res.json()) as {
      data?: { available_balance?: number };
    };
    return {
      balance: Number(data.data?.available_balance ?? 0),
      currency: 'CNY',
    };
  }

  if (item.providerType === 'siliconflow') {
    const res = await fetch('https://api.siliconflow.cn/v1/user/info', { headers });
    if (!res.ok) throw new Error(`SiliconFlow HTTP ${res.status}`);
    const data = (await res.json()) as {
      data?: { totalBalance?: string | number; balance?: string | number };
    };
    const rawBal = data.data?.totalBalance ?? data.data?.balance ?? 0;
    return {
      balance: Number(rawBal) || 0,
      currency: 'CNY',
    };
  }

  if (item.providerType === 'newapi') {
    const base = (item.baseUrl || '').trim().replace(/\/+$/, '').replace(/\/v1$/, '');
    if (!base) throw new Error('请填写中转站域名（如 https://api.example.com）');
    const subRes = await fetch(`${base}/v1/dashboard/billing/subscription`, { headers });
    if (!subRes.ok) throw new Error(`中转站 HTTP ${subRes.status}`);
    const subJson = (await subRes.json()) as { hard_limit_usd?: number; system_hard_limit_usd?: number };
    const total = Number(subJson.hard_limit_usd ?? subJson.system_hard_limit_usd ?? 0);

    const end = new Date();
    const start = new Date(end.getTime() - 90 * 24 * 60 * 60 * 1000);
    const fmt = (d: Date) => d.toISOString().slice(0, 10);
    let used = 0;
    try {
      const uRes = await fetch(
        `${base}/v1/dashboard/billing/usage?start_date=${fmt(start)}&end_date=${fmt(end)}`,
        { headers }
      );
      if (uRes.ok) {
        const uJson = (await uRes.json()) as { total_usage?: number };
        used = Number(uJson.total_usage ?? 0) / 100;
      }
    } catch {
      // ignore usage endpoint failure
    }
    return {
      balance: Math.max(0, Number((total - used).toFixed(4))),
      used: Number(used.toFixed(4)),
      total: Number(total.toFixed(4)),
      currency: item.currency || 'USD',
    };
  }

  throw new Error('不支持的查询类型');
}

export async function fetchProviderBalance(
  item: AIQuotaItem,
  apiKey: string,
  cloudOriginHint?: string
): Promise<BalanceQueryResult> {
  if (!apiKey.trim()) {
    throw new Error('请先填入本机 API Key');
  }

  const origin = resolveShareOrigin(cloudOriginHint);
  // Prefer stateless Cloudflare Pages proxy to avoid browser CORS blocks on third-party AI APIs
  if (origin) {
    try {
      const proxyRes = await fetch(`${origin}/api/ai-balance`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          providerType: item.providerType,
          baseUrl: item.baseUrl || '',
          apiKey: apiKey.trim(),
          userId: item.userId || '',
        }),
      });
      const json = (await proxyRes.json()) as {
        ok?: boolean;
        error?: string;
        balance?: number;
        used?: number | null;
        total?: number | null;
        currency?: string;
      };
      if (proxyRes.ok && json.ok && typeof json.balance === 'number') {
        return {
          balance: json.balance,
          used: json.used ?? null,
          total: json.total ?? null,
          currency: json.currency || item.currency || 'USD',
        };
      }
      if (json.error && proxyRes.status < 500) {
        throw new Error(json.error);
      }
    } catch (err) {
      // If server returned an explicit API error (401/403/invalid key), surface it directly
      if (err instanceof Error && /(401|403|Key|无效|错误|域名|HTTPS)/i.test(err.message)) {
        throw err;
      }
      // Otherwise fallback to direct fetch (e.g. local dev server without Functions)
    }
  }

  return queryDirectly(item, apiKey.trim());
}
