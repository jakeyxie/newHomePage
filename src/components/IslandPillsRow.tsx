import React from 'react';
import {
  CheckSquare,
  Droplets,
  EyeOff,
  Flame,
  Play,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { IslandSnapshot } from '../services/islandMetrics';
import type { PomodoroState } from '../store/AppContext';
import type { IslandPillWidgetId } from '../types';

function formatMMSS(totalSec: number): string {
  const m = Math.floor(Math.max(0, totalSec) / 60);
  const s = Math.max(0, totalSec) % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

interface IslandPillsRowProps {
  pills: IslandPillWidgetId[];
  clockText: string;
  snapshot: IslandSnapshot;
  pomodoro: PomodoroState;
  audioPlaying: boolean;
  privacyMode: boolean;
  onTogglePomodoro: () => void;
  onToggleAudio: () => void;
  compact?: boolean;
}

export const IslandPillsRow: React.FC<IslandPillsRowProps> = ({
  pills,
  clockText,
  snapshot,
  pomodoro,
  audioPlaying,
  privacyMode,
  onTogglePomodoro,
  onToggleAudio,
  compact = false,
}) => {
  const isTimerActive = pomodoro.running || pomodoro.secondsLeft < pomodoro.totalSeconds;

  return (
    <div className="inline-flex items-center gap-1.5 sm:gap-2 min-w-0 overflow-hidden">
      {pills.map((id, idx) => {
        const key = `${id}-${idx}`;
        switch (id) {
          case 'clock':
            return (
              <span
                key={key}
                className="font-bold tracking-tight tabular-nums text-[13px] text-white shrink-0"
              >
                {clockText || '--:--'}
              </span>
            );

          case 'weather':
            return (
              <span
                key={key}
                className="inline-flex items-center gap-1 text-[12px] text-white/90 tabular-nums shrink-0"
                title={snapshot.weatherLabel}
              >
                <span>{snapshot.weatherEmoji}</span>
                <span>{snapshot.temp}°</span>
              </span>
            );

          case 'pomodoro':
            return (
              <button
                key={key}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onTogglePomodoro();
                }}
                title={pomodoro.running ? '点击暂停番茄钟' : '点击开始专注'}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold tabular-nums cursor-pointer transition-colors shrink-0"
                style={
                  pomodoro.running
                    ? { background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }
                    : isTimerActive
                      ? { background: 'rgba(255,255,255,0.16)', color: '#fff' }
                      : { background: 'rgba(255,255,255,0.09)', color: 'rgba(255,255,255,0.88)' }
                }
              >
                {pomodoro.running ? (
                  <span className="w-1.5 h-1.5 rounded-full bg-current animate-pulse" />
                ) : (
                  <Play className="w-2.5 h-2.5 fill-current" />
                )}
                <span>{formatMMSS(pomodoro.secondsLeft)}</span>
              </button>
            );

          case 'audio':
            return audioPlaying ? (
              <button
                key={key}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleAudio();
                }}
                title="白噪音播放中，点击静音"
                className="inline-flex items-end gap-[2px] h-3.5 px-1 cursor-pointer shrink-0"
                style={{ color: 'var(--nhp-accent)' }}
              >
                <span className="nhp-eq-bar w-[2.5px] h-3 rounded-full bg-current" style={{ animationDelay: '0ms' }} />
                <span className="nhp-eq-bar w-[2.5px] h-3.5 rounded-full bg-current" style={{ animationDelay: '220ms' }} />
                <span className="nhp-eq-bar w-[2.5px] h-2.5 rounded-full bg-current" style={{ animationDelay: '440ms' }} />
              </button>
            ) : (
              <button
                key={key}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleAudio();
                }}
                title="点击开启白噪音"
                className="w-5 h-5 rounded-full bg-white/[0.08] hover:bg-white/15 inline-flex items-center justify-center text-white/65 hover:text-white cursor-pointer shrink-0"
              >
                {compact ? <VolumeX className="w-3 h-3" /> : <Volume2 className="w-3 h-3" />}
              </button>
            );

          case 'hydration':
            return (
              <span
                key={key}
                title={`今日饮水 ${snapshot.waterMl} / ${snapshot.waterGoal} ml`}
                className="inline-flex items-center gap-0.5 text-[11px] text-sky-300 tabular-nums shrink-0"
              >
                <Droplets className="w-3 h-3" />
                <span>{snapshot.waterPct}%</span>
              </span>
            );

          case 'protein':
            return (
              <span
                key={key}
                title={`今日蛋白质 ${snapshot.proteinG}g / 目标 ${snapshot.proteinGoal}g (${snapshot.proteinPct}%)`}
                className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-emerald-500/15 text-[11px] text-emerald-300 font-medium tabular-nums shrink-0"
              >
                <span>🥩</span>
                <span>
                  {snapshot.proteinG}/{snapshot.proteinGoal}g
                </span>
              </span>
            );

          case 'todo':
            if (privacyMode) return null;
            return (
              <span
                key={key}
                title={snapshot.nextTodoText ? `下一条：${snapshot.nextTodoText}` : '待办已清零'}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-white/10 text-[11px] text-white/85 tabular-nums shrink-0"
              >
                <CheckSquare className="w-3 h-3 text-amber-300" />
                <span>{snapshot.pendingTodos}</span>
              </span>
            );

          case 'countdown':
            if (!snapshot.nearestCountdown) return null;
            return (
              <span
                key={key}
                title={`${snapshot.nearestCountdown.title}：${snapshot.nearestCountdown.days === 0 ? '就在今天' : `还有 ${snapshot.nearestCountdown.days} 天`}`}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-rose-500/15 text-[11px] text-rose-200 tabular-nums max-w-[110px] truncate shrink-0"
              >
                <span>{snapshot.nearestCountdown.emoji}</span>
                <span className="truncate">
                  {snapshot.nearestCountdown.days === 0
                    ? `${snapshot.nearestCountdown.title}·今天`
                    : `${snapshot.nearestCountdown.days}天`}
                </span>
              </span>
            );

          case 'ai-quota':
            if (privacyMode || !snapshot.pinnedQuotaValue) return null;
            return (
              <span
                key={key}
                title={`AI 额度：${snapshot.pinnedQuotaName} ${snapshot.pinnedQuotaValue}`}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-white/10 text-[11px] text-emerald-300 tabular-nums max-w-[116px] truncate shrink-0"
              >
                <span className="truncate">{snapshot.pinnedQuotaName}</span>
                <span className="font-semibold">{snapshot.pinnedQuotaValue}</span>
              </span>
            );

          case 'habits':
            if (snapshot.habitsTotal === 0) return null;
            return (
              <span
                key={key}
                title={`今日习惯打卡 ${snapshot.habitsDoneToday}/${snapshot.habitsTotal}`}
                className="inline-flex items-center gap-0.5 text-[11px] text-orange-300 tabular-nums shrink-0"
              >
                <Flame className="w-3 h-3" />
                <span>
                  {snapshot.habitsDoneToday}/{snapshot.habitsTotal}
                </span>
              </span>
            );

          default:
            return null;
        }
      })}

      {privacyMode && (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/25 text-amber-300 text-[11px] font-semibold shrink-0">
          <EyeOff className="w-3 h-3" />
          <span>演示保护</span>
        </span>
      )}
    </div>
  );
};
