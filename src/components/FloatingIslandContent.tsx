import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardCopy,
  Cloud,
  CloudOff,
  Crosshair,
  Droplets,
  ExternalLink,
  Eye,
  EyeOff,
  GripHorizontal,
  Loader2,
  LogIn,
  LogOut,
  Pause,
  Play,
  Power,
  RefreshCw,
  RotateCcw,
  Settings2,
  Shield,
  ShieldOff,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { loginAccount } from '../services/authService';
import {
  computeIslandSnapshot,
  DEFAULT_ISLAND_CONFIG,
  resolveMountedIslandCards,
} from '../services/islandMetrics';
import { DEFAULT_CLOUD_ORIGIN } from '../services/shareService';
import {
  isTauriDesktop,
  tauriCenterIslandTop,
  tauriGetAutostart,
  tauriHideIsland,
  tauriOpenExternal,
  tauriSaveIslandPosition,
  tauriSetAutostart,
  tauriSetIslandExpanded,
  tauriStartDragging,
} from '../services/tauriBridge';
import { useApp } from '../store/AppContext';
import type { CardType } from '../types';
import { renderCardContent } from './cards/CardRegistry';
import { IslandEditorPanel } from './IslandEditorPanel';
import { IslandPillsRow } from './IslandPillsRow';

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

interface FloatingIslandContentProps {
  expanded: boolean;
  onToggleExpand: () => void;
  onClose?: () => void;
  desktopMode?: boolean;
}

