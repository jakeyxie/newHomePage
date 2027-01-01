import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createDefaultState, formatDateISO } from '../data/defaults';
import { createDefaultFoodLibrary } from '../services/nutritionService';
import { WALLPAPER_PRESETS } from '../data/themes';
import { audioEngine } from '../services/audioEngine';
import { DEFAULT_CLOUD_ORIGIN } from '../services/shareService';
import {
  loadAIConfig,
  loadAuthSession,
  loadPrivacyMode,
  loadStateAsync,
  loadStateSync,
  loadSyncConfig,
  saveAIConfig,
  saveAuthSession,
  savePrivacyMode,
  saveStateLocal,
  saveSyncConfig,
} from '../services/storage';
import { createSyncProvider, runSyncCycle } from '../services/sync/manager';
import type {
  AgendaItem,
  AIConfig,
  AuthSession,
  Board,
  CardDataStore,
  CardInstance,
  CardSize,
  PersistedAppState,
  ShareTemplatePayload,
  SyncConfig,
  SyncStatusInfo,
  ThemeConfig,
} from '../types';

export type PomodoroPhase = 'focus' | 'break';

export interface PomodoroState {
  running: boolean;
  phase: PomodoroPhase;
  secondsLeft: number;
  totalSeconds: number;
}

interface AppContextValue {
  state: PersistedAppState;
  activeBoard: Board;
  nowTick: number;
  todayIso: string;
  authSession: AuthSession | null;
  setAuthSession: (session: AuthSession | null, syncDirection?: 'pull' | 'push' | 'none') => Promise<void>;
  replaceStateFromRemote: (remoteState: PersistedAppState) => void;
  activeAlerts: AgendaItem[];
  completeAlertTodo: (id: string) => void;
  snoozeAlertTodo: (id: string, minutes: number) => void;
  dismissAlertTodo: (id: string) => void;
  syncConfig: SyncConfig;
  syncStatus: SyncStatusInfo;
  aiConfig: AIConfig;
  zenMode: boolean;
  setZenMode: (val: boolean) => void;
  privacyMode: boolean;
  setPrivacyMode: (val: boolean) => void;
  togglePrivacyMode: () => void;
  quickAddWater: (ml: number) => void;
  audioPlaying: boolean;
  toggleAudio: () => void;
  pomodoro: PomodoroState;
  togglePomodoro: () => void;
  resetPomodoro: () => void;
  switchPomodoroPhase: (phase: PomodoroPhase) => void;
  setPomodoroDurations: (focusMinutes: number, breakMinutes: number) => void;
  logFocusMinutes: (minutes: number, label?: string, dateIso?: string) => void;
  clearFocusLog: () => void;
  applySharedTemplate: (template: ShareTemplatePayload, authOrToken?: AuthSession | string) => Promise<void>;

  // Focus Report & Floating Widget / Dynamic Island UI callbacks
  openFocusReport: () => void;
  floatCardsInPiP: (cardIds: string[]) => Promise<void>;
  floatIslandInPiP: () => Promise<void>;
  openMiniFloatWindow: (cardIds: string[]) => void;
  openMiniIslandWindow: () => void;
  pipCardIds: string[];
  pipMode: 'cards' | 'island';
  closePiP: () => void;

  // State updaters (all trigger Local-First save + debounced cloud push)
  setActiveBoardId: (id: string) => void;
  setSearchEngineId: (id: string) => void;
  updateTheme: (patch: Partial<ThemeConfig>) => void;
  updateData: <K extends keyof CardDataStore>(
    key: K,
    updater: CardDataStore[K] | ((prev: CardDataStore[K]) => CardDataStore[K])
  ) => void;

  // Board & Card layout ops
  addBoard: (name: string) => void;
  renameBoard: (boardId: string, name: string) => void;
  deleteBoard: (boardId: string) => void;
  addCard: (card: CardInstance, targetBoardId?: string) => void;
  removeCard: (cardId: string) => void;
  renameCard: (cardId: string, nextTitle: string) => void;
  resizeCard: (cardId: string, size: CardSize) => void;
  reorderCards: (sourceId: string, targetId: string) => void;
  moveCardStep: (cardId: string, direction: -1 | 1) => void;
  moveCardToBoard: (cardId: string, targetBoardId: string) => void;
  updateCustomCardData: (cardId: string, data: Record<string, unknown>) => void;

