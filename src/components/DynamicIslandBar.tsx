import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardCopy,
  Droplets,
  Eye,
  EyeOff,
  Focus,
  Pause,
  Pin,
  Play,
  Plus,
  RotateCcw,
  Settings2,
  Shield,
  ShieldOff,
  Sparkles,
  Sunrise,
  Sunset,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  computeIslandSnapshot,
  DEFAULT_ISLAND_CONFIG,
  resolveMountedIslandCards,
} from '../services/islandMetrics';
import { useApp } from '../store/AppContext';
import type { CardType } from '../types';
import { renderCardContent } from './cards/CardRegistry';
import { IslandPillsRow } from './IslandPillsRow';
import { IslandEditorModal } from './modals/IslandEditorModal';

const SENSITIVE_CARD_TYPES = new Set<CardType>([
  'daily-agenda',
  'follow-ups',
  'notes',
  'subscriptions',
  'snippets',
  'ai-quota',
  'text-sanitizer',
]);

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
  const [editorOpen, setEditorOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<string>('overview');
  const [tempRevealCard, setTempRevealCard] = useState(false);
  const [clockText, setClockText] = useState('');
  const [dateLabel, setDateLabel] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [customWaterOpen, setCustomWaterOpen] = useState(false);
  const [customWaterMl, setCustomWaterMl] = useState('');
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
    setTempRevealCard(false);
  }, [activeTab, privacyMode]);

  useEffect(() => {
    if (!expanded || editorOpen) return;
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
  }, [expanded, editorOpen]);

  const islandConfig = state.data.island || DEFAULT_ISLAND_CONFIG;
  const snapshot = useMemo(() => computeIslandSnapshot(state, todayIso), [state, todayIso]);
  const mountedCards = useMemo(() => resolveMountedIslandCards(state), [state]);

  // Reset activeTab to overview if the mounted card was removed
  const activeMountedCard = useMemo(
    () => mountedCards.find((c) => c.id === activeTab) || null,
    [mountedCards, activeTab]
  );

  const nextTodo = useMemo(() => {
    const pending = state.data.agenda.filter((a) => !a.done);
    return (
      pending.find((a) => a.alarmEnabled && a.dueDate && a.remindTime) ||
      pending.find((a) => a.period !== 'backlog') ||
      pending[0] ||
      null
    );
  }, [state.data.agenda]);

  const topSnippet = useMemo(() => {
    const list = state.data.snippets || [];
    return list.find((s) => s.pinned) || list[0] || null;
  }, [state.data.snippets]);

  const weather = state.data.weather;

  const handleCopySnippet = async () => {
    if (!topSnippet || privacyMode) return;
    try {
      await navigator.clipboard.writeText(topSnippet.content);
      setCopiedId(topSnippet.id);
      window.setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // ignore
    }
  };

  const handleCompleteNextTodo = () => {
    if (!nextTodo) return;
    updateData('agenda', (prev) =>
      prev.map((a) => (a.id === nextTodo.id ? { ...a, done: true } : a))
    );
  };

  const renderedActiveCard = useMemo(() => {
    if (!activeMountedCard) return null;
    return renderCardContent(activeMountedCard);
  }, [activeMountedCard]);

  const isCardMasked = Boolean(
    activeMountedCard &&
      privacyMode &&
      SENSITIVE_CARD_TYPES.has(activeMountedCard.type) &&
      !tempRevealCard
  );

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
        title="点击展开灵动岛控制中心（支持自定义微件与挂载任意卡片）"
        className="nhp-island-pill inline-flex items-center gap-2 px-3 sm:px-3.5 py-1.5 rounded-full text-xs cursor-pointer select-none max-w-full"
      >
        <IslandPillsRow
          pills={islandConfig.pills}
          clockText={clockText}
          snapshot={snapshot}
          pomodoro={pomodoro}
          audioPlaying={audioPlaying}
          privacyMode={privacyMode}
          onTogglePomodoro={togglePomodoro}
          onToggleAudio={toggleAudio}
        />

        <span className="text-white/55 shrink-0 ml-0.5">
          {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </span>
      </div>

      {/* Expanded Dynamic Island Control Panel */}
      {expanded && (
        <div className="nhp-island-pop nhp-island-pill absolute left-1/2 top-[calc(100%+10px)] w-[min(95vw,580px)] rounded-3xl p-4 text-white z-40 flex flex-col gap-3">
          {/* Header: Date + Weather Sunrise/Sunset + Customize Gear */}
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-white/10">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-xs font-semibold text-white shrink-0">{dateLabel}</span>
              <span className="text-[11px] text-white/65 truncate">
                {weather.city} {snapshot.weatherEmoji} {weather.temp}° {snapshot.weatherLabel}
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0 tabular-nums">
              {weather.sunrise && (
                <span className="hidden sm:inline-flex items-center gap-0.5 text-[11px] text-white/65" title="今日日出">
                  <Sunrise className="w-3 h-3 text-amber-300" />
                  {weather.sunrise}
                </span>
              )}
              {weather.sunset && (
                <span className="hidden sm:inline-flex items-center gap-0.5 text-[11px] text-white/65" title="今日日落">
                  <Sunset className="w-3 h-3 text-orange-400" />
                  {weather.sunset}
                </span>
              )}
              <button
                type="button"
                onClick={() => setEditorOpen(true)}
                title="自定义灵动岛胶囊微件与挂载卡片"
                className="px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-medium text-white inline-flex items-center gap-1 cursor-pointer"
              >
                <Settings2 className="w-3 h-3 text-amber-300" />
                <span>编辑</span>
              </button>
            </div>
          </div>

          {/* Dynamic Tabs: Overview + User-Mounted Cards */}
          <div className="flex items-center gap-1 overflow-x-auto nhp-scroll pb-0.5">
            <button
              type="button"
              onClick={() => setActiveTab('overview')}
              className="px-2.5 py-1 rounded-xl text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer shrink-0 transition-colors"
              style={
                !activeMountedCard
                  ? { background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }
                  : { background: 'rgba(255,255,255,0.08)', color: 'rgba(255,255,255,0.78)' }
              }
            >
              <Sparkles className="w-3 h-3" /> 总览
            </button>

            {mountedCards.map((card) => {
              const info = renderCardContent(card);
              const active = activeMountedCard?.id === card.id;
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => setActiveTab(card.id)}
                  className="px-2.5 py-1 rounded-xl text-[11px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer shrink-0 transition-colors"
                  style={
                    active
                      ? { background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }
                      : { background: 'rgba(255,255,255,0.08)', color: 'rgba(255,255,255,0.78)' }
                  }
                >
                  <span className="scale-90">{info.icon}</span>
                  <span className="max-w-[96px] truncate">{card.title || info.title}</span>
                </button>
              );
            })}
          </div>

          {/* Body: Overview OR Real Mounted Card */}
          {!activeMountedCard ? (
            <div className="space-y-2.5">
              {/* Focus & Sound Controller */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 bg-white/[0.06] rounded-2xl p-3">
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

              {/* Hydration Strip with Selectable Amounts (+150/250/350/500ml & Custom) */}
              <div className="bg-white/[0.06] rounded-2xl p-2.5 space-y-2">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-sky-300 font-semibold inline-flex items-center gap-1">
                    <Droplets className="w-3.5 h-3.5" /> 今日饮水
                  </span>
                  <span className="tabular-nums text-white/85 font-semibold">
                    {snapshot.waterMl}
                    <span className="text-[10px] font-normal text-white/55">
                      {' '}
                      / {snapshot.waterGoal} ml ({snapshot.waterPct}%)
                    </span>
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  {[150, 250, 350, 500].map((ml) => (
                    <button
                      key={ml}
                      type="button"
                      onClick={() => quickAddWater(ml)}
                      className="flex-1 py-1 rounded-lg bg-sky-500/20 hover:bg-sky-500/35 text-sky-200 text-[11px] font-semibold tabular-nums cursor-pointer"
                    >
                      +{ml}ml
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setCustomWaterOpen((v) => !v)}
                    className="px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] text-white/85 cursor-pointer shrink-0"
                  >
                    自定义
                  </button>
                </div>
                {customWaterOpen && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const v = Number(customWaterMl);
                      if (v > 0) {
                        quickAddWater(v);
                        setCustomWaterMl('');
                        setCustomWaterOpen(false);
                      }
                    }}
                    className="flex items-center gap-1.5"
                  >
                    <input
                      autoFocus
                      type="number"
                      min={10}
                      max={2000}
                      value={customWaterMl}
                      onChange={(e) => setCustomWaterMl(e.target.value)}
                      placeholder="输入毫升数（如 600）…"
                      className="flex-1 min-w-0 px-2.5 py-1 rounded-lg bg-black/30 border border-sky-400/40 text-xs text-white tabular-nums outline-none"
                    />
                    <button
                      type="submit"
                      disabled={!customWaterMl}
                      className="px-2.5 py-1 rounded-lg bg-sky-500 text-slate-950 text-[11px] font-semibold inline-flex items-center gap-0.5 cursor-pointer disabled:opacity-40"
                    >
                      <Plus className="w-3 h-3" /> 记录
                    </button>
                  </form>
                )}
              </div>

              {/* Quick Glance Tiles: Protein + Todo + Snippet */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div className="bg-white/[0.06] rounded-2xl p-2.5 flex flex-col justify-between gap-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-emerald-300 font-semibold">🥩 蛋白</span>
                    <span className="tabular-nums text-white/70">{snapshot.proteinPct}%</span>
                  </div>
                  <div className="text-xs font-semibold tabular-nums">
                    {snapshot.proteinG}g
                    <span className="text-[10px] font-normal text-white/50">/{snapshot.proteinGoal}g</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-emerald-400 transition-all"
                      style={{ width: `${snapshot.proteinPct}%` }}
                    />
                  </div>
                </div>

                <div className="bg-white/[0.06] rounded-2xl p-2.5 flex flex-col justify-between gap-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-amber-300 font-semibold">待办</span>
                    <span className="text-white/50 tabular-nums">{snapshot.pendingTodos}项</span>
                  </div>
                  {privacyMode ? (
                    <div className="text-[10px] text-white/50 flex items-center gap-1 py-1">
                      <EyeOff className="w-3 h-3 text-amber-300 shrink-0" /> 已隐藏
                    </div>
                  ) : nextTodo ? (
                    <>
                      <div className="text-[11px] text-white/90 line-clamp-2 leading-snug">
                        {nextTodo.text}
                      </div>
                      <button
                        type="button"
                        onClick={handleCompleteNextTodo}
                        className="w-full py-1 rounded-lg bg-white/10 hover:bg-emerald-500/30 text-[10px] text-white/90 font-medium inline-flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Check className="w-3 h-3" /> 完成
                      </button>
                    </>
                  ) : (
                    <div className="text-[11px] text-emerald-300">已清零 ✨</div>
                  )}
                </div>

                <div className="bg-white/[0.06] rounded-2xl p-2.5 flex flex-col justify-between gap-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-violet-300 font-semibold">暂存条</span>
                    <span className="text-white/50 tabular-nums">{(state.data.snippets || []).length}</span>
                  </div>
                  {privacyMode ? (
                    <div className="text-[10px] text-white/50 flex items-center gap-1 py-1">
                      <EyeOff className="w-3 h-3 text-amber-300 shrink-0" /> 已隐藏
                    </div>
                  ) : topSnippet ? (
                    <>
                      <div className="text-[10px] text-white/85 line-clamp-2 leading-snug font-mono">
                        {topSnippet.content}
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleCopySnippet()}
                        className="w-full py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[10px] text-white/90 font-medium inline-flex items-center justify-center gap-1 cursor-pointer"
                      >
                        {copiedId === topSnippet.id ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-300" /> 已复制
                          </>
                        ) : (
                          <>
                            <ClipboardCopy className="w-3 h-3" /> 复制
                          </>
                        )}
                      </button>
                    </>
                  ) : (
                    <div className="text-[10px] text-white/50">暂无片段</div>
                  )}
                </div>
              </div>
            </div>
          ) : (
            /* Live Mounted Card Container — True Scrollable Viewport */
            <div className="relative nhp-surface rounded-2xl p-3.5 text-[var(--nhp-text)] max-h-[min(64vh,440px)] overflow-y-auto overscroll-contain nhp-scroll">
              <div className={isCardMasked ? 'nhp-privacy-blur' : ''}>
                {renderedActiveCard?.body}
              </div>
              {isCardMasked && (
                <div className="absolute inset-0 z-10 flex flex-col items-center justify-center rounded-2xl bg-[var(--nhp-card)]/40 backdrop-blur-[2px] p-4 text-center">
                  <div className="nhp-surface rounded-2xl px-3.5 py-2.5 flex flex-col items-center gap-1.5">
                    <Shield className="w-4 h-4 text-[var(--nhp-accent)]" />
                    <div className="text-xs font-semibold text-[var(--nhp-text)]">演示保护中</div>
                    <button
                      type="button"
                      onClick={() => setTempRevealCard(true)}
                      className="px-2.5 py-1 rounded-lg nhp-tile text-[11px] font-medium text-[var(--nhp-text)] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Eye className="w-3 h-3" /> 临时查看
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Footer Action Pills */}
          <div className="pt-2 border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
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
              {privacyMode ? '关闭演示保护' : '演示保护 (Alt+P)'}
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
                独立窗
              </button>
            </div>
          </div>
        </div>
      )}

      <IslandEditorModal open={editorOpen} onClose={() => setEditorOpen(false)} />
    </div>
  );
};
