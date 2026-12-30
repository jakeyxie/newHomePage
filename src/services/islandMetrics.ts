import type {
  CardInstance,
  CountdownItem,
  IslandConfig,
  IslandPillWidgetId,
  PersistedAppState,
} from '../types';
import { calculateNutritionTargets } from './nutritionService';
import { getWeatherMeta } from './weatherUtils';

export interface IslandPillMeta {
  id: IslandPillWidgetId;
  label: string;
  desc: string;
  emoji: string;
  privacySensitive?: boolean;
}

export const ALL_ISLAND_PILLS: IslandPillMeta[] = [
  { id: 'clock', label: '时钟', desc: '实时 24 小时时间', emoji: '🕒' },
  { id: 'weather', label: '迷你天气', desc: '天气图标与实时温度', emoji: '⛅' },
  { id: 'pomodoro', label: '番茄钟', desc: '倒计时胶囊，点击直启/暂停', emoji: '🍅' },
  { id: 'audio', label: '白噪音波形', desc: '播放律动条，点击开关声景', emoji: '🎧' },
  { id: 'hydration', label: '喝水进度', desc: '今日饮水达成百分比', emoji: '💧' },
  { id: 'protein', label: '蛋白质进度', desc: '今日已摄入 / 目标克数', emoji: '🥩' },
  { id: 'todo', label: '待办提醒', desc: '未完成待办数 / 下条提醒', emoji: '✅', privacySensitive: true },
  { id: 'countdown', label: '最近倒数日', desc: '最近倒数日或周年纪念日', emoji: '⏳' },
  { id: 'ai-quota', label: 'AI 额度', desc: '置顶的 API 余额或套餐比例', emoji: '🤖', privacySensitive: true },
  { id: 'habits', label: '习惯完成度', desc: '今日习惯打卡完成比例', emoji: '🔥' },
];

export const DEFAULT_ISLAND_CONFIG: IslandConfig = {
  pills: ['clock', 'weather', 'pomodoro', 'audio', 'hydration', 'protein', 'todo'],
  mountedCardIds: ['c-agenda', 'c-sound', 'c-hydration', 'c-meals', 'c-snippets', 'c-ai-quota'],
};

function parseIso(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y || 2026, (m || 1) - 1, d || 1);
}

function daysUntilCountdown(cd: CountdownItem, todayIso: string): number {
  const today = parseIso(todayIso);
  const origin = parseIso(cd.targetDate);
  const dayMs = 86400000;
  if (cd.annualRepeat) {
    let nextDate = new Date(today.getFullYear(), origin.getMonth(), origin.getDate());
    if (nextDate.getTime() < today.getTime()) {
      nextDate = new Date(today.getFullYear() + 1, origin.getMonth(), origin.getDate());
    }
    return Math.round((nextDate.getTime() - today.getTime()) / dayMs);
  }
  return Math.round((origin.getTime() - today.getTime()) / dayMs);
}

export interface IslandSnapshot {
  weatherEmoji: string;
  weatherLabel: string;
  temp: number;
  waterMl: number;
  waterGoal: number;
  waterPct: number;
  proteinG: number;
  proteinGoal: number;
  proteinPct: number;
  pendingTodos: number;
  nextTodoText: string;
  nearestCountdown: { title: string; emoji: string; days: number } | null;
  pinnedQuotaName: string;
  pinnedQuotaValue: string;
  habitsDoneToday: number;
  habitsTotal: number;
}

export function computeIslandSnapshot(state: PersistedAppState, todayIso: string): IslandSnapshot {
  const weather = state.data.weather;
  const wMeta = getWeatherMeta(weather.weatherCode);
  const targets = calculateNutritionTargets(state.data.bodyProfile);

  const waterMl = state.data.hydration.dailyMl[todayIso] || 0;
  const waterGoal = Math.max(500, targets.waterMl);
  const waterPct = Math.min(100, Math.round((waterMl / waterGoal) * 100));

  const dayMeals = state.data.meals.dailyLogs?.[todayIso];
  let proteinSum = 0;
  if (dayMeals) {
    for (const slot of ['breakfast', 'lunch', 'dinner', 'snack'] as const) {
      for (const entry of dayMeals[slot] || []) {
        proteinSum += (Number(entry.protein) || 0) * (Number(entry.servings) || 1);
      }
    }
  }
  const proteinG = Math.round(proteinSum);
  const proteinGoal = Math.max(20, targets.proteinG);
  const proteinPct = Math.min(100, Math.round((proteinG / proteinGoal) * 100));

  const pending = state.data.agenda.filter((a) => !a.done);
  const nextTodo =
    pending.find((a) => a.alarmEnabled && a.dueDate && a.remindTime) ||
    pending.find((a) => a.period !== 'backlog') ||
    pending[0];

  const upcomingCountdowns = (state.data.countdowns || [])
    .map((cd) => ({
      title: cd.title,
      emoji: cd.emoji || '⏳',
      days: daysUntilCountdown(cd, todayIso),
    }))
    .filter((c) => c.days >= 0)
    .sort((a, b) => a.days - b.days);
  const nearestCountdown = upcomingCountdowns[0] || null;

  const quotas = state.data.aiQuotas || [];
  const pinnedQuota =
    quotas.find((q) => q.pinnedToIsland && q.balance !== null && q.balance !== undefined) ||
    quotas.find((q) => q.balance !== null && q.balance !== undefined) ||
    null;

  let pinnedQuotaValue = '';
  if (pinnedQuota && pinnedQuota.balance !== null && pinnedQuota.balance !== undefined) {
    if (pinnedQuota.currency === '%') {
      pinnedQuotaValue = `${Math.round(pinnedQuota.balance)}%`;
    } else if (pinnedQuota.currency === 'CNY') {
      pinnedQuotaValue = `¥${Number(pinnedQuota.balance).toFixed(pinnedQuota.balance >= 100 ? 0 : 1)}`;
    } else if (pinnedQuota.currency === 'USD') {
      pinnedQuotaValue = `$${Number(pinnedQuota.balance).toFixed(2)}`;
    } else {
      pinnedQuotaValue = `${pinnedQuota.balance} ${pinnedQuota.currency}`;
    }
  }

  const habits = state.data.habits || [];
  const habitsDoneToday = habits.filter((h) => Boolean(h.checks?.[todayIso])).length;

  return {
    weatherEmoji: wMeta.emoji,
    weatherLabel: wMeta.label,
    temp: weather.temp,
    waterMl,
    waterGoal,
    waterPct,
    proteinG,
    proteinGoal,
    proteinPct,
    pendingTodos: pending.length,
    nextTodoText: nextTodo?.text || '',
    nearestCountdown,
    pinnedQuotaName: pinnedQuota ? pinnedQuota.name.replace(/\s*API$/i, '') : '',
    pinnedQuotaValue,
    habitsDoneToday,
    habitsTotal: habits.length,
  };
}

/** Resolves ordered CardInstances mounted onto the Dynamic Island, gracefully handling renamed/deleted cards */
export function resolveMountedIslandCards(state: PersistedAppState): CardInstance[] {
  const allCards = state.boards.flatMap((b) => b.cards);
  const byId = new Map(allCards.map((c) => [c.id, c]));
  const ids = state.data.island?.mountedCardIds || [];
  const resolved = ids
    .map((id) => byId.get(id))
    .filter((c): c is CardInstance => Boolean(c));

  if (resolved.length > 0) return resolved;
  // Graceful fallback if user has never customized mountedCardIds and deleted all default IDs
  return allCards.slice(0, 4);
}
