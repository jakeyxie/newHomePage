import type { PersistedAppState, SyncConfig } from '../../types';
import { DEFAULT_CLOUD_ORIGIN } from '../shareService';
import type { RemoteSyncPayload, SyncProvider } from './types';

function normalizeEndpoint(endpoint: string): string {
  const trimmed = endpoint.trim().replace(/\/+$/, '');
  if (!trimmed) {
    // Same-origin mode when deployed directly on Cloudflare Pages (ideal for iOS PWA)
    if (
      typeof window !== 'undefined' &&
      window.location.protocol.startsWith('http') &&
      !window.location.hostname.includes('localhost')
    ) {
      return `${window.location.origin}/api/sync`;
    }
    if (DEFAULT_CLOUD_ORIGIN) {
      return `${DEFAULT_CLOUD_ORIGIN}/api/sync`;
    }
    return '';
  }
  if (trimmed.endsWith('/api/sync')) return trimmed;
  return `${trimmed}/api/sync`;
}

export class CloudflareSyncProvider implements SyncProvider {
  readonly id = 'cloudflare';
  readonly label = 'Cloudflare Pages + KV';
  private config: SyncConfig;

  constructor(config: SyncConfig) {
    this.config = config;
  }

  private getUrl(): string {
    return normalizeEndpoint(this.config.endpoint);
  }

  isConfigured(): boolean {
    return Boolean(this.getUrl() && this.config.token.trim().length >= 6);
  }

  private headers(): HeadersInit {
    return {
      'Content-Type': 'application/json',
      'X-Sync-Token': this.config.token.trim(),
    };
  }

  async peekUpdatedAt(): Promise<number | null> {
    const url = this.getUrl();
    if (!url || !this.isConfigured()) return null;
    const res = await fetch(`${url}?meta=1`, { method: 'GET', headers: this.headers() });
    if (!res.ok) return null;
    const json = (await res.json()) as { found?: boolean; updatedAt?: number };
    return json.found ? json.updatedAt ?? 0 : 0;
  }

  async pull(): Promise<RemoteSyncPayload | null> {
    const url = this.getUrl();
    if (!url) throw new Error('请填写你的 Cloudflare Pages 同步地址');

    const res = await fetch(url, {
      method: 'GET',
      headers: this.headers(),
    });

    if (res.status === 404) return null;
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`云端拉取失败 (${res.status})${errText ? `: ${errText}` : ''}`);
    }

    const json = (await res.json()) as {
      found?: boolean;
      state?: PersistedAppState;
      updatedAt?: number;
    };
    if (!json.found || !json.state) return null;
    return {
      state: json.state,
      updatedAt: json.updatedAt ?? json.state.updatedAt ?? 0,
    };
  }

  async push(state: PersistedAppState): Promise<{ updatedAt: number }> {
    const url = this.getUrl();
    if (!url) throw new Error('请填写你的 Cloudflare Pages 同步地址');

    const res = await fetch(url, {
      method: 'PUT',
      headers: this.headers(),
      body: JSON.stringify({ state, updatedAt: state.updatedAt }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`云端上传失败 (${res.status})${errText ? `: ${errText}` : ''}`);
    }

    const json = (await res.json()) as { updatedAt?: number };
    return { updatedAt: json.updatedAt ?? state.updatedAt };
  }

  async testConnection(): Promise<{ ok: boolean; message: string }> {
    try {
      const url = this.getUrl();
      if (!url) {
        return { ok: false, message: 'Chrome 扩展端请填写部署好的 Cloudflare Pages 网址（如 https://xxx.pages.dev）' };
      }
      if (this.config.token.trim().length < 6) {
        return { ok: false, message: '同步口令建议至少 6 位，用于隔离你的私人云空间' };
      }
      const res = await fetch(url, {
        method: 'GET',
        headers: this.headers(),
      });
      if (res.ok || res.status === 404) {
        return { ok: true, message: '连接成功！Cloudflare Pages + KV 同步服务在线' };
      }
      const txt = await res.text().catch(() => '');
      return { ok: false, message: `服务端返回 ${res.status}：${txt || '请检查 KV 绑定 NHP_SYNC_KV'}` };
    } catch (err) {
      return {
        ok: false,
        message: `无法连接同步地址：${err instanceof Error ? err.message : String(err)}`,
      };
    }
  }
}