export const FloatingIslandContent: React.FC<FloatingIslandContentProps> = ({
  expanded,
  onToggleExpand,
  onClose,
  desktopMode = false,
}) => {
  const {
    state,
    todayIso,
    authSession,
    setAuthSession,
    syncStatus,
    syncNow,
    privacyMode,
    togglePrivacyMode,
    pomodoro,
    togglePomodoro,
    resetPomodoro,
    switchPomodoroPhase,
    audioPlaying,
    toggleAudio,
    quickAddWater,
    updateData,
  } = useApp();

  const isDesktop = desktopMode || isTauriDesktop();
  const [activeTab, setActiveTab] = useState<string>('overview');
  const [panelMode, setPanelMode] = useState<'cards' | 'editor' | 'account'>('cards');
  const [tempRevealCard, setTempRevealCard] = useState(false);
  const [clockText, setClockText] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [autostart, setAutostart] = useState(false);

  // Inline Cloud Account Login form (for Tauri 4-device sync)
  const [loginUser, setLoginUser] = useState('');
  const [loginPass, setLoginPass] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginErr, setLoginErr] = useState('');

  useEffect(() => {
    const tick = () => {
      const d = new Date();
      setClockText(
        `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
      );
    };
    tick();
    const id = window.setInterval(tick, 10000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    setTempRevealCard(false);
  }, [activeTab, privacyMode]);

  useEffect(() => {
    if (!isDesktop) return;
    void tauriGetAutostart().then(setAutostart);
  }, [isDesktop]);

  // Keep native Tauri window height synced with expanded state
  useEffect(() => {
    if (!isDesktop) return;
    void tauriSetIslandExpanded(expanded, expanded ? 600 : 580, expanded ? 560 : 66);
  }, [isDesktop, expanded]);

  const islandConfig = state.data.island || DEFAULT_ISLAND_CONFIG;
  const snapshot = useMemo(() => computeIslandSnapshot(state, todayIso), [state, todayIso]);
  const mountedCards = useMemo(() => resolveMountedIslandCards(state), [state]);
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

  const handleStartDrag = (e: React.MouseEvent) => {
    if (!isDesktop) return;
    if ((e.target as HTMLElement).closest('button, input, a, select, textarea')) return;
    void tauriStartDragging().then(() => {
      window.setTimeout(() => void tauriSaveIslandPosition(), 350);
    });
  };

  const handleOpenEditor = () => {
    setPanelMode((prev) => (prev === 'editor' ? 'cards' : 'editor'));
    if (!expanded) onToggleExpand();
  };

  const handleOpenAccount = () => {
    setPanelMode((prev) => (prev === 'account' ? 'cards' : 'account'));
    if (!expanded) onToggleExpand();
  };

  const handleDesktopLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loginUser.trim() || !loginPass) return;
    setLoginBusy(true);
    setLoginErr('');
    try {
      const session = await loginAccount({
        username: loginUser.trim(),
        password: loginPass,
        endpoint: DEFAULT_CLOUD_ORIGIN || 'https://newhomepage-desk.pages.dev',
      });
      await setAuthSession(session, 'pull');
      setLoginPass('');
      setPanelMode('cards');
    } catch (err) {
      setLoginErr(err instanceof Error ? err.message : '登录失败');
    } finally {
      setLoginBusy(false);
    }
  };

  const handleToggleAutostart = async () => {
    const next = await tauriSetAutostart(!autostart);
    setAutostart(next);
  };

  const handleCopySnippet = async () => {
    if (!topSnippet || privacyMode) return;
    try {
      await navigator.clipboard.writeText(topSnippet.content);
      setCopiedId(topSnippet.id);
      window.setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // ignore
    }
  };

  const handleCloseAction = () => {
    if (isDesktop) {
      void tauriHideIsland();
    } else {
      onClose?.();
    }
  };

  return (
    <div
      className={`min-h-screen w-full text-white flex flex-col items-center select-none ${
        isDesktop ? 'bg-transparent p-1.5' : 'bg-[#0c0d11] p-2.5'
      }`}
    >
      {/* Frameless Rounded Dynamic Island Capsule Bar */}
      <div
        onMouseDown={handleStartDrag}
        className="nhp-island-pill w-full rounded-full px-3 py-2 flex items-center justify-between gap-2"
        style={isDesktop ? { cursor: 'grab' } : undefined}
      >
        <div className="flex items-center gap-1.5 min-w-0 flex-1">
          {isDesktop && (
            <span
              className="text-white/35 hover:text-white/75 shrink-0 cursor-grab active:cursor-grabbing"
              title="按住拖动灵动岛位置"
            >
              <GripHorizontal className="w-3.5 h-3.5" />
            </span>
          )}
          <IslandPillsRow
            pills={islandConfig.pills}
            clockText={clockText}
            snapshot={snapshot}
            pomodoro={pomodoro}
            audioPlaying={audioPlaying}
            privacyMode={privacyMode}
            onTogglePomodoro={togglePomodoro}
            onToggleAudio={toggleAudio}
            compact
          />
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={handleOpenEditor}
            title="自定义灵动岛微件与挂载卡片"
            className="w-6 h-6 rounded-full inline-flex items-center justify-center cursor-pointer"
            style={
              panelMode === 'editor' && expanded
                ? { background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }
                : { background: 'rgba(255,255,255,0.09)', color: 'rgba(255,255,255,0.78)' }
            }
          >
            <Settings2 className="w-3 h-3" />
          </button>

          {isDesktop && (
            <button
              type="button"
              onClick={handleOpenAccount}
              title={
                authSession
                  ? `四端同步在线：${authSession.user.displayName}`
                  : '登录账号以开启四端云同步'
              }
              className="w-6 h-6 rounded-full inline-flex items-center justify-center cursor-pointer"
              style={
                panelMode === 'account' && expanded
                  ? { background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }
                  : authSession
                    ? { background: 'rgba(34, 197, 94, 0.2)', color: '#86efac' }
                    : { background: 'rgba(255,255,255,0.09)', color: 'rgba(255,255,255,0.72)' }
              }
            >
              {syncStatus.state === 'syncing' ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : authSession ? (
                <Cloud className="w-3 h-3" />
              ) : (
                <CloudOff className="w-3 h-3" />
              )}
            </button>
          )}

          <button
            type="button"
            onClick={togglePrivacyMode}
            title={privacyMode ? '关闭演示保护' : '开启演示保护'}
            className="w-6 h-6 rounded-full inline-flex items-center justify-center cursor-pointer"
            style={
              privacyMode
                ? { background: 'rgba(245, 158, 11, 0.25)', color: '#fcd34d' }
                : { background: 'rgba(255,255,255,0.08)', color: 'rgba(255,255,255,0.68)' }
            }
          >
            {privacyMode ? <Shield className="w-3 h-3" /> : <ShieldOff className="w-3 h-3" />}
          </button>

          <button
            type="button"
            onClick={() => {
              if (expanded) setPanelMode('cards');
              onToggleExpand();
            }}
            title={expanded ? '收起成极简灵动岛' : '展开灵动岛快捷面板'}
            className="w-6 h-6 rounded-full bg-white/12 hover:bg-white/22 inline-flex items-center justify-center text-white cursor-pointer"
          >
            {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>

          {(onClose || isDesktop) && (
            <button
              type="button"
              onClick={handleCloseAction}
              title={isDesktop ? '隐藏到系统托盘 (Ctrl+Shift+Space 呼出)' : '收回灵动岛'}
              className="w-6 h-6 rounded-full bg-white/10 hover:bg-red-500/35 inline-flex items-center justify-center text-white/75 cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {/* Expanded Dynamic Island Tray */}
      {expanded && (
        <div className="mt-2 w-full flex-1 min-h-0 nhp-island-pill rounded-3xl p-3.5 flex flex-col gap-2.5 overflow-hidden">
          {panelMode === 'editor' ? (
            <IslandEditorPanel darkSurface onDone={() => setPanelMode('cards')} />
          ) : panelMode === 'account' ? (
            <div className="flex flex-col h-full justify-between gap-3 text-xs">
              <div className="space-y-3 overflow-y-auto nhp-scroll pr-0.5">
                <div className="flex items-center justify-between">
                  <div className="font-bold text-sm flex items-center gap-1.5">
                    <Cloud className="w-4 h-4 text-emerald-300" />
                    四端账号云同步 & 桌面设置
                  </div>
                  <button
                    type="button"
                    onClick={() => setPanelMode('cards')}
                    className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] cursor-pointer"
                  >
                    返回卡片
                  </button>
                </div>

                {authSession ? (
                  <div className="bg-white/[0.07] rounded-2xl p-3 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="font-semibold text-white">
                          {authSession.user.displayName} (@{authSession.user.username})
                        </div>
                        <div className="text-[11px] text-white/60 mt-0.5">
                          {syncStatus.message || '四端实时云同步已连接'}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void syncNow(false)}
                        className="px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-[11px] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <RefreshCw
                          className={`w-3 h-3 ${syncStatus.state === 'syncing' ? 'animate-spin' : ''}`}
                        />
                        立即同步
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => void setAuthSession(null, 'none')}
                      className="text-[11px] text-red-300 hover:text-red-200 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <LogOut className="w-3 h-3" /> 退出当前账号
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleDesktopLogin} className="bg-white/[0.07] rounded-2xl p-3 space-y-2">
                    <div className="text-[11px] text-white/75">
                      登录你的 newHomePage 云账号，自动与 Chrome 扩展、iPhone、iPad 实时同步卡片与灵动岛配置：
                    </div>
                    <input
                      type="text"
                      required
                      value={loginUser}
                      onChange={(e) => setLoginUser(e.target.value)}
                      placeholder="账号 / 用户名"
                      className="w-full px-3 py-2 rounded-xl bg-black/30 border border-white/15 text-xs text-white placeholder:text-white/40 outline-none"
                    />
                    <input
                      type="password"
                      required
                      value={loginPass}
                      onChange={(e) => setLoginPass(e.target.value)}
                      placeholder="密码"
                      className="w-full px-3 py-2 rounded-xl bg-black/30 border border-white/15 text-xs text-white placeholder:text-white/40 outline-none"
                    />
                    {loginErr && <div className="text-[11px] text-red-300">{loginErr}</div>}
                    <button
                      type="submit"
                      disabled={loginBusy}
                      className="w-full py-2 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                      style={{ background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }}
                    >
                      {loginBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <LogIn className="w-3.5 h-3.5" />}
                      登录并拉取云端数据
                    </button>
                  </form>
                )}

                {isDesktop && (
                  <div className="bg-white/[0.07] rounded-2xl p-3 space-y-2">
                    <div className="text-[11px] font-semibold text-white/80">Windows 桌面灵动岛控制</div>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => void tauriCenterIslandTop()}
                        className="py-2 px-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-[11px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Crosshair className="w-3.5 h-3.5 text-amber-300" />
                        居中贴顶归位
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleToggleAutostart()}
                        className="py-2 px-2.5 rounded-xl text-[11px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        style={
                          autostart
                            ? { background: 'rgba(34, 197, 94, 0.22)', color: '#86efac' }
                            : { background: 'rgba(255,255,255,0.1)', color: 'rgba(255,255,255,0.85)' }
                        }
                      >
                        <Power className="w-3.5 h-3.5" />
                        开机自启：{autostart ? '已开启' : '未开启'}
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        void tauriOpenExternal(
                          DEFAULT_CLOUD_ORIGIN || 'https://newhomepage-desk.pages.dev'
                        )
                      }
                      className="w-full py-2 px-3 rounded-xl bg-white/10 hover:bg-white/20 text-[11px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <ExternalLink className="w-3.5 h-3.5 text-sky-300" />
                      在浏览器打开完整 newHomePage 网页版
                    </button>
                    <div className="text-[10px] text-white/50 text-center">
                      全局呼出 / 隐藏快捷键：Ctrl + Shift + Space · 右键托盘图标可随时退出
                    </div>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <>
              {/* Dynamic Card Tabs */}
              <div className="flex items-center gap-1 overflow-x-auto nhp-scroll pb-0.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setActiveTab('overview')}
                  className="px-2.5 py-1 rounded-xl text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer shrink-0"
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
                      className="px-2.5 py-1 rounded-xl text-[11px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer shrink-0"
                      style={
                        active
                          ? { background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }
                          : { background: 'rgba(255,255,255,0.08)', color: 'rgba(255,255,255,0.78)' }
                      }
                    >
                      <span className="scale-90">{info.icon}</span>
                      <span className="max-w-[90px] truncate">{card.title || info.title}</span>
                    </button>
                  );
                })}
              </div>

              {/* Tab Body: Overview OR Live Mounted Card */}
              {!activeMountedCard ? (
                <div className="flex-1 min-h-0 overflow-y-auto nhp-scroll space-y-2.5 pr-0.5">
                  {/* Pomodoro & Sound Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-2 bg-white/[0.06] rounded-2xl p-3">
                    <div className="flex items-center gap-2.5">
                      <span className="text-2xl font-bold tabular-nums">
                        {formatMMSS(pomodoro.secondsLeft)}
                      </span>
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
                          今日 {state.data.sound.completedSessionsToday} 个番茄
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
                        className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/15 inline-flex items-center justify-center cursor-pointer"
                        title="重置"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={toggleAudio}
                        className="w-8 h-8 rounded-xl inline-flex items-center justify-center cursor-pointer"
                        style={
                          audioPlaying
                            ? { background: 'var(--nhp-accent-soft)', color: 'var(--nhp-accent)' }
                            : { background: 'rgba(255,255,255,0.1)', color: 'rgba(255,255,255,0.8)' }
                        }
                        title="白噪音"
                      >
                        {audioPlaying ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>

                  {/* Quick Glance 2x2 Grid */}
                  <div className="grid grid-cols-2 gap-2">
                    <div className="bg-white/[0.06] rounded-2xl p-2.5 flex flex-col justify-between gap-1.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-sky-300 font-semibold inline-flex items-center gap-1">
                          <Droplets className="w-3.5 h-3.5" /> 今日饮水
                        </span>
                        <span className="tabular-nums text-white/75">{snapshot.waterPct}%</span>
                      </div>
                      <div className="text-xs font-semibold tabular-nums">
                        {snapshot.waterMl} / {snapshot.waterGoal} ml
                      </div>
                      <button
                        type="button"
                        onClick={() => quickAddWater(250)}
                        className="w-full py-1.5 rounded-lg bg-sky-500/25 hover:bg-sky-500/35 text-sky-200 text-[11px] font-semibold cursor-pointer"
                      >
                        + 喝一杯 250ml
                      </button>
                    </div>

                    <div className="bg-white/[0.06] rounded-2xl p-2.5 flex flex-col justify-between gap-1.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-emerald-300 font-semibold">🥩 蛋白质进度</span>
                        <span className="tabular-nums text-white/75">{snapshot.proteinPct}%</span>
                      </div>
                      <div className="text-xs font-semibold tabular-nums">
                        {snapshot.proteinG}g / {snapshot.proteinGoal}g
                      </div>
                      <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-emerald-400 transition-all"
                          style={{ width: `${snapshot.proteinPct}%` }}
                        />
                      </div>
                    </div>

                    <div className="bg-white/[0.06] rounded-2xl p-2.5 flex flex-col justify-between gap-1.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-amber-300 font-semibold">下一条待办</span>
                        <span className="text-white/50 tabular-nums">{snapshot.pendingTodos} 项</span>
                      </div>
                      {privacyMode ? (
                        <div className="text-[11px] text-white/50 flex items-center gap-1 py-1">
                          <EyeOff className="w-3.5 h-3.5 text-amber-300 shrink-0" /> 演示保护已隐藏
                        </div>
                      ) : nextTodo ? (
                        <>
                          <div className="text-xs text-white/90 line-clamp-2 leading-snug">
                            {nextTodo.text}
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              updateData('agenda', (prev) =>
                                prev.map((a) => (a.id === nextTodo.id ? { ...a, done: true } : a))
                              )
                            }
                            className="w-full py-1 rounded-lg bg-white/10 hover:bg-emerald-500/30 text-[11px] inline-flex items-center justify-center gap-1 cursor-pointer"
                          >
                            <Check className="w-3 h-3" /> 标记完成
                          </button>
                        </>
                      ) : (
                        <div className="text-xs text-emerald-300">全部完成 ✨</div>
                      )}
                    </div>

                    <div className="bg-white/[0.06] rounded-2xl p-2.5 flex flex-col justify-between gap-1.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-violet-300 font-semibold">快捷暂存</span>
                        <span className="text-white/50 tabular-nums">{(state.data.snippets || []).length} 条</span>
                      </div>
                      {privacyMode ? (
                        <div className="text-[11px] text-white/50 flex items-center gap-1 py-1">
                          <EyeOff className="w-3.5 h-3.5 text-amber-300 shrink-0" /> 演示保护已隐藏
                        </div>
                      ) : topSnippet ? (
                        <>
                          <div className="text-[11px] text-white/85 line-clamp-2 leading-snug font-mono">
                            {topSnippet.content}
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleCopySnippet()}
                            className="w-full py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] inline-flex items-center justify-center gap-1 cursor-pointer"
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
                        <div className="text-[11px] text-white/50">暂无片段</div>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                /* Real Mounted Card Panel */
                <div className="relative flex-1 min-h-0 nhp-surface rounded-2xl p-3.5 text-[var(--nhp-text)] overflow-y-auto nhp-scroll flex flex-col">
                  <div
                    className={`flex-1 min-h-0 flex flex-col ${isCardMasked ? 'nhp-privacy-blur' : ''}`}
                  >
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
            </>
          )}
        </div>
      )}
    </div>
  );
};
