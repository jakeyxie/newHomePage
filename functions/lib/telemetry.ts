/**
 * Lightweight KV-efficient usage & security telemetry for Admin Dashboard.
 * Avoids writing on high-frequency 25s heartbeat polls (?meta=1) to stay cleanly within KV free tier.
 */

import type { AuthEnv, ClientMeta, KVNamespaceLike } from './authCrypto';

export type AuditEventType =
  | 'login_ok'
  | 'login_fail'
  | 'login_locked'
  | 'register_ok'
  | 'register_blocked'
  | 'share_created'
  | 'admin_action';

export interface AuditEvent {
  ts: number;
  type: AuditEventType;
  username: string;
  ip: string;
  country: string;
  device: string;
  detail: string;
}

export interface DailyTrafficStat {
  date: string; // YYYY-MM-DD (UTC+8 friendly or UTC ISO)
  logins: number;
  loginFails: number;
  lockouts: number;
  registrations: number;
  registerBlocked: number;
  syncPuts: number;
  syncGets: number;
  aiBalanceCalls: number;
  shareCreates: number;
  activeUsers: string[];
}

export interface UserUsageStats {
  uid: string;
  username: string;
  displayName: string;
  syncPuts: number;
  syncGets: number;
  lastActiveAt: number;
  lastGetRecordedAt?: number;
  lastIp: string;
  lastCountry: string;
  lastDevice: string;
  boardCount: number;
  cardCount: number;
  todoCount: number;
  focusMinutesTotal: number;
  payloadBytes: number;
}

export function formatTodayUTC8(ts = Date.now()): string {
  const d = new Date(ts + 8 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 10);
}

export function emptyDailyStat(date: string): DailyTrafficStat {
  return {
    date,
    logins: 0,
    loginFails: 0,
    lockouts: 0,
    registrations: 0,
    registerBlocked: 0,
    syncPuts: 0,
    syncGets: 0,
    aiBalanceCalls: 0,
    shareCreates: 0,
    activeUsers: [],
  };
}

export async function recordAuditEvent(
  kv: KVNamespaceLike | undefined,
  event: Omit<AuditEvent, 'ts'>
): Promise<void> {
  if (!kv) return;
  try {
    const raw = await kv.get('stats:events');
    const prev: AuditEvent[] = raw ? (JSON.parse(raw) as AuditEvent[]) : [];
    const next: AuditEvent[] = [{ ts: Date.now(), ...event }, ...prev].slice(0, 120);
    await kv.put('stats:events', JSON.stringify(next));
  } catch {
    // never break primary request flow on telemetry error
  }
}

export async function bumpDailyStat(
  kv: KVNamespaceLike | undefined,
  field: keyof Omit<DailyTrafficStat, 'date' | 'activeUsers'>,
  activeUsername?: string
): Promise<void> {
  if (!kv) return;
  try {
    const date = formatTodayUTC8();
    const key = `stats:daily:${date}`;
    const raw = await kv.get(key);
    const stat: DailyTrafficStat = raw
      ? { ...emptyDailyStat(date), ...(JSON.parse(raw) as Partial<DailyTrafficStat>) }
      : emptyDailyStat(date);

    stat[field] = (stat[field] || 0) + 1;
    if (activeUsername) {
      const clean = activeUsername.trim().toLowerCase();
      if (clean && !stat.activeUsers.includes(clean)) {
        stat.activeUsers.push(clean);
      }
    }
    // Retain daily stats for 90 days automatically
    await kv.put(key, JSON.stringify(stat), { expirationTtl: 90 * 24 * 60 * 60 });
  } catch {
    // silent
  }
}

export function extractStateMetrics(stateObj: unknown): {
  boardCount: number;
  cardCount: number;
  todoCount: number;
  focusMinutesTotal: number;
} {
  try {
    const s = stateObj as {
      boards?: Array<{ cards?: unknown[] }>;
      data?: {
        agenda?: unknown[];
        focusLog?: { dailyMinutes?: Record<string, number> };
      };
    };
    const boards = Array.isArray(s?.boards) ? s.boards : [];
    const cardCount = boards.reduce(
      (sum, b) => sum + (Array.isArray(b?.cards) ? b.cards.length : 0),
      0
    );
    const todoCount = Array.isArray(s?.data?.agenda) ? s.data.agenda.length : 0;
    const daily = s?.data?.focusLog?.dailyMinutes || {};
    const focusMinutesTotal = Object.values(daily).reduce(
      (acc, v) => acc + (typeof v === 'number' && Number.isFinite(v) ? v : 0),
      0
    );
    return {
      boardCount: boards.length,
      cardCount,
      todoCount,
      focusMinutesTotal: Math.round(focusMinutesTotal),
    };
  } catch {
    return { boardCount: 0, cardCount: 0, todoCount: 0, focusMinutesTotal: 0 };
  }
}

export async function recordUserSyncActivity(
  env: AuthEnv,
  params: {
    uid: string;
    username: string;
    displayName: string;
    kind: 'put' | 'get';
    meta: ClientMeta;
    stateObj?: unknown;
    payloadBytes?: number;
  }
): Promise<void> {
  const kv = env.NHP_SYNC_KV;
  if (!kv) return;
  try {
    const key = `stats:user:${params.uid}`;
    const raw = await kv.get(key);
    const now = Date.now();
    const prev: UserUsageStats = raw
      ? (JSON.parse(raw) as UserUsageStats)
      : {
          uid: params.uid,
          username: params.username,
          displayName: params.displayName,
          syncPuts: 0,
          syncGets: 0,
          lastActiveAt: now,
          lastIp: params.meta.ip,
          lastCountry: params.meta.country,
          lastDevice: params.meta.device,
          boardCount: 0,
          cardCount: 0,
          todoCount: 0,
          focusMinutesTotal: 0,
          payloadBytes: 0,
        };

    // Throttle GET stat writes to at most once every 5 minutes per user to protect KV write quota
    if (params.kind === 'get' && prev.lastGetRecordedAt && now - prev.lastGetRecordedAt < 5 * 60 * 1000) {
      return;
    }

    const metrics = params.stateObj ? extractStateMetrics(params.stateObj) : null;
    const next: UserUsageStats = {
      ...prev,
      username: params.username,
      displayName: params.displayName,
      syncPuts: params.kind === 'put' ? (prev.syncPuts || 0) + 1 : prev.syncPuts || 0,
      syncGets: params.kind === 'get' ? (prev.syncGets || 0) + 1 : prev.syncGets || 0,
      lastActiveAt: now,
      lastGetRecordedAt: params.kind === 'get' ? now : prev.lastGetRecordedAt,
      lastIp: params.meta.ip,
      lastCountry: params.meta.country,
      lastDevice: params.meta.device,
      boardCount: metrics ? metrics.boardCount : prev.boardCount,
      cardCount: metrics ? metrics.cardCount : prev.cardCount,
      todoCount: metrics ? metrics.todoCount : prev.todoCount,
      focusMinutesTotal: metrics ? metrics.focusMinutesTotal : prev.focusMinutesTotal,
      payloadBytes: typeof params.payloadBytes === 'number' ? params.payloadBytes : prev.payloadBytes,
    };

    await Promise.all([
      kv.put(key, JSON.stringify(next)),
      bumpDailyStat(kv, params.kind === 'put' ? 'syncPuts' : 'syncGets', params.username),
    ]);
  } catch {
    // silent
  }
}
