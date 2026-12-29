import type { PersistedAppState } from '../../types';

export interface RemoteSyncPayload {
  state: PersistedAppState;
  updatedAt: number;
}

export interface SyncProvider {
  readonly id: string;
  readonly label: string;
  isConfigured(): boolean;
  peekUpdatedAt?(): Promise<number | null>;
  pull(): Promise<RemoteSyncPayload | null>;
  push(state: PersistedAppState): Promise<{ updatedAt: number }>;
  testConnection(): Promise<{ ok: boolean; message: string }>;
}

export async function hashSyncKey(input: string): Promise<string> {
  const normalized = input.trim();
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const data = new TextEncoder().encode(`nhp-v1:${normalized}`);
    const digest = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Fallback deterministic FNV-1a hash for non-HTTPS local preview
  let h1 = 0x811c9dc5;
  let h2 = 0x811c9dc5;
  for (let i = 0; i < normalized.length; i++) {
    const c = normalized.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193);
    h2 = Math.imul(h2 ^ (c + i), 0x01000193);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}