  // Sync & Backup
  updateSyncConfig: (next: SyncConfig) => void;
  updateAIConfig: (next: AIConfig) => void;
  syncNow: (preferLocal?: boolean, forcePull?: boolean) => Promise<void>;
  exportBackupJson: () => string;
  importBackupJson: (raw: string) => { ok: boolean; message: string };
  resetAllToDefaults: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

function normalizeState(raw: PersistedAppState | null): PersistedAppState {
  const def = createDefaultState();
  if (!raw || !Array.isArray(raw.boards) || raw.boards.length === 0) return def;

  const mergedSound = {
    ...def.data.sound,
    ...(raw.data?.sound || {}),
    pomodoroMinutes: Math.max(1, Math.min(180, Number(raw.data?.sound?.pomodoroMinutes) || 25)),
    breakMinutes: Math.max(1, Math.min(60, Number(raw.data?.sound?.breakMinutes) || 5)),
  };

  // One-time safe cleanup: purge seeded v1.1 demo focus sessions (`fs-init-*`) while keeping real user sessions
  let focusLog = raw.data?.focusLog
    ? {
        dailyMinutes: { ...(raw.data.focusLog.dailyMinutes || {}) },
        sessions: Array.isArray(raw.data.focusLog.sessions) ? [...raw.data.focusLog.sessions] : [],
      }
    : { dailyMinutes: {}, sessions: [] };

  const hadSeededDemo = focusLog.sessions.some(
    (s) => s.id === 'fs-init-1' || s.id === 'fs-init-2'
  );
  if (hadSeededDemo) {
    const realSessions = focusLog.sessions.filter(
      (s) => s.id !== 'fs-init-1' && s.id !== 'fs-init-2'
    );
    const rebuiltDaily: Record<string, number> = {};
    for (const s of realSessions) {
      rebuiltDaily[s.date] = (rebuiltDaily[s.date] || 0) + s.minutes;
    }
    const today = formatDateISO();
    const todayRealCount = realSessions.filter((s) => s.date === today).length;
    focusLog = { dailyMinutes: rebuiltDaily, sessions: realSessions };
    mergedSound.completedSessionsToday = todayRealCount;
  }

  return {
    ...def,
    ...raw,
    version: 3,
    theme: { ...def.theme, ...(raw.theme || {}) },
    data: {
      ...def.data,
      ...(raw.data || {}),
      sound: mergedSound,
      focusLog,
      bodyProfile: { ...def.data.bodyProfile, ...(raw.data?.bodyProfile || {}) },
      meals: {
        ...def.data.meals,
        ...(raw.data?.meals || {}),
        dailyLogs: raw.data?.meals?.dailyLogs || def.data.meals.dailyLogs,
        foodLibrary: Array.isArray(raw.data?.meals?.foodLibrary)
          ? raw.data.meals.foodLibrary
          : createDefaultFoodLibrary(),
      },
      hydration: {
        dailyMl: raw.data?.hydration?.dailyMl || def.data.hydration.dailyMl,
        logs: raw.data?.hydration?.logs || def.data.hydration.logs,
      },
      aiQuotas: Array.isArray(raw.data?.aiQuotas) ? raw.data.aiQuotas : def.data.aiQuotas,
      snippets: Array.isArray(raw.data?.snippets) ? raw.data.snippets : def.data.snippets,
      island: {
        pills:
          Array.isArray(raw.data?.island?.pills) && raw.data.island.pills.length > 0
            ? raw.data.island.pills
            : def.data.island.pills,
        mountedCardIds: Array.isArray(raw.data?.island?.mountedCardIds)
          ? raw.data.island.mountedCardIds
          : def.data.island.mountedCardIds,
      },
    },
    boards: raw.boards,
    activeBoardId: raw.boards.some((b) => b.id === raw.activeBoardId)
      ? raw.activeBoardId
      : raw.boards[0].id,
  };
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(224, 109, 28, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export const AppProvider: React.FC<{
  children: React.ReactNode;
  onOpenFocusReport?: () => void;
  onRequestPiP?: (cardIds: string[]) => Promise<void>;
  onRequestIslandPiP?: () => Promise<void>;
  onClosePiP?: () => void;
  pipCardIds?: string[];
  pipMode?: 'cards' | 'island';
}> = ({
  children,
  onOpenFocusReport,
  onRequestPiP,
  onRequestIslandPiP,
  onClosePiP,
  pipCardIds = [],
  pipMode = 'cards',
}) => {
  const [state, setState] = useState<PersistedAppState>(() => normalizeState(loadStateSync()));
  const [authSession, setAuthSessionState] = useState<AuthSession | null>(() => loadAuthSession());
  const [syncConfig, setSyncConfigState] = useState<SyncConfig>(() => loadSyncConfig());
  const [aiConfig, setAIConfigState] = useState<AIConfig>(() => loadAIConfig());
  const [activeAlerts, setActiveAlerts] = useState<AgendaItem[]>([]);
  const [syncStatus, setSyncStatus] = useState<SyncStatusInfo>({
    state: 'idle',
    lastSyncedAt: null,
  });
  const [zenMode, setZenMode] = useState(false);
  const [privacyMode, setPrivacyModeState] = useState<boolean>(() => loadPrivacyMode());
  const [audioPlaying, setAudioPlaying] = useState(false);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const todayIso = useMemo(() => formatDateISO(new Date(nowTick)), [nowTick]);

  // Global 60s clock/date heartbeat so progress bars, countdowns, calendar, and subscriptions auto-refresh at midnight!
  useEffect(() => {
    const id = window.setInterval(() => setNowTick(Date.now()), 60000);
    return () => window.clearInterval(id);
  }, []);

  const [pomodoro, setPomodoro] = useState<PomodoroState>(() => ({
    running: false,
    phase: 'focus',
    secondsLeft: state.data.sound.pomodoroMinutes * 60,
    totalSeconds: state.data.sound.pomodoroMinutes * 60,
  }));

  // Preserve independent remaining time per phase so switching Focus <-> Break never wipes in-progress timer!
  const phaseRemainingRef = useRef<{ focus: number; break: number }>({
    focus: state.data.sound.pomodoroMinutes * 60,
    break: state.data.sound.breakMinutes * 60,
  });
  const pomodoroRef = useRef(pomodoro);
  pomodoroRef.current = pomodoro;

  const stateRef = useRef(state);
  stateRef.current = state;
  const authSessionRef = useRef(authSession);
  authSessionRef.current = authSession;
  const syncConfigRef = useRef(syncConfig);
  syncConfigRef.current = syncConfig;
  const pushTimerRef = useRef<number | null>(null);

  // Hydrate asynchronously from chrome.storage.local when inside Chrome Extension
  useEffect(() => {
    let active = true;
    loadStateAsync().then((loaded) => {
      if (!active || !loaded) return;
      const normalized = normalizeState(loaded);
      if (normalized.updatedAt > stateRef.current.updatedAt) {
        setState(normalized);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  // Real-time cross-window sync (both Web localStorage & Chrome Extension chrome.storage.onChanged)
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'nhp_app_state_v1' && e.newValue) {
        try {
          const parsed = normalizeState(JSON.parse(e.newValue) as PersistedAppState);
          if (parsed.updatedAt > stateRef.current.updatedAt) {
            setState(parsed);
          }
        } catch {
          // ignore malformed storage event
        }
      }
    };
    window.addEventListener('storage', onStorage);

    const extChrome = (
      window as unknown as {
        chrome?: {
          storage?: {
            onChanged?: {
              addListener: (cb: (changes: Record<string, { newValue?: unknown }>, area: string) => void) => void;
              removeListener: (cb: (changes: Record<string, { newValue?: unknown }>, area: string) => void) => void;
            };
          };
        };
      }
    ).chrome;

    const onChromeStorage = (changes: Record<string, { newValue?: unknown }>, area: string) => {
      if (area !== 'local' || !changes.nhp_app_state_v1?.newValue) return;
      const parsed = normalizeState(changes.nhp_app_state_v1.newValue as PersistedAppState);
      if (parsed.updatedAt > stateRef.current.updatedAt) {
        setState(parsed);
      }
    };

    extChrome?.storage?.onChanged?.addListener(onChromeStorage);
    return () => {
      window.removeEventListener('storage', onStorage);
      extChrome?.storage?.onChanged?.removeListener(onChromeStorage);
    };
  }, []);

  // Apply Theme Design Tokens + Wallpaper + iOS theme-color meta tag
  useEffect(() => {
    const { theme } = state;
    const root = document.documentElement;
    root.setAttribute('data-theme', theme.mode);
    root.style.setProperty('--nhp-accent', theme.accent);
    root.style.setProperty('--nhp-accent-soft', hexToRgba(theme.accent, theme.mode === 'glass' ? 0.24 : 0.14));
    root.style.setProperty('--nhp-blur', theme.mode === 'glass' ? `${theme.glassBlur}px` : '0px');
    root.style.setProperty('--nhp-glass-opacity', String(theme.glassOpacity));

    const preset = WALLPAPER_PRESETS.find((w) => w.id === theme.wallpaperId);
    if (document.documentElement.classList.contains('nhp-desktop-island')) {
      document.body.style.backgroundColor = 'transparent';
      document.body.style.backgroundImage = 'none';
    } else if (theme.customWallpaperUrl.trim()) {
      document.body.style.backgroundColor = '#0f172a';
      document.body.style.backgroundImage = `linear-gradient(rgba(10,14,24,0.34), rgba(10,14,24,0.34)), url("${theme.customWallpaperUrl.trim()}")`;
      document.body.style.backgroundSize = 'cover';
      document.body.style.backgroundPosition = 'center';
      document.body.style.backgroundAttachment = 'fixed';
    } else if (preset) {
      document.body.style.backgroundColor = preset.backgroundColor;
      document.body.style.backgroundImage = preset.backgroundCss;
      document.body.style.backgroundSize = 'cover';
      document.body.style.backgroundAttachment = 'fixed';
    } else {
      document.body.style.backgroundColor = '';
      document.body.style.backgroundImage = 'none';
    }

    // Update browser & iOS status bar color
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute(
        'content',
        theme.mode === 'cream' ? '#FAF7F2' : theme.mode === 'dark' ? '#131316' : '#0F172A'
      );
    }
  }, [state.theme]);

  // Keep Web Audio mixer synced with state.data.sound
  useEffect(() => {
    const { rain, wind, fire, noise } = state.data.sound;
    audioEngine.setLevels({ rain, wind, fire, noise });
  }, [state.data.sound.rain, state.data.sound.wind, state.data.sound.fire, state.data.sound.noise]);

  // Core sync executor
  const syncNow = useCallback(async (preferLocal = false, forcePull = false) => {
    const cfg = syncConfigRef.current;
    const session = authSessionRef.current;
    const provider = createSyncProvider(cfg, session);
    if (!provider || !provider.isConfigured()) {
      setSyncStatus({ state: 'idle', lastSyncedAt: null, message: '未登录账号（当前仅本地存储）' });
      return;
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setSyncStatus((prev) => ({ ...prev, state: 'offline', message: '离线模式：改动已暂存本地' }));
      return;
    }

    setSyncStatus((prev) => ({ ...prev, state: 'syncing', message: '正在同步…' }));
    try {
      const result = await runSyncCycle(provider, stateRef.current, preferLocal, forcePull);
      if (result.action === 'pulled' || result.action === 'pushed') {
        const normalized = normalizeState(result.state);
        saveStateLocal(normalized);
        setState(normalized);
        stateRef.current = normalized;
      }
      setSyncStatus({
        state: 'synced',
        lastSyncedAt: result.syncedAt,
        message:
          result.action === 'pulled'
            ? '已从云端拉取最新状态'
            : result.action === 'pushed'
              ? '已同步至云端'
              : '三端已是最新',
      });
    } catch (err) {
      setSyncStatus((prev) => ({
        ...prev,
        state: 'error',
        message: err instanceof Error ? err.message : '同步失败',
      }));
    }
  }, []);

  // Pull on mount, window focus, online reconnect, AND lightweight 25s smart foreground auto-refresh!
  useEffect(() => {
    const hasCloud = Boolean(authSession?.token) || syncConfig.provider !== 'none';
    if (hasCloud && syncConfig.autoSync) {
      void syncNow(false);
    }

    const checkAndPullIfNewer = async () => {
      if (document.visibilityState !== 'visible') return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      if (!syncConfigRef.current.autoSync || pushTimerRef.current) return;
      const provider = createSyncProvider(syncConfigRef.current, authSessionRef.current);
      if (!provider || !provider.isConfigured()) return;

      try {
        if (provider.peekUpdatedAt) {
          const remoteTs = await provider.peekUpdatedAt();
          if (remoteTs && remoteTs > stateRef.current.updatedAt) {
            await syncNow(false);
          }
        } else {
          await syncNow(false);
        }
      } catch {
        // silent background poll
      }
    };

    const onFocusOrVisible = () => {
      setNowTick(Date.now());
      if (document.visibilityState === 'visible') {
        void checkAndPullIfNewer();
      }
    };
    const onOnline = () => {
      if (syncConfigRef.current.autoSync) void syncNow(false);
    };

    const pollId = window.setInterval(() => {
      void checkAndPullIfNewer();
    }, 25000);

    document.addEventListener('visibilitychange', onFocusOrVisible);
    window.addEventListener('focus', onFocusOrVisible);
    window.addEventListener('online', onOnline);
    return () => {
      window.clearInterval(pollId);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
      window.removeEventListener('focus', onFocusOrVisible);
      window.removeEventListener('online', onOnline);
    };
  }, [authSession?.token, syncConfig.provider, syncConfig.autoSync, syncNow]);

  // Unified mutation helper: immediate Local-First persist + debounced background cloud sync
  const mutateState = useCallback(
    (updater: (prev: PersistedAppState) => PersistedAppState) => {
      setState((prev) => {
        const next: PersistedAppState = {
          ...updater(prev),
          updatedAt: Date.now(),
        };
        saveStateLocal(next);

        const hasCloud =
          Boolean(authSessionRef.current?.token) || syncConfigRef.current.provider !== 'none';
        if (hasCloud && syncConfigRef.current.autoSync) {
          if (pushTimerRef.current) window.clearTimeout(pushTimerRef.current);
          pushTimerRef.current = window.setTimeout(() => {
            pushTimerRef.current = null;
            void syncNow(true);
          }, 1600);
        }
        return next;
      });
    },
    [syncNow]
  );

  // Foreground Todo Alarm Monitor (checks every 10 seconds + chimes & triggers iOS-style banner)
  useEffect(() => {
    const checkAlarms = () => {
      const now = Date.now();
      const agenda = stateRef.current.data.agenda;
      const dueItems: Array<{ item: AgendaItem; triggerKey: string }> = [];

      for (const item of agenda) {
        if (item.done || !item.alarmEnabled) continue;
        if (typeof item.snoozedUntil === 'number' && item.snoozedUntil > 0) {
          if (now >= item.snoozedUntil) {
            dueItems.push({ item, triggerKey: `snooze:${item.snoozedUntil}` });
          }
          continue;
        }
        if (!item.dueDate || !item.remindTime) continue;
        const triggerKey = `${item.dueDate}T${item.remindTime}`;
        if (item.lastAlertedKey === triggerKey) continue;
        const target = new Date(`${item.dueDate}T${item.remindTime}:00`).getTime();
        if (Number.isNaN(target)) continue;
        // Fire if within [target, target + 12 hours]
        if (now >= target && now - target < 12 * 60 * 60 * 1000) {
          dueItems.push({ item, triggerKey });
        }
      }

      if (dueItems.length === 0) return;

      audioEngine.playAlarmChime();

      const dueMap = new Map(dueItems.map((d) => [d.item.id, d.triggerKey]));
      mutateState((s) => ({
        ...s,
        data: {
          ...s.data,
          agenda: s.data.agenda.map((a) => {
            const key = dueMap.get(a.id);
            if (!key) return a;
            return { ...a, lastAlertedKey: key, snoozedUntil: undefined };
          }),
        },
      }));

      setActiveAlerts((prev) => {
        const existingIds = new Set(prev.map((x) => x.id));
        const additions = dueItems.map((d) => d.item).filter((x) => !existingIds.has(x.id));
        return [...additions, ...prev];
      });

      // Also emit Web Notification when permitted in non-extension web browser
      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        for (const { item } of dueItems) {
          try {
            new Notification(`⏰ newHomePage 待办提醒`, {
              body: item.text,
              icon: './icons/icon-128.png',
            });
          } catch {
            // ignore notification errors on iOS Safari
          }
        }
      }
    };

    checkAlarms();
    const timer = window.setInterval(checkAlarms, 10000);
    return () => window.clearInterval(timer);
  }, [mutateState]);

  const completeAlertTodo = useCallback(
    (id: string) => {
      mutateState((s) => ({
        ...s,
        data: {
          ...s.data,
          agenda: s.data.agenda.map((a) =>
            a.id === id ? { ...a, done: true, snoozedUntil: undefined } : a
          ),
        },
      }));
      setActiveAlerts((prev) => prev.filter((a) => a.id !== id));
    },
    [mutateState]
  );

  const snoozeAlertTodo = useCallback(
    (id: string, minutes: number) => {
      const until = Date.now() + minutes * 60 * 1000;
      mutateState((s) => ({
        ...s,
        data: {
          ...s.data,
          agenda: s.data.agenda.map((a) =>
            a.id === id ? { ...a, snoozedUntil: until } : a
          ),
        },
      }));
      setActiveAlerts((prev) => prev.filter((a) => a.id !== id));
    },
    [mutateState]
  );

  const dismissAlertTodo = useCallback((id: string) => {
    setActiveAlerts((prev) => prev.filter((a) => a.id !== id));
  }, []);

  const setAuthSession = useCallback(
    async (session: AuthSession | null, syncDirection: 'pull' | 'push' | 'none' = 'pull') => {
      setAuthSessionState(session);
      authSessionRef.current = session;
      saveAuthSession(session);

      if (session) {
        const nextCfg: SyncConfig = {
          ...syncConfigRef.current,
          provider: 'account',
          autoSync: true,
        };
        setSyncConfigState(nextCfg);
        syncConfigRef.current = nextCfg;
        saveSyncConfig(nextCfg);

        if (syncDirection !== 'none') {
          // On existing-account login ('pull'), ALWAYS force-pull cloud state so a fresh browser NEVER wipes cloud data!
          await syncNow(syncDirection === 'push', syncDirection === 'pull');
        }
      } else {
        if (syncConfigRef.current.provider === 'account') {
          const nextCfg: SyncConfig = { ...syncConfigRef.current, provider: 'none' };
          setSyncConfigState(nextCfg);
          syncConfigRef.current = nextCfg;
          saveSyncConfig(nextCfg);
        }
        setSyncStatus({ state: 'idle', lastSyncedAt: null, message: '已退出账号（仅本地存储）' });
      }
    },
    [syncNow]
  );

  const replaceStateFromRemote = useCallback((remoteState: PersistedAppState) => {
    const normalized = normalizeState(remoteState);
    normalized.updatedAt = Date.now();
    saveStateLocal(normalized);
    setState(normalized);
    stateRef.current = normalized;
  }, []);

  // Pomodoro tick loop (linked to White Noise Engine)
  useEffect(() => {
    if (!pomodoro.running) return;
    const id = window.setInterval(() => {
      setPomodoro((prev) => {
        if (!prev.running) return prev;
        if (prev.secondsLeft > 1) {
          const nextLeft = prev.secondsLeft - 1;
          phaseRemainingRef.current[prev.phase] = nextLeft;
          return { ...prev, secondsLeft: nextLeft };
        }
        // Session finished!
        audioEngine.playChime();
        const cfg = stateRef.current.data.sound;
        if (prev.phase === 'focus') {
          const today = formatDateISO();
          const focusedMins = Math.max(1, Math.round(prev.totalSeconds / 60));
          mutateState((s) => {
            const prevLog = s.data.focusLog || { dailyMinutes: {}, sessions: [] };
            return {
              ...s,
              data: {
                ...s.data,
                sound: {
                  ...s.data.sound,
                  sessionsDate: today,
                  completedSessionsToday:
                    s.data.sound.sessionsDate === today
                      ? s.data.sound.completedSessionsToday + 1
                      : 1,
                },
                focusLog: {
                  dailyMinutes: {
                    ...prevLog.dailyMinutes,
                    [today]: (prevLog.dailyMinutes[today] || 0) + focusedMins,
                  },
                  sessions: [
                    {
                      id: `fs-${Date.now()}`,
                      date: today,
                      minutes: focusedMins,
                      label: '番茄专注',
                      completedAt: Date.now(),
                    },
                    ...prevLog.sessions,
                  ].slice(0, 200),
                },
              },
            };
          });
          if (cfg.autoLinkPomodoro && audioEngine.isPlaying()) {
            audioEngine.stop();
            setAudioPlaying(false);
          }
          const focusSec = Math.max(1, Number(cfg.pomodoroMinutes) || 25) * 60;
          const breakSec = Math.max(1, Number(cfg.breakMinutes) || 5) * 60;
          phaseRemainingRef.current.focus = focusSec;
          phaseRemainingRef.current.break = breakSec;
          return { running: false, phase: 'break', secondsLeft: breakSec, totalSeconds: breakSec };
        } else {
          const focusSec = Math.max(1, Number(cfg.pomodoroMinutes) || 25) * 60;
          const breakSec = Math.max(1, Number(cfg.breakMinutes) || 5) * 60;
          phaseRemainingRef.current.focus = focusSec;
          phaseRemainingRef.current.break = breakSec;
          return { running: false, phase: 'focus', secondsLeft: focusSec, totalSeconds: focusSec };
        }
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [pomodoro.running, mutateState]);

  const toggleAudio = useCallback(() => {
    const next = audioEngine.toggle();
    setAudioPlaying(next);
  }, []);

  const togglePomodoro = useCallback(() => {
    const cur = pomodoroRef.current;
    const nextRunning = !cur.running;
    const autoLink = stateRef.current.data.sound.autoLinkPomodoro;
    if (autoLink) {
      if (nextRunning && cur.phase === 'focus') {
        const started = audioEngine.start();
        setAudioPlaying(started);
      } else if (!nextRunning && audioEngine.isPlaying()) {
        audioEngine.stop();
        setAudioPlaying(false);
      }
    }
    setPomodoro((prev) => ({ ...prev, running: nextRunning }));
  }, []);

  const resetPomodoro = useCallback(() => {
    const s = stateRef.current.data.sound;
    const cur = pomodoroRef.current;
    const secs =
      (cur.phase === 'focus'
        ? Math.max(1, Number(s.pomodoroMinutes) || 25)
        : Math.max(1, Number(s.breakMinutes) || 5)) * 60;
    phaseRemainingRef.current[cur.phase] = secs;
    if (s.autoLinkPomodoro && audioEngine.isPlaying()) {
      audioEngine.stop();
      setAudioPlaying(false);
    }
    setPomodoro({ running: false, phase: cur.phase, secondsLeft: secs, totalSeconds: secs });
  }, []);

  const switchPomodoroPhase = useCallback((phase: PomodoroPhase) => {
    const cur = pomodoroRef.current;
    if (cur.phase === phase) return;

    // Save current phase's remaining time before switching
    phaseRemainingRef.current[cur.phase] = cur.secondsLeft;

    const s = stateRef.current.data.sound;
    const fullSecs =
      (phase === 'focus'
        ? Math.max(1, Number(s.pomodoroMinutes) || 25)
        : Math.max(1, Number(s.breakMinutes) || 5)) * 60;
    const targetLeft =
      phaseRemainingRef.current[phase] > 0 && phaseRemainingRef.current[phase] <= fullSecs
        ? phaseRemainingRef.current[phase]
        : fullSecs;

    // Stop linked white noise when leaving Focus to Break
    if (phase === 'break' && s.autoLinkPomodoro && audioEngine.isPlaying()) {
      audioEngine.stop();
      setAudioPlaying(false);
    }

    setPomodoro({
      running: false,
      phase,
      secondsLeft: targetLeft,
      totalSeconds: fullSecs,
    });
  }, []);

  const setPomodoroDurations = useCallback(
    (focusMinutes: number, breakMinutes: number) => {
      const nextFocus = Math.max(1, Math.min(180, Math.round(focusMinutes) || 25));
      const nextBreak = Math.max(1, Math.min(60, Math.round(breakMinutes) || 5));

      mutateState((s) => ({
        ...s,
        data: {
          ...s.data,
          sound: {
            ...s.data.sound,
            pomodoroMinutes: nextFocus,
            breakMinutes: nextBreak,
          },
        },
      }));

      const focusSecs = nextFocus * 60;
      const breakSecs = nextBreak * 60;
      phaseRemainingRef.current.focus = focusSecs;
      phaseRemainingRef.current.break = breakSecs;

      setPomodoro((prev) => {
        const secs = prev.phase === 'focus' ? focusSecs : breakSecs;
        return {
          ...prev,
          running: false,
          secondsLeft: secs,
          totalSeconds: secs,
        };
      });
    },
    [mutateState]
  );

  const logFocusMinutes = useCallback(
    (minutes: number, label = '手动专注', dateIso?: string) => {
      const mins = Math.max(1, Math.round(minutes));
      const day = dateIso || formatDateISO();
      const today = formatDateISO();
      mutateState((s) => {
        const prevLog = s.data.focusLog || { dailyMinutes: {}, sessions: [] };
        return {
          ...s,
          data: {
            ...s.data,
            sound:
              day === today
                ? {
                    ...s.data.sound,
                    sessionsDate: today,
                    completedSessionsToday:
                      s.data.sound.sessionsDate === today
                        ? s.data.sound.completedSessionsToday + 1
                        : 1,
                  }
                : s.data.sound,
            focusLog: {
              dailyMinutes: {
                ...prevLog.dailyMinutes,
                [day]: (prevLog.dailyMinutes[day] || 0) + mins,
              },
              sessions: [
                {
                  id: `fs-${Date.now()}`,
                  date: day,
                  minutes: mins,
                  label,
                  completedAt: Date.now(),
                },
                ...prevLog.sessions,
              ].slice(0, 200),
            },
          },
        };
      });
    },
    [mutateState]
  );

  const clearFocusLog = useCallback(() => {
    mutateState((s) => ({
      ...s,
      data: {
        ...s.data,
        sound: { ...s.data.sound, completedSessionsToday: 0 },
        focusLog: { dailyMinutes: {}, sessions: [] },
      },
    }));
  }, [mutateState]);

  const setPrivacyMode = useCallback((val: boolean) => {
    setPrivacyModeState(val);
    savePrivacyMode(val);
  }, []);

  const togglePrivacyMode = useCallback(() => {
    setPrivacyModeState((prev) => {
      const next = !prev;
      savePrivacyMode(next);
      return next;
    });
  }, []);

  const quickAddWater = useCallback(
    (ml: number) => {
      const amount = Math.max(50, Math.min(2000, Math.round(ml)));
      const now = new Date();
      const day = formatDateISO(now);
      const hh = String(now.getHours()).padStart(2, '0');
      const mm = String(now.getMinutes()).padStart(2, '0');
      mutateState((s) => {
        const curMl = s.data.hydration.dailyMl[day] || 0;
        const curLogs = s.data.hydration.logs[day] || [];
        return {
          ...s,
          data: {
            ...s.data,
            hydration: {
              dailyMl: { ...s.data.hydration.dailyMl, [day]: curMl + amount },
              logs: {
                ...s.data.hydration.logs,
                [day]: [{ id: `hw-${Date.now()}`, ml: amount, time: `${hh}:${mm}` }, ...curLogs].slice(0, 40),
              },
            },
          },
        };
      });
    },
    [mutateState]
  );

  const openMiniIslandWindow = useCallback(() => {
    const base = window.location.href.split('?')[0].split('#')[0];
    const url = `${base}?float=island`;
    const width = 460;
    const height = 148;
    const left = Math.max(40, Math.round((window.screen.availWidth - width) / 2));
    const top = 16;
    window.open(
      url,
      'nhp-dynamic-island',
      `popup=yes,width=${width},height=${height},left=${left},top=${top},resizable=yes,scrollbars=no`
    );
  }, []);

  const floatIslandInPiP = useCallback(async () => {
    if (onRequestIslandPiP) {
      await onRequestIslandPiP();
    } else {
      openMiniIslandWindow();
    }
  }, [onRequestIslandPiP, openMiniIslandWindow]);

  const openMiniFloatWindow = useCallback((cardIds: string[]) => {
    if (!cardIds.length) return;
    const base = window.location.href.split('?')[0].split('#')[0];
    const url = `${base}?float=${encodeURIComponent(cardIds.join(','))}`;
    const height = Math.min(820, Math.max(360, cardIds.length * 320 + 68));
    const width = cardIds.length === 1 ? 430 : 460;
    const left = Math.max(40, window.screen.availWidth - width - 32);
    const top = 64;
    window.open(
      url,
      `nhp-float-${cardIds.join('-')}`,
      `popup=yes,width=${width},height=${height},left=${left},top=${top},resizable=yes,scrollbars=yes`
    );
  }, []);

  const floatCardsInPiP = useCallback(
    async (cardIds: string[]) => {
      if (!cardIds.length) return;
      if (onRequestPiP) {
        await onRequestPiP(cardIds);
      } else {
        openMiniFloatWindow(cardIds);
      }
    },
    [onRequestPiP, openMiniFloatWindow]
  );

  const applySharedTemplate = useCallback(
    async (template: ShareTemplatePayload, authOrToken?: AuthSession | string) => {
      const def = createDefaultState();
      const today = formatDateISO();
      const nextState: PersistedAppState = {
        ...def,
        updatedAt: Date.now(),
        theme: { ...def.theme, ...template.theme },
        boards: template.boards.length > 0 ? template.boards : def.boards,
        activeBoardId: template.boards[0]?.id || def.activeBoardId,
        data: {
          ...def.data,
          shortcuts:
            template.shortcuts && template.shortcuts.length > 0
              ? template.shortcuts
              : def.data.shortcuts,
          agendaDate: today,
          agenda: [
            { id: 'fa-1', text: '体验一下主题换肤与白噪音番茄钟', period: 'morning', dueDate: today, done: false },
            { id: 'fa-2', text: '点开任意待办试试日期与闹钟提醒，会自动显示在月历上', period: 'afternoon', dueDate: today, done: false },
            { id: 'fa-3', text: '把今天最重要的一件事写进这里 ✨', period: 'evening', dueDate: today, done: false },
          ],
          notes: [
            {
              id: 'fn-welcome',
              title: `来自 ${template.fromName || '好友'} 的欢迎便签`,
              content:
                template.welcomeNote ||
                '欢迎使用 newHomePage！这是为你准备好的专属效率首页，你的所有数据均独立加密同步，与分享者互不可见。',
              updatedAt: Date.now(),
            },
          ],
          sound: { ...def.data.sound, completedSessionsToday: 0, sessionsDate: today },
          focusLog: { dailyMinutes: {}, sessions: [] },
        },
      };

      saveStateLocal(nextState);
      setState(nextState);
      stateRef.current = nextState;

      if (authOrToken && typeof authOrToken === 'object' && authOrToken.token) {
        await setAuthSession(authOrToken, 'push');
      } else if (typeof authOrToken === 'string' && authOrToken.trim().length >= 6) {
        const nextSync: SyncConfig = {
          provider: 'cloudflare',
          endpoint:
            typeof window !== 'undefined' && window.location.protocol.startsWith('http')
              ? ''
              : DEFAULT_CLOUD_ORIGIN,
          token: authOrToken.trim(),
          autoSync: true,
        };
        setSyncConfigState(nextSync);
        syncConfigRef.current = nextSync;
        saveSyncConfig(nextSync);
        await syncNow(true);
      }
    },
    [setAuthSession, syncNow]
  );

  // State Mutators
  const setActiveBoardId = useCallback(
    (id: string) => mutateState((s) => ({ ...s, activeBoardId: id })),
    [mutateState]
  );

  const setSearchEngineId = useCallback(
    (id: string) => mutateState((s) => ({ ...s, searchEngineId: id })),
    [mutateState]
  );

  const updateTheme = useCallback(
    (patch: Partial<ThemeConfig>) =>
      mutateState((s) => ({ ...s, theme: { ...s.theme, ...patch } })),
    [mutateState]
  );

  const updateData = useCallback(
    <K extends keyof CardDataStore>(
      key: K,
      updater: CardDataStore[K] | ((prev: CardDataStore[K]) => CardDataStore[K])
    ) => {
      mutateState((s) => ({
        ...s,
        data: {
          ...s.data,
          [key]:
            typeof updater === 'function'
              ? (updater as (prev: CardDataStore[K]) => CardDataStore[K])(s.data[key])
              : updater,
        },
      }));
    },
    [mutateState]
  );

  const addBoard = useCallback(
    (name: string) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      const id = `board-${Date.now()}`;
      mutateState((s) => ({
        ...s,
        activeBoardId: id,
        boards: [...s.boards, { id, name: trimmed, icon: 'layout', cards: [] }],
      }));
    },
    [mutateState]
  );

  const renameBoard = useCallback(
    (boardId: string, name: string) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      mutateState((s) => ({
        ...s,
        boards: s.boards.map((b) => (b.id === boardId ? { ...b, name: trimmed } : b)),
      }));
    },
    [mutateState]
  );

  const deleteBoard = useCallback(
    (boardId: string) => {
      mutateState((s) => {
        if (s.boards.length <= 1) return s;
        const remaining = s.boards.filter((b) => b.id !== boardId);
        return {
          ...s,
          boards: remaining,
          activeBoardId: s.activeBoardId === boardId ? remaining[0].id : s.activeBoardId,
        };
      });
    },
    [mutateState]
  );

  const addCard = useCallback(
    (card: CardInstance, targetBoardId?: string) => {
      mutateState((s) => {
        const bid = targetBoardId || s.activeBoardId;
        return {
          ...s,
          boards: s.boards.map((b) => (b.id === bid ? { ...b, cards: [...b.cards, card] } : b)),
        };
      });
    },
    [mutateState]
  );

  const removeCard = useCallback(
    (cardId: string) => {
      mutateState((s) => ({
        ...s,
        boards: s.boards.map((b) => ({
          ...b,
          cards: b.cards.filter((c) => c.id !== cardId),
        })),
      }));
    },
    [mutateState]
  );

  const renameCard = useCallback(
    (cardId: string, nextTitle: string) => {
      const trimmed = nextTitle.trim();
      mutateState((s) => ({
        ...s,
        boards: s.boards.map((b) => ({
          ...b,
          cards: b.cards.map((c) => {
            if (c.id !== cardId) return c;
            return {
              ...c,
              title: trimmed || undefined,
              custom: c.custom ? { ...c.custom, title: trimmed || c.custom.title } : undefined,
            };
          }),
        })),
      }));
    },
    [mutateState]
  );

  const resizeCard = useCallback(
    (cardId: string, size: CardSize) => {
      mutateState((s) => ({
        ...s,
        boards: s.boards.map((b) => ({
          ...b,
          cards: b.cards.map((c) => (c.id === cardId ? { ...c, size } : c)),
        })),
      }));
    },
    [mutateState]
  );

  const reorderCards = useCallback(
    (sourceId: string, targetId: string) => {
      if (sourceId === targetId) return;
      mutateState((s) => ({
        ...s,
        boards: s.boards.map((b) => {
          if (b.id !== s.activeBoardId) return b;
          const fromIdx = b.cards.findIndex((c) => c.id === sourceId);
          const toIdx = b.cards.findIndex((c) => c.id === targetId);
          if (fromIdx === -1 || toIdx === -1) return b;
          const nextCards = [...b.cards];
          const [moved] = nextCards.splice(fromIdx, 1);
          nextCards.splice(toIdx, 0, moved);
          return { ...b, cards: nextCards };
        }),
      }));
    },
    [mutateState]
  );

  const moveCardStep = useCallback(
    (cardId: string, direction: -1 | 1) => {
      mutateState((s) => ({
        ...s,
        boards: s.boards.map((b) => {
          if (b.id !== s.activeBoardId) return b;
          const idx = b.cards.findIndex((c) => c.id === cardId);
          const nextIdx = idx + direction;
          if (idx === -1 || nextIdx < 0 || nextIdx >= b.cards.length) return b;
          const nextCards = [...b.cards];
          const [moved] = nextCards.splice(idx, 1);
          nextCards.splice(nextIdx, 0, moved);
          return { ...b, cards: nextCards };
        }),
      }));
    },
    [mutateState]
  );

  const moveCardToBoard = useCallback(
    (cardId: string, targetBoardId: string) => {
      mutateState((s) => {
        let moving: CardInstance | null = null;
        const stripped = s.boards.map((b) => {
          const found = b.cards.find((c) => c.id === cardId);
          if (found) moving = found;
          return { ...b, cards: b.cards.filter((c) => c.id !== cardId) };
        });
        if (!moving) return s;
        return {
          ...s,
          boards: stripped.map((b) =>
            b.id === targetBoardId ? { ...b, cards: [...b.cards, moving!] } : b
          ),
        };
      });
    },
    [mutateState]
  );

  const updateCustomCardData = useCallback(
    (cardId: string, data: Record<string, unknown>) => {
      mutateState((s) => ({
        ...s,
        boards: s.boards.map((b) => ({
          ...b,
          cards: b.cards.map((c) =>
            c.id === cardId && c.custom ? { ...c, custom: { ...c.custom, data } } : c
          ),
        })),
      }));
    },
    [mutateState]
  );

  const updateSyncConfig = useCallback((next: SyncConfig) => {
    setSyncConfigState(next);
    saveSyncConfig(next);
  }, []);

  const updateAIConfig = useCallback((next: AIConfig) => {
    setAIConfigState(next);
    saveAIConfig(next);
  }, []);

  const exportBackupJson = useCallback(() => {
    return JSON.stringify(stateRef.current, null, 2);
  }, []);

  const importBackupJson = useCallback(
    (raw: string): { ok: boolean; message: string } => {
      try {
        const parsed = JSON.parse(raw) as PersistedAppState;
        if (!parsed || !Array.isArray(parsed.boards) || !parsed.data) {
          return { ok: false, message: 'JSON 格式不符合 newHomePage 备份规范' };
        }
        const normalized = normalizeState(parsed);
        normalized.updatedAt = Date.now();
        saveStateLocal(normalized);
        setState(normalized);
        if (syncConfigRef.current.provider !== 'none' && syncConfigRef.current.autoSync) {
          void syncNow(true);
        }
        return { ok: true, message: '恢复成功！所有看板与卡片数据已载入' };
      } catch {
        return { ok: false, message: 'JSON 解析失败，请检查文件内容是否完整' };
      }
    },
    [syncNow]
  );

  const resetAllToDefaults = useCallback(() => {
    const def = createDefaultState();
    saveStateLocal(def);
    setState(def);
  }, []);

  const activeBoard = useMemo(
    () => state.boards.find((b) => b.id === state.activeBoardId) || state.boards[0],
    [state.boards, state.activeBoardId]
  );

  const value: AppContextValue = {
    state,
    activeBoard,
    nowTick,
    todayIso,
    authSession,
    setAuthSession,
    replaceStateFromRemote,
    activeAlerts,
    completeAlertTodo,
    snoozeAlertTodo,
    dismissAlertTodo,
    syncConfig,
    syncStatus,
    aiConfig,
    zenMode,
    setZenMode,
    privacyMode,
    setPrivacyMode,
    togglePrivacyMode,
    quickAddWater,
    audioPlaying,
    toggleAudio,
    pomodoro,
    togglePomodoro,
    resetPomodoro,
    switchPomodoroPhase,
    setPomodoroDurations,
    logFocusMinutes,
    clearFocusLog,
    applySharedTemplate,
    openFocusReport: () => onOpenFocusReport?.(),
    floatCardsInPiP,
    floatIslandInPiP,
    openMiniFloatWindow,
    openMiniIslandWindow,
    pipCardIds,
    pipMode,
    closePiP: () => onClosePiP?.(),
    setActiveBoardId,
    setSearchEngineId,
    updateTheme,
    updateData,
    addBoard,
    renameBoard,
    deleteBoard,
    addCard,
    removeCard,
    renameCard,
    resizeCard,
    reorderCards,
    moveCardStep,
    moveCardToBoard,
    updateCustomCardData,
    updateSyncConfig,
    updateAIConfig,
    syncNow,
    exportBackupJson,
    importBackupJson,
    resetAllToDefaults,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
