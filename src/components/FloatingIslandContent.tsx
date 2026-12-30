import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardCopy,
  Cpu,
  Droplets,
  EyeOff,
  Pause,
  Play,
  Plus,
  Shield,
  ShieldOff,
  Sunrise,
  Sunset,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { calculateNutritionTargets } from '../services/nutritionService';
import { getWeatherMeta } from '../services/weatherUtils';
import { useApp } from '../store/AppContext';

type IslandTab = 'todo' | 'snippets' | 'weather' | 'ai';

function formatMMSS(totalSec: number): string {
  const m = Math.floor(Math.max(0, totalSec) / 60);
  const s = Math.max(0, totalSec) % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

interface FloatingIslandContentProps {
  expanded: boolean;
  onToggleExpand: () => void;
  onClose?: () => void;
}

export const FloatingIslandContent: React.FC<FloatingIslandContentProps> = ({
  expanded,
  onToggleExpand,
  onClose,
}) => {
  const {
    state,
    todayIso,
    privacyMode,
    togglePrivacyMode,
    pomodoro,
    togglePomodoro,
    audioPlaying,
    toggleAudio,
    quickAddWater,
    updateData,
  } = useApp();

  const [tab, setTab] = useState<IslandTab>('todo');
  const [clockText, setClockText] = useState('');
  const [quickTodo, setQuickTodo] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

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

  const weather = state.data.weather;
  const weatherMeta = useMemo(() => getWeatherMeta(weather.weatherCode), [weather.weatherCode]);
  const waterGoal = useMemo(
    () => calculateNutritionTargets(state.data.bodyProfile).waterMl,
    [state.data.bodyProfile]
  );
  const todayWater = state.data.hydration.dailyMl[todayIso] || 0;
  const waterPct = Math.min(100, Math.round((todayWater / Math.max(1, waterGoal)) * 100));

  const pendingTodos = useMemo(
    () => state.data.agenda.filter((a) => !a.done).slice(0, 6),
    [state.data.agenda]
  );

  const sortedSnippets = useMemo(
    () =>
      [...(state.data.snippets || [])].sort(
        (a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt - a.createdAt
      ),
    [state.data.snippets]
  );

  const addQuickTodo = (e: React.FormEvent) => {
    e.preventDefault();
    const txt = quickTodo.trim();
    if (!txt) return;
    updateData('agenda', (prev) => [
      {
        id: `a-${Date.now()}`,
        text: txt,
        period: 'morning',
        done: false,
        dueDate: todayIso,
        createdAt: Date.now(),
      },
      ...prev,
    ]);
    setQuickTodo('');
  };

  const copySnippet = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // ignore
    }
  };

  return (
    <div className="min-h-screen bg-[#0c0d11] text-white p-2.5 flex flex-col gap-2.5 select-none">
      {/* Compact Horizontal Capsule Header */}
      <div className="nhp-island-pill rounded-full px-3 py-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-bold text-sm tabular-nums tracking-tight shrink-0">
            {clockText || '--:--'}
          </span>
          <span className="w-px h-3.5 bg-white/15 shrink-0" />
          <span className="inline-flex items-center gap-1 text-xs text-white/90 tabular-nums shrink-0">
            <span>{weatherMeta.emoji}</span>
            <span>{weather.temp}°</span>
          </span>

          {/* Pomodoro Play/Pause Pill */}
          <button
            type="button"
            onClick={togglePomodoro}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold tabular-nums cursor-pointer shrink-0"
            style={
              pomodoro.running
                ? { background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }
                : { background: 'rgba(255,255,255,0.12)', color: '#fff' }
            }
            title={pomodoro.running ? '暂停番茄钟' : '开始番茄钟'}
          >
            {pomodoro.running ? <Pause className="w-2.5 h-2.5" /> : <Play className="w-2.5 h-2.5 fill-current" />}
            <span>{formatMMSS(pomodoro.secondsLeft)}</span>
          </button>

          {/* White Noise Toggle */}
          <button
            type="button"
            onClick={toggleAudio}
            title={audioPlaying ? '关闭白噪音' : '开启白噪音'}
            className="w-6 h-6 rounded-full inline-flex items-center justify-center cursor-pointer shrink-0"
            style={
              audioPlaying
                ? { background: 'var(--nhp-accent-soft)', color: 'var(--nhp-accent)' }
                : { background: 'rgba(255,255,255,0.08)', color: 'rgba(255,255,255,0.7)' }
            }
          >
            {audioPlaying ? <Volume2 className="w-3 h-3" /> : <VolumeX className="w-3 h-3" />}
          </button>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {/* Quick +250ml Water */}
          <button
            type="button"
            onClick={() => quickAddWater(250)}
            title={`今日饮水 ${todayWater}/${waterGoal}ml，点击 +250ml`}
            className="px-2 py-1 rounded-full bg-sky-500/20 hover:bg-sky-500/35 text-sky-300 text-[11px] font-semibold inline-flex items-center gap-1 tabular-nums cursor-pointer"
          >
            <Droplets className="w-3 h-3" />
            <span>{waterPct}%</span>
          </button>

          {/* Privacy Mode Toggle */}
          <button
            type="button"
            onClick={togglePrivacyMode}
            title={privacyMode ? '关闭演示保护' : '开启演示保护'}
            className="w-6 h-6 rounded-full inline-flex items-center justify-center cursor-pointer"
            style={
              privacyMode
                ? { background: 'rgba(245, 158, 11, 0.25)', color: '#fcd34d' }
                : { background: 'rgba(255,255,255,0.08)', color: 'rgba(255,255,255,0.65)' }
            }
          >
            {privacyMode ? <Shield className="w-3 h-3" /> : <ShieldOff className="w-3 h-3" />}
          </button>

          {/* Expand / Collapse */}
          <button
            type="button"
            onClick={onToggleExpand}
            title={expanded ? '收起成极简灵动岛' : '展开灵动岛快捷面板'}
            className="w-6 h-6 rounded-full bg-white/10 hover:bg-white/20 inline-flex items-center justify-center text-white/85 cursor-pointer"
          >
            {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              title="收回灵动岛"
              className="w-6 h-6 rounded-full bg-white/10 hover:bg-red-500/30 inline-flex items-center justify-center text-white/75 cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {/* Expanded Mini Dashboard */}
      {expanded && (
        <div className="flex-1 flex flex-col gap-2.5 bg-white/[0.05] border border-white/10 rounded-2xl p-3 min-h-0">
          {/* Tabs */}
          <div className="grid grid-cols-4 gap-1 bg-white/[0.06] p-1 rounded-xl text-[11px] font-medium">
            {(
              [
                ['todo', `待办 (${pendingTodos.length})`],
                ['snippets', '暂存条'],
                ['weather', '天气/喝水'],
                ['ai', 'AI 额度'],
              ] as Array<[IslandTab, string]>
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setTab(k)}
                className="py-1 rounded-lg cursor-pointer transition-colors"
                style={
                  tab === k
                    ? { background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }
                    : { color: 'rgba(255,255,255,0.72)' }
                }
              >
                {label}
              </button>
            ))}
          </div>

          {/* Tab Body */}
          <div className="flex-1 overflow-y-auto nhp-scroll space-y-2 pr-0.5">
            {tab === 'todo' &&
              (privacyMode ? (
                <div className="py-8 text-center text-xs text-white/55 flex flex-col items-center gap-1.5">
                  <EyeOff className="w-5 h-5 text-amber-300" />
                  <span>演示保护中，待办列表已隐藏</span>
                </div>
              ) : (
                <>
                  <form onSubmit={addQuickTodo} className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={quickTodo}
                      onChange={(e) => setQuickTodo(e.target.value)}
                      placeholder="随手记一条待办，回车直存三端…"
                      className="flex-1 px-2.5 py-1.5 rounded-xl bg-white/10 text-xs text-white placeholder:text-white/45 outline-none"
                    />
                    <button
                      type="submit"
                      className="px-2.5 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                      style={{ background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }}
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </form>
                  {pendingTodos.length === 0 ? (
                    <div className="py-6 text-center text-xs text-emerald-300">全部待办已完成 ✨</div>
                  ) : (
                    pendingTodos.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() =>
                          updateData('agenda', (prev) =>
                            prev.map((a) => (a.id === item.id ? { ...a, done: true } : a))
                          )
                        }
                        className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.11] text-left cursor-pointer"
                      >
                        <span className="w-4 h-4 rounded-full border border-white/35 shrink-0" />
                        <span className="text-xs text-white/90 truncate flex-1">{item.text}</span>
                        {item.remindTime && (
                          <span className="text-[10px] text-amber-300 tabular-nums shrink-0">
                            {item.remindTime}
                          </span>
                        )}
                      </button>
                    ))
                  )}
                </>
              ))}

            {tab === 'snippets' &&
              (privacyMode ? (
                <div className="py-8 text-center text-xs text-white/55 flex flex-col items-center gap-1.5">
                  <EyeOff className="w-5 h-5 text-amber-300" />
                  <span>演示保护中，剪贴板暂存已隐藏</span>
                </div>
              ) : sortedSnippets.length === 0 ? (
                <div className="py-6 text-center text-xs text-white/50">暂无快捷文本暂存</div>
              ) : (
                sortedSnippets.slice(0, 8).map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-white/[0.06]"
                  >
                    <div className="min-w-0 flex-1">
                      {s.label && (
                        <div className="text-[10px] text-violet-300 font-semibold">{s.label}</div>
                      )}
                      <div className="text-xs text-white/90 truncate font-mono">{s.content}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void copySnippet(s.id, s.content)}
                      className="px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] inline-flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      {copiedId === s.id ? (
                        <Check className="w-3 h-3 text-emerald-300" />
                      ) : (
                        <ClipboardCopy className="w-3 h-3" />
                      )}
                    </button>
                  </div>
                ))
              ))}

            {tab === 'weather' && (
              <div className="space-y-2.5">
                <div className="bg-white/[0.06] rounded-xl p-2.5 flex items-center justify-between">
                  <div>
                    <div className="text-xs font-semibold">
                      {weather.city} · {weatherMeta.emoji} {weather.temp}° {weatherMeta.label}
                    </div>
                    <div className="text-[11px] text-white/60 mt-0.5 flex items-center gap-2 tabular-nums">
                      <span>体感 {weather.apparentTemp}°</span>
                      {weather.sunrise && (
                        <span className="inline-flex items-center gap-0.5">
                          <Sunrise className="w-3 h-3 text-amber-300" />
                          {weather.sunrise}
                        </span>
                      )}
                      {weather.sunset && (
                        <span className="inline-flex items-center gap-0.5">
                          <Sunset className="w-3 h-3 text-orange-400" />
                          {weather.sunset}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="bg-white/[0.06] rounded-xl p-2.5 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-sky-300 font-semibold">今日饮水进度</span>
                    <span className="tabular-nums font-semibold">
                      {todayWater} / {waterGoal} ml ({waterPct}%)
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-sky-400 transition-all"
                      style={{ width: `${waterPct}%` }}
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[150, 250, 500].map((ml) => (
                      <button
                        key={ml}
                        type="button"
                        onClick={() => quickAddWater(ml)}
                        className="py-1.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/35 text-sky-200 text-[11px] font-semibold cursor-pointer"
                      >
                        +{ml}ml
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {tab === 'ai' &&
              (privacyMode ? (
                <div className="py-8 text-center text-xs text-white/55 flex flex-col items-center gap-1.5">
                  <EyeOff className="w-5 h-5 text-amber-300" />
                  <span>演示保护中，AI 余额已隐藏</span>
                </div>
              ) : (state.data.aiQuotas || []).length === 0 ? (
                <div className="py-6 text-center text-xs text-white/50">尚未添加 AI 额度服务商</div>
              ) : (
                (state.data.aiQuotas || []).map((q) => (
                  <div
                    key={q.id}
                    className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-white/[0.06]"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Cpu className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold truncate">{q.name}</div>
                        {q.resetCycle && (
                          <div className="text-[10px] text-white/50 truncate">{q.resetCycle}</div>
                        )}
                      </div>
                    </div>
                    <div className="text-xs font-bold tabular-nums text-emerald-300 shrink-0">
                      {q.balance === null || q.balance === undefined
                        ? '待配置'
                        : q.currency === '%'
                          ? `${Math.round(q.balance)}%`
                          : q.currency === 'CNY'
                            ? `¥${Number(q.balance).toFixed(2)}`
                            : q.currency === 'USD'
                              ? `$${Number(q.balance).toFixed(2)}`
                              : `${q.balance} ${q.currency}`}
                    </div>
                  </div>
                ))
              ))}
          </div>
        </div>
      )}
    </div>
  );
};
