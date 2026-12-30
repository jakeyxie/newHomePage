import type { AIConfig, AuthSession, PersistedAppState, SyncConfig } from '../types';

const STATE_KEY = 'nhp_app_state_v1';
const SYNC_KEY = 'nhp_sync_config_v1';
const AI_KEY = 'nhp_ai_config_v1';
const AUTH_KEY = 'nhp_auth_session_v1';
const AI_QUOTA_SECRETS_KEY = 'nhp_ai_quota_secrets_v1';
const PRIVACY_MODE_KEY = 'nhp_privacy_mode_v1';

declare const chrome:
  | {
      storage?: {
        local?: {
          get: (keys: string[], cb: (items: Record<string, unknown>) => void) => void;
          set: (items: Record<string, unknown>, cb?: () => void) => void;
        };
      };
      bookmarks?: {
        getTree: (cb: (nodes: ChromeBookmarkNode[]) => void) => void;
      };
    }
  | undefined;

export interface ChromeBookmarkNode {
  id: string;
  title: string;
  url?: string;
  children?: ChromeBookmarkNode[];
}

export function isExtensionRuntime(): boolean {
  return typeof chrome !== 'undefined' && Boolean(chrome?.storage?.local);
}

export function loadStateSync(): PersistedAppState | null {
  try {
    const raw = localStorage.getItem(STATE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as PersistedAppState;
  } catch {
    return null;
  }
}

export async function loadStateAsync(): Promise<PersistedAppState | null> {
  if (isExtensionRuntime() && chrome?.storage?.local) {
    return new Promise((resolve) => {
      chrome.storage!.local!.get([STATE_KEY], (res) => {
        const val = res?.[STATE_KEY] as PersistedAppState | undefined;
        if (val) {
          try {
            localStorage.setItem(STATE_KEY, JSON.stringify(val));
          } catch {
            // ignore quota errors
          }
          resolve(val);
        } else {
          resolve(loadStateSync());
        }
      });
    });
  }
  return loadStateSync();
}

export function saveStateLocal(state: PersistedAppState): void {
  try {
    localStorage.setItem(STATE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota
  }
  if (isExtensionRuntime() && chrome?.storage?.local) {
    try {
      chrome.storage.local.set({ [STATE_KEY]: state });
    } catch {
      // ignore extension storage error
    }
  }
}

export function loadSyncConfig(): SyncConfig {
  const fallback: SyncConfig = {
    provider: 'none',
    endpoint: '',
    token: '',
    supabaseAnonKey: '',
    webdavUsername: '',
    autoSync: true,
  };
  try {
    const raw = localStorage.getItem(SYNC_KEY);
    if (!raw) return fallback;
    return { ...fallback, ...(JSON.parse(raw) as Partial<SyncConfig>) };
  } catch {
    return fallback;
  }
}

export function saveSyncConfig(config: SyncConfig): void {
  try {
    localStorage.setItem(SYNC_KEY, JSON.stringify(config));
  } catch {
    // ignore
  }
  if (isExtensionRuntime() && chrome?.storage?.local) {
    try {
      chrome.storage.local.set({ [SYNC_KEY]: config });
    } catch {
      // ignore
    }
  }
}

export function loadAIConfig(): AIConfig {
  const fallback: AIConfig = {
    baseUrl: 'https://api.deepseek.com/v1',
    apiKey: '',
    model: 'deepseek-chat',
  };
  try {
    const raw = localStorage.getItem(AI_KEY);
    if (!raw) return fallback;
    return { ...fallback, ...(JSON.parse(raw) as Partial<AIConfig>) };
  } catch {
    return fallback;
  }
}

export function saveAIConfig(config: AIConfig): void {
  try {
    localStorage.setItem(AI_KEY, JSON.stringify(config));
  } catch {
    // ignore
  }
}

export function loadAuthSession(): AuthSession | null {
  try {
    const raw = localStorage.getItem(AUTH_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthSession;
    if (!parsed?.token || !parsed?.user?.uid) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveAuthSession(session: AuthSession | null): void {
  try {
    if (session) {
      localStorage.setItem(AUTH_KEY, JSON.stringify(session));
    } else {
      localStorage.removeItem(AUTH_KEY);
    }
  } catch {
    // ignore
  }
  if (isExtensionRuntime() && chrome?.storage?.local) {
    try {
      chrome.storage.local.set({ [AUTH_KEY]: session });
    } catch {
      // ignore
    }
  }
}

/** Local-only map of AI Quota providerId -> API Key (never uploaded to cloud sync) */
export function loadAIQuotaSecrets(): Record<string, string> {
  try {
    const raw = localStorage.getItem(AI_QUOTA_SECRETS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === 'string') out[k] = v;
    }
    return out;
  } catch {
    return {};
  }
}

export function saveAIQuotaSecret(providerId: string, apiKey: string): void {
  const all = loadAIQuotaSecrets();
  if (apiKey.trim()) {
    all[providerId] = apiKey.trim();
  } else {
    delete all[providerId];
  }
  try {
    localStorage.setItem(AI_QUOTA_SECRETS_KEY, JSON.stringify(all));
  } catch {
    // ignore
  }
}

export function removeAIQuotaSecret(providerId: string): void {
  saveAIQuotaSecret(providerId, '');
}

export function loadPrivacyMode(): boolean {
  try {
    return localStorage.getItem(PRIVACY_MODE_KEY) === '1';
  } catch {
    return false;
  }
}

export function savePrivacyMode(enabled: boolean): void {
  try {
    localStorage.setItem(PRIVACY_MODE_KEY, enabled ? '1' : '0');
  } catch {
    // ignore
  }
}
