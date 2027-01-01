import type { AuthSession, DayMeals, FoodEntry, PersistedAppState, SyncConfig } from '../../types';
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

function isSeedOnlyMeals(day?: DayMeals): boolean {
  if (!day) return true;
  const all: FoodEntry[] = [
    ...(day.breakfast || []),
    ...(day.lunch || []),
    ...(day.dinner || []),
    ...(day.snack || []),
  ];
  if (all.length === 0) return true;
  return all.every((f) => typeof f.id === 'string' && f.id.startsWith('f-init-'));
}

function isSeedOnlyHydration(logs?: Array<{ id: string }>): boolean {
  if (!logs || logs.length === 0) return true;
  return logs.every((l) => typeof l.id === 'string' && l.id.startsWith('h-init-'));
}

/**
 * Preserves long-term historical logs (meals, hydration, focus sessions, weight log)
 * across devices so an older or newly logged-in device never wipes past days' memory.
 */
export function mergeLongTermLogs(
  primary: PersistedAppState,
  secondary: PersistedAppState
): PersistedAppState {
  // Never merge unedited blank default seed entries onto real user data
  if (!secondary?.updatedAt || secondary.updatedAt <= 0) return primary;

  const mergedMealsLogs: Record<string, DayMeals> = {
    ...(secondary.data?.meals?.dailyLogs || {}),
  };
  for (const [date, day] of Object.entries(primary.data?.meals?.dailyLogs || {})) {
    const existing = mergedMealsLogs[date];
    if (!existing || isSeedOnlyMeals(existing) || !isSeedOnlyMeals(day)) {
      mergedMealsLogs[date] = day;
    }
  }
  // Remove seed-only entries if any real meal log exists
  const hasRealMeal = Object.values(mergedMealsLogs).some((d) => !isSeedOnlyMeals(d));
  if (hasRealMeal) {
    for (const [date, day] of Object.entries(mergedMealsLogs)) {
      if (isSeedOnlyMeals(day)) delete mergedMealsLogs[date];
    }
  }

  const mergedHydMl: Record<string, number> = {
    ...(secondary.data?.hydration?.dailyMl || {}),
    ...(primary.data?.hydration?.dailyMl || {}),
  };
  const mergedHydLogs: Record<string, Array<{ id: string; ml: number; time: string }>> = {
    ...(secondary.data?.hydration?.logs || {}),
    ...(primary.data?.hydration?.logs || {}),
  };
  const hasRealHyd = Object.values(mergedHydLogs).some((l) => !isSeedOnlyHydration(l));
  if (hasRealHyd) {
    for (const [date, logs] of Object.entries(mergedHydLogs)) {
      if (isSeedOnlyHydration(logs)) {
        delete mergedHydLogs[date];
        delete mergedHydMl[date];
      }
    }
  }

  // Focus sessions union by id
  const focusDaily: Record<string, number> = {
    ...(secondary.data?.focusLog?.dailyMinutes || {}),
  };
  for (const [date, mins] of Object.entries(primary.data?.focusLog?.dailyMinutes || {})) {
    focusDaily[date] = Math.max(focusDaily[date] || 0, mins || 0);
  }
  const seenSessions = new Set<string>();
  const mergedSessions = [
    ...(primary.data?.focusLog?.sessions || []),
    ...(secondary.data?.focusLog?.sessions || []),
  ]
    .filter((s) => {
      if (!s?.id || seenSessions.has(s.id)) return false;
      seenSessions.add(s.id);
      return true;
    })
    .sort((a, b) => (b.completedAt || 0) - (a.completedAt || 0))
    .slice(0, 400);

  // Weight log union by date
  const weightMap = new Map<string, { date: string; weightKg: number }>();
  for (const w of secondary.data?.meals?.weightLog || []) {
    if (w?.date && w.weightKg > 0) weightMap.set(w.date, w);
  }
  for (const w of primary.data?.meals?.weightLog || []) {
    if (w?.date && w.weightKg > 0) weightMap.set(w.date, w);
  }
  const mergedWeightLog = Array.from(weightMap.values()).sort((a, b) =>
    a.date.localeCompare(b.date)
  );

  return {
    ...primary,
    data: {
      ...primary.data,
      meals: {
        ...primary.data.meals,
        dailyLogs: mergedMealsLogs,
        weightLog: mergedWeightLog.length > 0 ? mergedWeightLog : primary.data.meals.weightLog,
        dietMemoryNote:
          primary.data.meals.dietMemoryNote ?? secondary.data?.meals?.dietMemoryNote,
      },
      hydration: {
        dailyMl: mergedHydMl,
        logs: mergedHydLogs,
      },
      focusLog: {
        dailyMinutes: focusDaily,
        sessions: mergedSessions,
      },
    },
  };
}

/**
 * Safe bidirectional Local-First sync:
 * - forcePull=true (used right after signing into an existing account): ALWAYS pull cloud state if cloud has data!
 * - Unedited default state (localState.updatedAt === 0): NEVER push over existing cloud data!
 * - Otherwise compares timestamps and safely preserves long-term historical logs.
 */
export async function runSyncCycle(
  provider: SyncProvider,
  localState: PersistedAppState,
  preferLocal = false,
  forcePull = false
): Promise<SyncCycleResult> {
  const remote = await provider.pull();
  const now = Date.now();

  if (!remote || !remote.state) {
    // Only push if local has real edits or explicitly asked (e.g. brand new account registration)
    if (localState.updatedAt > 0 || preferLocal) {
      const toPush = localState.updatedAt > 0 ? localState : { ...localState, updatedAt: now };
      await provider.push(toPush);
      return { action: 'pushed', state: toPush, syncedAt: now };
    }
    return { action: 'noop', state: localState, syncedAt: now };
  }

  // Fresh device (updatedAt === 0) or explicit login force-pull -> ALWAYS trust cloud data!
  if (forcePull || (!preferLocal && localState.updatedAt <= 0)) {
    const merged = mergeLongTermLogs(remote.state, localState);
    return { action: 'pulled', state: merged, syncedAt: now };
  }

  if (!preferLocal && remote.updatedAt > localState.updatedAt) {
    const merged = mergeLongTermLogs(remote.state, localState);
    return { action: 'pulled', state: merged, syncedAt: now };
  }

  if (localState.updatedAt > remote.updatedAt || preferLocal) {
    const merged = mergeLongTermLogs(localState, remote.state);
    await provider.push(merged);
    return { action: 'pushed', state: merged, syncedAt: now };
  }

  return { action: 'noop', state: localState, syncedAt: now };
}
