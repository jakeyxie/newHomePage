import type { PersistedAppState, SyncConfig } from '../../types';
import type { RemoteSyncPayload, SyncProvider } from './types';

export class WebDAVSyncProvider implements SyncProvider {
  readonly id = 'webdav';
  readonly label = 'WebDAV (坚果云/自建)';
  private config: SyncConfig;

  constructor(config: SyncConfig) {
    this.config = config;
  }

  private getFileUrl(): string {
    const base = this.config.endpoint.trim().replace(/\/+$/, '');
    if (!base) return '';
    if (base.endsWith('.json')) return base;
    return `${base}/newhomepage-sync.json`;
  }

  isConfigured(): boolean {
    return Boolean(this.getFileUrl() && this.config.webdavUsername?.trim() && this.config.token.trim());
  }

  private headers(): HeadersInit {
    const auth = btoa(`${this.config.webdavUsername?.trim() || ''}:${this.config.token.trim()}`);
    return {
      Authorization: `Basic ${auth}`,
      'Content-Type': 'application/json',
    };
  }

  async pull(): Promise<RemoteSyncPayload | null> {
    const res = await fetch(this.getFileUrl(), {
      method: 'GET',
      headers: this.headers(),
    });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`WebDAV 拉取失败 (${res.status})`);
    const state = (await res.json()) as PersistedAppState;
    return { state, updatedAt: state.updatedAt ?? 0 };
  }

  async push(state: PersistedAppState): Promise<{ updatedAt: number }> {
    const res = await fetch(this.getFileUrl(), {
      method: 'PUT',
      headers: this.headers(),
      body: JSON.stringify(state),
    });
    if (!res.ok && res.status !== 201 && res.status !== 204) {
      throw new Error(`WebDAV 上传失败 (${res.status})`);
    }
    return { updatedAt: state.updatedAt };
  }

  async testConnection(): Promise<{ ok: boolean; message: string }> {
    try {
      if (!this.isConfigured()) {
        return { ok: false, message: '请填写 WebDAV 目录 URL、账号与应用密码' };
      }
      await this.pull();
      return { ok: true, message: 'WebDAV 连接成功！' };
    } catch (err) {
      return {
        ok: false,
        message: `WebDAV 连接失败（若在 iOS Safari 上出现跨域，建议改用 Cloudflare Pages + KV）：${
          err instanceof Error ? err.message : String(err)
        }`,
      };
    }
  }
}
