import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardCopy,
  Droplets,
  EyeOff,
  Focus,
  Pause,
  Pin,
  Play,
  RotateCcw,
  Shield,
  ShieldOff,
  Sunrise,
  Sunset,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { calculateNutritionTargets } from '../services/nutritionService';
import { getWeatherMeta } from '../services/weatherUtils';
import { useApp } from '../store/AppContext';

function formatMMSS(totalSec: number): string {
  const m = Math.floor(Math.max(0, totalSec) / 60);
  const s = Math.max(0, totalSec) % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const DynamicIslandBar: React.FC = () => {
  const {
    state,
    todayIso,
    privacyMode,
    togglePrivacyMode,
    pomodoro,
    togglePomodoro,
    resetPomodoro,
    switchPomodoroPhase,
    audioPlaying,
    toggleAudio,
    setZenMode,
    quickAddWater,
    updateData,
    floatIslandInPiP,
    openMiniIslandWindow,
  } = useApp();

  const [expanded, setExpanded] = useState(false);
  const [clockText, setClockText] = useState('');
  const [dateLabel, setDateLabel] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const tick = () => {
      const d = new Date();
      const wk = ['日', '一', '二', '三', '四', '五', '六'][d.getDay()];
      setClockText(
        `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
      );
      setDateLabel(`${d.getMonth() + 1}月${d.getDate()}日 周${wk}`);
    };
    tick();
    const id = window.setInterval(tick, 10000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!expanded) return;
    const onOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setExpanded(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExpanded(false);
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onKey);
    };
  }, [expanded]);

  const weather = state.data.weather;
  const weatherMeta = useMemo(() => getWeatherMeta(weather.weatherCode), [weather.weatherCode]);
  const waterGoal = useMemo(
    () => calculateNutritionTargets(state.data.bodyProfile).waterMl,
    [state.data.bodyProfile]
  );
  const todayWater = state.data.hydration.dailyMl[todayIso] || 0;
  const waterPct = Math.min(100, Math.round((todayWater / Math.max(1, waterGoal)) * 100));

  const nextTodo = useMemo(() => {
    const pending = state.data.agenda.filter((a) => !a.done);
    const withAlarm = pending.find((a) => a.alarmEnabled && a.dueDate && a.remindTime);
    if (withAlarm) return withAlarm;
    const todayItems = pending.find((a) => a.period !== 'backlog');
    return todayItems || pending[0] || null;
  }, [state.data.agenda]);

  const pendingCount = useMemo(
    () => state.data.agenda.filter((a) => !a.done).length,
    [state.data.agenda]
  );

  const pinnedQuota = useMemo(() => {
    const list = state.data.aiQuotas || [];
    return (
      list.find((q) => q.pinnedToIsland && q.balance !== null && q.balance !== undefined) ||
      list.find((q) => q.balance !== null && q.balance !== undefined) ||
      null
    );
  }, [state.data.aiQuotas]);

  const topSnippet = useMemo(() => {
    const list = state.data.snippets || [];
    return list.find((s) => s.pinned) || list[0] || null;
  }, [state.data.snippets]);

  const isTimerActive = pomodoro.running || pomodoro.secondsLeft < pomodoro.totalSeconds;

  const formatQuotaShort = (q: NonNullable<typeof pinnedQuota>) => {
    if (q.balance === null || q.balance === undefined) return '--';
    if (q.currency === '%') return `${Math.round(q.balance)}%`;
    if (q.currency === 'CNY') return `¥${Number(q.balance).toFixed(q.balance >= 100 ? 0 : 1)}`;
    if (q.currency === 'USD') return `$${Number(q.balance).toFixed(2)}`;
    return `${q.balance} ${q.currency}`;
  };

  const handleCopySnippet = async () => {
    if (!topSnippet || privacyMode) return;
    try {
      await navigator.clipboard.writeText(topSnippet.content);
      setCopiedId(topSnippet.id);
      window.setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleCompleteNextTodo = () => {
    if (!nextTodo) return;
    updateData('agenda', (prev) =>
      prev.map((a) => (a.id === nextTodo.id ? { ...a, done: true } : a))
    );
  };

  return (
    <div ref={containerRef} className="relative flex justify-center z-30">
      {/* Collapsed Dynamic Island Capsule */}
      <div
        role="button"
        tabIndex={0}
        onClick={() => setExpanded((v) => !v)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setExpanded((v) => !v);
          }
        }}
        aria-expanded={expanded}
        title="点击展开灵动岛控制中心"
        className="nhp-island-pill inline-flex items-center gap-2 sm:gap-2.5 px-3 sm:px-3.5 py-1.5 rounded-full text-xs cursor-pointer select-none max-w-full"
      >
        {/* Clock */}
        <span className="font-bold tracking-tight tabular-nums text-[13px] text-white shrink-0">
          {clockText || '--:--'}
        </span>

        <span className="w-px h-3 bg-white/15 shrink-0" />

        {/* Weather Mini Pill */}
        <span
          className="inline-flex items-center gap-1 text-[12px] text-white/90 tabular-nums shrink-0"
          title={`${weather.city} · ${weatherMeta.label}`}
        >
          <span>{weatherMeta.emoji}</span>
          <span>{weather.temp}°</span>
        </span>

        {/* Pomodoro Live Countdown Pill */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            togglePomodoro();
          }}
          title={pomodoro.running ? '点击暂停番茄钟' : '点击开始专注'}
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold tabular-nums cursor-pointer transition-colors shrink-0"
          style={
            pomodoro.running
              ? { background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }
              : isTimerActive
                ? { background: 'rgba(255,255,255,0.16)', color: '#fff' }
                : { background: 'rgba(255,255,255,0.09)', color: 'rgba(255,255,255,0.85)' }
          }
        >
          {pomodoro.running ? (
            <span className="w-1.5 h-1.5 rounded-full bg-current animate-pulse" />
          ) : (
            <Play className="w-2.5 h-2.5 fill-current" />
          )}
          <span>{formatMMSS(pomodoro.secondsLeft)}</span>
        </button>

        {/* Audio Visualizer Bars */}
        {audioPlaying && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              toggleAudio();
            }}
            title="白噪音播放中，点击静音"
            className="inline-flex items-end gap-[2px] h-3.5 px-1 cursor-pointer shrink-0"
            style={{ color: 'var(--nhp-accent)' }}
          >
            <span className="nhp-eq-bar w-[2.5px] h-3 rounded-full bg-current" style={{ animationDelay: '0ms' }} />
            <span className="nhp-eq-bar w-[2.5px] h-3.5 rounded-full bg-current" style={{ animationDelay: '220ms' }} />
            <span className="nhp-eq-bar w-[2.5px] h-2.5 rounded-full bg-current" style={{ animationDelay: '440ms' }} />
          </button>
        )}

        {/* Hydration Quick Pill (hidden on tiny screens) */}
        <span className="hidden md:inline-flex items-center gap-1 text-[11px] text-sky-300 tabular-nums shrink-0">
          <Droplets className="w-3 h-3" />
          <span>{waterPct}%</span>
        </span>

        {/* Pinned AI Quota Pill (hidden on mobile or when Privacy Mode is on) */}
        {pinnedQuota && !privacyMode && (
          <span
            className="hidden lg:inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/10 text-[11px] text-emerald-300 tabular-nums max-w-[130px] truncate shrink-0"
            title={`AI 额度监控：${pinnedQuota.name}`}
          >
            <span className="truncate">{pinnedQuota.name.replace(/\s*API$/i, '')}</span>
            <span className="font-semibold">{formatQuotaShort(pinnedQuota)}</span>
          </span>
        )}

        {/* Privacy Mode Indicator */}
        {privacyMode && (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/25 text-amber-300 text-[11px] font-semibold shrink-0">
            <EyeOff className="w-3 h-3" />
            <span className="hidden sm:inline">演示保护</span>
          </span>
        )}

        {/* Pending Count badge if not showing quota */}
        {!privacyMode && pendingCount > 0 && !pinnedQuota && (
          <span className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded-full bg-white/10 text-[10px] text-white/80 tabular-nums shrink-0">
            {pendingCount} 待办
          </span>
        )}

        <span className="text-white/60 shrink-0">
          {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </span>
      </div>

      {/* Expanded Dynamic Island Control Panel */}
      {expanded && (
        <div className="nhp-island-pop nhp-island-pill absolute left-1/2 top-[calc(100%+10px)] w-[min(94vw,520px)] rounded-3xl p-4 text-white z-40">
          {/* Header: Date + Weather Sunrise/Sunset + Quick Launch */}
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/10">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-xs font-semibold text-white">{dateLabel}</span>
              <span className="text-[11px] text-white/65 truncate">
                {weather.city} {weatherMeta.emoji} {weather.temp}° {weatherMeta.label}
              </span>
            </div>
            <div className="flex items-center gap-2 text-[11px] text-white/65 shrink-0 tabular-nums">
              {weather.sunrise && (
                <span className="hidden sm:inline-flex items-center gap-0.5" title="今日日出">
                  <Sunrise className="w-3 h-3 text-amber-300" />
                  {weather.sunrise}
                </span>
              )}
              {weather.sunset && (
                <span className="hidden sm:inline-flex items-center gap-0.5" title="今日日落">
                  <Sunset className="w-3 h-3 text-orange-400" />
                  {weather.sunset}
                </span>
              )}
            </div>
          </div>

          {/* Row 1: Pomodoro & Sound Controller */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2.5 bg-white/[0.06] rounded-2xl p-3">
            <div className="flex items-center gap-3">
              <div className="text-2xl font-bold tabular-nums tracking-tight">
                {formatMMSS(pomodoro.secondsLeft)}
              </div>
              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => switchPomodoroPhase('focus')}
                    className="px-2 py-0.5 rounded-md text-[10px] font-semibold cursor-pointer"
                    style={
                      pomodoro.phase === 'focus'
                        ? { background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }
                        : { background: 'rgba(255,255,255,0.08)', color: 'rgba(255,255,255,0.7)' }
                    }
                  >
                    专注
                  </button>
                  <button
                    type="button"
                    onClick={() => switchPomodoroPhase('break')}
                    className="px-2 py-0.5 rounded-md text-[10px] font-semibold cursor-pointer"
                    style={
                      pomodoro.phase === 'break'
                        ? { background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }
                        : { background: 'rgba(255,255,255,0.08)', color: 'rgba(255,255,255,0.7)' }
                    }
                  >
                    休息
                  </button>
                </div>
                <span className="text-[10px] text-white/55">
                  今日已完成 {state.data.sound.completedSessionsToday} 个番茄
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={togglePomodoro}
                className="px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                style={{ background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }}
              >
                {pomodoro.running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                {pomodoro.running ? '暂停' : '开始'}
              </button>
              <button
                type="button"
                onClick={resetPomodoro}
                title="重置倒计时"
                className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/15 inline-flex items-center justify-center cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={toggleAudio}
                title={audioPlaying ? '关闭白噪音' : '播放白噪音'}
                className="w-8 h-8 rounded-xl inline-flex items-center justify-center cursor-pointer"
                style={
                  audioPlaying
                    ? { background: 'var(--nhp-accent-soft)', color: 'var(--nhp-accent)' }
                    : { background: 'rgba(255,255,255,0.1)', color: 'rgba(255,255,255,0.8)' }
                }
              >
                {audioPlaying ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  setExpanded(false);
                  setZenMode(true);
                }}
                title="进入沉浸专注"
                className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/15 inline-flex items-center justify-center cursor-pointer"
              >
                <Focus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Row 2: 3 Quick Glance Tiles */}
          <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-3 gap-2">
            {/* Hydration Quick Add */}
            <div className="bg-white/[0.06] rounded-2xl p-2.5 flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-sky-300 font-semibold inline-flex items-center gap-1">
                  <Droplets className="w-3.5 h-3.5" /> 饮水
                </span>
                <span className="tabular-nums text-white/75">{waterPct}%</span>
              </div>
              <div className="text-xs font-semibold tabular-nums">
                {todayWater} <span className="text-[10px] font-normal text-white/55">/ {waterGoal} ml</span>
              </div>
              <button
                type="button"
                onClick={() => quickAddWater(250)}
                className="w-full py-1 rounded-lg bg-sky-500/25 hover:bg-sky-500/35 text-sky-200 text-[11px] font-semibold cursor-pointer"
              >
                + 喝一杯 250ml
              </button>
            </div>

            {/* Next Todo */}
            <div className="bg-white/[0.06] rounded-2xl p-2.5 flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-amber-300 font-semibold">下一条待办</span>
                <span className="text-white/50 tabular-nums">{pendingCount} 项</span>
              </div>
              {privacyMode ? (
                <div className="text-[11px] text-white/50 flex items-center gap-1 py-1">
                  <EyeOff className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  演示保护已隐藏
                </div>
              ) : nextTodo ? (
                <>
                  <div className="text-xs text-white/90 line-clamp-2 leading-snug">
                    {nextTodo.text}
                  </div>
                  <button
                    type="button"
                    onClick={handleCompleteNextTodo}
                    className="w-full py-1 rounded-lg bg-white/10 hover:bg-emerald-500/30 text-[11px] text-white/90 font-medium inline-flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Check className="w-3 h-3" /> 标记完成
                  </button>
                </>
              ) : (
                <div className="text-[11px] text-emerald-300 py-1">今日待办已全部清零 ✨</div>
              )}
            </div>

            {/* Quick Snippet Copy */}
            <div className="bg-white/[0.06] rounded-2xl p-2.5 flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-violet-300 font-semibold">快捷暂存</span>
                <span className="text-white/50 tabular-nums">{(state.data.snippets || []).length} 条</span>
              </div>
              {privacyMode ? (
                <div className="text-[11px] text-white/50 flex items-center gap-1 py-1">
                  <EyeOff className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  演示保护已隐藏
                </div>
              ) : topSnippet ? (
                <>
                  <div className="text-[11px] text-white/85 line-clamp-2 leading-snug font-mono">
                    {topSnippet.content}
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopySnippet()}
                    className="w-full py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] text-white/90 font-medium inline-flex items-center justify-center gap-1 cursor-pointer"
                  >
                    {copiedId === topSnippet.id ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-300" /> 已复制
                      </>
                    ) : (
                      <>
                        <ClipboardCopy className="w-3 h-3" /> 一键复制
                      </>
                    )}
                  </button>
                </>
              ) : (
                <div className="text-[11px] text-white/50 py-1">暂无暂存文本</div>
              )}
            </div>
          </div>

          {/* Footer Action Pills */}
          <div className="mt-3 pt-2.5 border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={togglePrivacyMode}
              className="px-2.5 py-1.5 rounded-xl text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              style={
                privacyMode
                  ? { background: 'rgba(245, 158, 11, 0.25)', color: '#fcd34d' }
                  : { background: 'rgba(255, 255, 255, 0.08)', color: 'rgba(255, 255, 255, 0.85)' }
              }
            >
              {privacyMode ? <Shield className="w-3.5 h-3.5" /> : <ShieldOff className="w-3.5 h-3.5" />}
              {privacyMode ? '关闭演示保护 (Alt+P)' : '开启演示保护 (Alt+P)'}
            </button>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setExpanded(false);
                  void floatIslandInPiP();
                }}
                className="px-3 py-1.5 rounded-xl text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                style={{ background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }}
              >
                <Pin className="w-3.5 h-3.5" />
                桌面置顶灵动岛
              </button>
              <button
                type="button"
                onClick={() => {
                  setExpanded(false);
                  openMiniIslandWindow();
                }}
                title="以独立无边框挂件窗打开灵动岛"
                className="px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-[11px] text-white/85 cursor-pointer"
              >
                独立窗口
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
