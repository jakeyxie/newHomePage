import React, { useMemo, useState } from 'react';
import { Droplets, Plus, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { formatDateISO } from '../../data/defaults';
import { calculateNutritionTargets } from '../../services/nutritionService';
import { useApp } from '../../store/AppContext';
import { BodyProfileModal } from '../modals/BodyProfileModal';

const QUICK_CUPS = [
  { label: '+150', ml: 150 },
  { label: '+250', ml: 250 },
  { label: '+350', ml: 350 },
  { label: '+500', ml: 500 },
];

export const HydrationCard: React.FC = () => {
  const { state, todayIso, updateData } = useApp();
  const profile = state.data.bodyProfile;
  const hydration = state.data.hydration || { dailyMl: {}, logs: {} };

  const [profileOpen, setProfileOpen] = useState(false);
  const [customMl, setCustomMl] = useState('');

  const targets = useMemo(() => calculateNutritionTargets(profile), [profile]);
  const goalMl = targets.waterMl;
  const currentMl = hydration.dailyMl?.[todayIso] || 0;
  const todayLogs = hydration.logs?.[todayIso] || [];

  const ratio = Math.min(1, currentMl / Math.max(1, goalMl));
  const pct = Math.round(ratio * 100);
  const remainingMl = Math.max(0, goalMl - currentMl);

  // Recent 7 days completion dots
  const last7Days = useMemo(() => {
    const [y, m, d] = todayIso.split('-').map(Number);
    const base = new Date(y || 2026, (m || 1) - 1, d || 1);
    return Array.from({ length: 7 }, (_, idx) => {
      const dt = new Date(base);
      dt.setDate(base.getDate() - (6 - idx));
      const iso = formatDateISO(dt);
      const ml = hydration.dailyMl?.[iso] || 0;
      return {
        iso,
        day: dt.getDate(),
        pct: Math.min(100, Math.round((ml / Math.max(1, goalMl)) * 100)),
        reached: ml >= goalMl,
        isToday: iso === todayIso,
      };
    });
  }, [todayIso, hydration.dailyMl, goalMl]);

  const addWater = (ml: number) => {
    const amount = Math.max(10, Math.min(2000, Math.round(ml)));
    const now = new Date();
    const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    updateData('hydration', (prev) => {
      const prevMl = prev?.dailyMl?.[todayIso] || 0;
      const prevLogs = prev?.logs?.[todayIso] || [];
      return {
        dailyMl: { ...(prev?.dailyMl || {}), [todayIso]: prevMl + amount },
        logs: {
          ...(prev?.logs || {}),
          [todayIso]: [{ id: `w-${Date.now()}`, ml: amount, time }, ...prevLogs].slice(0, 30),
        },
      };
    });
  };

  const undoLast = () => {
    if (todayLogs.length === 0) return;
    const [latest, ...rest] = todayLogs;
    updateData('hydration', (prev) => {
      const prevMl = prev?.dailyMl?.[todayIso] || 0;
      return {
        dailyMl: { ...(prev?.dailyMl || {}), [todayIso]: Math.max(0, prevMl - latest.ml) },
        logs: { ...(prev?.logs || {}), [todayIso]: rest },
      };
    });
  };

  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - ratio);

  return (
    <div className="flex flex-col h-full justify-between gap-2.5">
      {/* Top Ring + Stats */}
      <div className="flex items-center gap-3.5">
        <div className="relative w-[92px] h-[92px] shrink-0">
          <svg viewBox="0 0 96 96" className="w-full h-full -rotate-90">
            <circle
              cx="48"
              cy="48"
              r={radius}
              fill="none"
              stroke="var(--nhp-tile)"
              strokeWidth="8"
            />
            <circle
              cx="48"
              cy="48"
              r={radius}
              fill="none"
              stroke="var(--nhp-accent)"
              strokeWidth="8"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              style={{ transition: 'stroke-dashoffset 320ms ease' }}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-lg font-bold tabular-nums text-[var(--nhp-text)] leading-none">
              {pct}%
            </span>
            <Droplets className="w-3 h-3 mt-1" style={{ color: 'var(--nhp-accent)' }} />
          </div>
        </div>

        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] text-[var(--nhp-muted)]">今日饮水</span>
            <button
              type="button"
              onClick={() => setProfileOpen(true)}
              className="inline-flex items-center gap-0.5 text-[10px] px-1.5 py-0.5 rounded-md nhp-tile text-[var(--nhp-muted)] hover:text-[var(--nhp-accent)] cursor-pointer"
              title="按身高体重自动推荐目标"
            >
              <SlidersHorizontal className="w-2.5 h-2.5" /> {profile.weightKg}kg推荐
            </button>
          </div>
          <div className="text-xl font-bold tabular-nums text-[var(--nhp-text)] leading-tight">
            {currentMl.toLocaleString()}
            <span className="text-xs font-normal text-[var(--nhp-muted)]">
              {' '}
              / {goalMl.toLocaleString()} ml
            </span>
          </div>
          <div className="text-[11px] text-[var(--nhp-muted)]">
            {remainingMl > 0 ? `还差 ${remainingMl} ml 达标` : '🎉 今日饮水已达标！'}
          </div>
        </div>
      </div>

      {/* Quick Cup Buttons + Custom Input */}
      <div className="space-y-1.5">
        <div className="grid grid-cols-4 gap-1.5">
          {QUICK_CUPS.map((c) => (
            <button
              key={c.ml}
              type="button"
              onClick={() => addWater(c.ml)}
              className="py-1.5 rounded-xl text-[11px] font-semibold tabular-nums cursor-pointer transition-transform active:scale-95"
              style={{ background: 'var(--nhp-accent-soft)', color: 'var(--nhp-accent)' }}
            >
              {c.label}ml
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            const v = Number(customMl);
            if (v > 0) {
              addWater(v);
              setCustomMl('');
            }
          }}
          className="flex items-center gap-1.5"
        >
          <input
            type="number"
            min={10}
            max={2000}
            value={customMl}
            onChange={(e) => setCustomMl(e.target.value)}
            placeholder="自定义 ml…"
            className="flex-1 min-w-0 px-2.5 py-1.5 rounded-xl nhp-tile text-xs text-[var(--nhp-text)] tabular-nums outline-none"
          />
          <button
            type="submit"
            disabled={!customMl}
            className="px-2.5 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-0.5 cursor-pointer disabled:opacity-45"
            style={{ background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }}
          >
            <Plus className="w-3.5 h-3.5" /> 记
          </button>
          <button
            type="button"
            onClick={undoLast}
            disabled={todayLogs.length === 0}
            title="撤销上一杯"
            className="w-7 h-7 rounded-xl nhp-tile inline-flex items-center justify-center text-[var(--nhp-muted)] hover:text-[var(--nhp-text)] cursor-pointer disabled:opacity-40"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </form>
      </div>

      {/* Bottom: 7-day dots + Latest Sip */}
      <div className="flex items-center justify-between gap-2 pt-0.5 text-[10px] text-[var(--nhp-muted)]">
        <div className="flex items-center gap-1">
          {last7Days.map((d) => (
            <span
              key={d.iso}
              title={`${d.iso} · ${d.pct}%`}
              className="w-4 h-4 rounded-md inline-flex items-center justify-center text-[9px] font-semibold tabular-nums"
              style={
                d.reached
                  ? { background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }
                  : d.pct > 0
                    ? { background: 'var(--nhp-accent-soft)', color: 'var(--nhp-accent)' }
                    : {
                        background: 'var(--nhp-tile)',
                        color: 'var(--nhp-muted)',
                        boxShadow: d.isToday ? 'inset 0 0 0 1px var(--nhp-accent)' : undefined,
                      }
              }
            >
              {d.day}
            </span>
          ))}
        </div>
        <span className="truncate tabular-nums">
          {todayLogs[0] ? `最近 ${todayLogs[0].time} +${todayLogs[0].ml}ml` : '今日暂无记录'}
        </span>
      </div>

      <BodyProfileModal open={profileOpen} onClose={() => setProfileOpen(false)} />
    </div>
  );
};
