import type { AuthSession, PersistedAppState, SyncConfig } from '../../types';
import { AccountSyncProvider } from './account';
import { CloudflareSyncProvider } from './cloudflare';
import { SupabaseSyncProvider } from './supabase';
import { WebDAVSyncProvider } from './webdav';
import type { SyncProvider } from './types';

export function createSyncProvider(
  config: SyncConfig,
  authSession?: AuthSession | null
): SyncProvider | null {
  if (authSession?.token && (config.provider === 'account' || config.provider === 'none')) {
    return new AccountSyncProvider(authSession);
  }
  switch (config.provider) {
    case 'account':
      return new AccountSyncProvider(authSession || null);
    case 'cloudflare':
      return new CloudflareSyncProvider(config);
    case 'supabase':
      return new SupabaseSyncProvider(config);
    case 'webdav':
      return new WebDAVSyncProvider(config);
    default:
      return null;
  }
}

export interface SyncCycleResult {
  action: 'pulled' | 'pushed' | 'noop';
  state: PersistedAppState;
  syncedAt: number;
}

/**
 * Bidirectional timestamp-based Local-First sync:
 * - If remote is newer -> pull remote and update local.
 * - If local is newer (or remote empty) -> push local to remote.
 * - If equal -> noop.
 */
export async function runSyncCycle(
  provider: SyncProvider,
  localState: PersistedAppState,
  preferLocal = false
): Promise<SyncCycleResult> {
  const remote = await provider.pull();
  const now = Date.now();

  if (!remote || !remote.state) {
    await provider.push(localState);
    return { action: 'pushed', state: localState, syncedAt: now };
  }

  if (!preferLocal && remote.updatedAt > localState.updatedAt) {
    return { action: 'pulled', state: remote.state, syncedAt: now };
  }

  if (localState.updatedAt > remote.updatedAt || preferLocal) {
    await provider.push(localState);
    return { action: 'pushed', state: localState, syncedAt: now };
  }

  return { action: 'noop', state: localState, syncedAt: now };
}
