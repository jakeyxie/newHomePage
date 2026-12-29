import type { PersistedAppState, SyncConfig } from '../../types';
import { hashSyncKey, type RemoteSyncPayload, type SyncProvider } from './types';

export class SupabaseSyncProvider implements SyncProvider {
  readonly id = 'supabase';
  readonly label = 'Supabase (Postgres)';
  private config: SyncConfig;

  constructor(config: SyncConfig) {
    this.config = config;
  }

  private getBaseUrl(): string {
    return this.config.endpoint.trim().replace(/\/+$/, '');
  }

  isConfigured(): boolean {
    return Boolean(
      this.getBaseUrl() &&
        this.config.supabaseAnonKey?.trim() &&
        this.config.token.trim().length >= 6
    );
  }

  private headers(): HeadersInit {
    const key = this.config.supabaseAnonKey?.trim() || '';
    return {
      'Content-Type': 'application/json',
      apikey: key,
      Authorization: `Bearer ${key}`,
      Prefer: 'resolution=merge-duplicates',
    };
  }

  async pull(): Promise<RemoteSyncPayload | null> {
    const syncKey = await hashSyncKey(this.config.token);
    const url = `${this.getBaseUrl()}/rest/v1/nhp_sync_blobs?sync_key=eq.${encodeURIComponent(syncKey)}&select=payload,updated_at`;
    const res = await fetch(url, { method: 'GET', headers: this.headers() });
    if (!res.ok) throw new Error(`Supabase 拉取失败 (${res.status})`);
    const rows = (await res.json()) as Array<{ payload: PersistedAppState; updated_at: string }>;
    if (!rows.length || !rows[0].payload) return null;
    const payload = rows[0].payload;
    return {
      state: payload,
      updatedAt: payload.updatedAt ?? Date.parse(rows[0].updated_at) ?? 0,
    };
  }

  async push(state: PersistedAppState): Promise<{ updatedAt: number }> {
    const syncKey = await hashSyncKey(this.config.token);
    const url = `${this.getBaseUrl()}/rest/v1/nhp_sync_blobs`;
    const res = await fetch(url, {
      method: 'POST',
      headers: this.headers(),
      body: JSON.stringify({
        sync_key: syncKey,
        payload: state,
        updated_at: new Date(state.updatedAt).toISOString(),
      }),
    });
    if (!res.ok) throw new Error(`Supabase 上传失败 (${res.status})`);
    return { updatedAt: state.updatedAt };
  }

  async testConnection(): Promise<{ ok: boolean; message: string }> {
    try {
      if (!this.isConfigured()) {
        return { ok: false, message: '请填完整 Supabase URL、Anon Key 及同步口令（至少 6 位）' };
      }
      await this.pull();
      return { ok: true, message: 'Supabase 连接成功，数据表 nhp_sync_blobs 可正常访问' };
    } catch (err) {
      return {
        ok: false,
        message: `Supabase 连接失败：${err instanceof Error ? err.message : String(err)}`,
      };
    }
  }
}
