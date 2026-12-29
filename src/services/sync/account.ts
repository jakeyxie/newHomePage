import type { AuthSession, PersistedAppState } from '../../types';
import { resolveAuthOrigin } from '../authService';
import type { RemoteSyncPayload, SyncProvider } from './types';

export class AccountSyncProvider implements SyncProvider {
  readonly id = 'account';
  readonly label = '账号云同步';
  private session: AuthSession | null;

  constructor(session: AuthSession | null) {
    this.session = session;
  }

  private getUrl(): string {
    const origin = resolveAuthOrigin(this.session?.endpoint);
    return `${origin}/api/sync`;
  }

  isConfigured(): boolean {
    return Boolean(this.session?.token && this.session?.user?.uid);
  }

  private headers(): HeadersInit {
    return {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${this.session?.token || ''}`,
    };
  }

  async peekUpdatedAt(): Promise<number | null> {
    if (!this.isConfigured()) return null;
    const res = await fetch(`${this.getUrl()}?meta=1`, { method: 'GET', headers: this.headers() });
    if (!res.ok) return null;
    const json = (await res.json()) as { found?: boolean; updatedAt?: number };
    return json.found ? json.updatedAt ?? 0 : 0;
  }

  async pull(): Promise<RemoteSyncPayload | null> {
    if (!this.isConfigured()) throw new Error('尚未登录账号');
    const res = await fetch(this.getUrl(), { method: 'GET', headers: this.headers() });
    if (res.status === 401) throw new Error('登录状态已失效，请重新登录');
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`云端拉取失败 (${res.status})`);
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
    if (!this.isConfigured()) throw new Error('尚未登录账号');
    const res = await fetch(this.getUrl(), {
      method: 'PUT',
      headers: this.headers(),
      body: JSON.stringify({ state, updatedAt: state.updatedAt }),
    });
    if (res.status === 401) throw new Error('登录状态已失效，请重新登录');
    if (!res.ok) throw new Error(`云端上传失败 (${res.status})`);
    const json = (await res.json()) as { updatedAt?: number };
    return { updatedAt: json.updatedAt ?? state.updatedAt };
  }

  async testConnection(): Promise<{ ok: boolean; message: string }> {
    try {
      if (!this.isConfigured()) return { ok: false, message: '请先登录你的账号' };
      await this.pull();
      return { ok: true, message: `已连接账号「${this.session?.user.displayName}」云空间` };
    } catch (err) {
      return { ok: false, message: err instanceof Error ? err.message : '连接失败' };
    }
  }
}
