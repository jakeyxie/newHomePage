import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  Check,
  Link2,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { audioEngine } from '../../services/audioEngine';
import { useApp } from '../../store/AppContext';

const PRESETS = [
  { name: '雨夜写稿', rain: 74, wind: 22, fire: 8, noise: 14 },
  { name: '暖冬壁炉', rain: 16, wind: 18, fire: 82, noise: 10 },
  { name: '深空专注', rain: 12, wind: 42, fire: 0, noise: 64 },
];

const CHANNELS = [
  { key: 'rain' as const, label: '细雨' },
  { key: 'wind' as const, label: '晚风' },
  { key: 'fire' as const, label: '篝火' },
  { key: 'noise' as const, label: '白噪' },
];

const FOCUS_QUICK = [15, 25, 35, 45, 60];
const BREAK_QUICK = [3, 5, 10, 15];

export const SoundPomodoroCard: React.FC = () => {
  const {
    state,
    updateData,
    audioPlaying,
    toggleAudio,
    pomodoro,
    togglePomodoro,
    resetPomodoro,
    switchPomodoroPhase,
    setPomodoroDurations,
    logFocusMinutes,
    openFocusReport,
  } = useApp();

  const sound = state.data.sound;
  const [bars, setBars] = useState<number[]>(() => Array.from({ length: 20 }, () => 0.1));
  const [editingDuration, setEditingDuration] = useState(false);
  const [focusDraft, setFocusDraft] = useState(sound.pomodoroMinutes);
  const [breakDraft, setBreakDraft] = useState(sound.breakMinutes);

  useEffect(() => {
    setFocusDraft(sound.pomodoroMinutes);
    setBreakDraft(sound.breakMinutes);
  }, [sound.pomodoroMinutes, sound.breakMinutes]);

  useEffect(() => {
    let raf = 0;
    const tick = () => {
      setBars(audioEngine.getSpectrumBars(20));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const mins = String(Math.floor(pomodoro.secondsLeft / 60)).padStart(2, '0');
  const secs = String(pomodoro.secondsLeft % 60).padStart(2, '0');
  const elapsedMins = Math.floor((pomodoro.totalSeconds - pomodoro.secondsLeft) / 60);

  const handleEarlyLog = () => {
    if (elapsedMins < 1) return;
    logFocusMinutes(elapsedMins, '提前结算番茄');
    resetPomodoro();
  };

  const applyPreset = (p: (typeof PRESETS)[number]) => {
    updateData('sound', (prev) => ({
      ...prev,
      rain: p.rain,
      wind: p.wind,
      fire: p.fire,
      noise: p.noise,
    }));
    if (!audioPlaying) toggleAudio();
  };

  const applyDurations = (f: number, b: number) => {
    const nextF = Math.max(1, Math.min(180, Math.round(f) || 25));
    const nextB = Math.max(1, Math.min(60, Math.round(b) || 5));
    setFocusDraft(nextF);
    setBreakDraft(nextB);
    setPomodoroDurations(nextF, nextB);
  };

  return (
    <div className="flex flex-col justify-between h-full gap-2.5">
      {/* Top Strip: Pomodoro + Audio Play Controls */}
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-stretch">
        {/* Pomodoro Compact Pill */}
        <div className="sm:col-span-6 nhp-tile rounded-xl p-2.5 flex items-center justify-between gap-2 min-w-0">
          <div className="min-w-0">
            <div className="flex items-center gap-1 flex-wrap mb-1">
              <button
                type="button"
                onClick={() => switchPomodoroPhase('focus')}
                className="text-[10px] font-semibold px-1.5 py-0.5 rounded cursor-pointer tabular-nums"
                style={
                  pomodoro.phase === 'focus'
                    ? { background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }
                    : { color: 'var(--nhp-muted)' }
                }
              >
                专注 {sound.pomodoroMinutes}m
              </button>
              <button
                type="button"
                onClick={() => switchPomodoroPhase('break')}
                className="text-[10px] font-semibold px-1.5 py-0.5 rounded cursor-pointer tabular-nums"
                style={
                  pomodoro.phase === 'break'
                    ? { background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }
                    : { color: 'var(--nhp-muted)' }
                }
              >
                休息 {sound.breakMinutes}m
              </button>
              <button
                type="button"
                onClick={openFocusReport}
                className="text-[10px] font-medium inline-flex items-center gap-0.5 text-[var(--nhp-accent)] hover:underline tabular-nums cursor-pointer ml-0.5"
                title="查看全年专注显示板"
              >
                <BarChart3 className="w-3 h-3" /> {sound.completedSessionsToday}轮
              </button>
            </div>
            <div className="flex items-baseline gap-2">
              <button
                type="button"
                onClick={() => setEditingDuration((v) => !v)}
                title="点击自定义专注/休息时长"
                className="text-2xl font-bold tabular-nums tracking-tight text-[var(--nhp-text)] hover:text-[var(--nhp-accent)] transition-colors cursor-pointer"
              >
                {mins}:{secs}
              </button>
              {pomodoro.phase === 'focus' && elapsedMins >= 1 && (
                <button
                  type="button"
                  onClick={handleEarlyLog}
                  title={`提前结束并记录已专注的 ${elapsedMins} 分钟到全年显示板`}
                  className="text-[10px] px-1.5 py-0.5 rounded-md inline-flex items-center gap-0.5 cursor-pointer shrink-0"
                  style={{ background: 'var(--nhp-success-soft)', color: 'var(--nhp-success)' }}
                >
                  <Check className="w-2.5 h-2.5" /> 记 {elapsedMins}m
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={togglePomodoro}
              className="w-8 h-8 rounded-xl inline-flex items-center justify-center cursor-pointer transition-transform active:scale-95"
              style={{ background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }}
              title={pomodoro.running ? '暂停番茄钟' : '启动番茄钟'}
            >
              {pomodoro.running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={resetPomodoro}
              className="w-7 h-7 rounded-lg bg-[var(--nhp-card)] inline-flex items-center justify-center text-[var(--nhp-muted)] hover:text-[var(--nhp-text)] cursor-pointer"
              title="重置当前阶段计时"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setEditingDuration((v) => !v)}
              className="w-7 h-7 rounded-lg inline-flex items-center justify-center cursor-pointer"
              style={
                editingDuration
                  ? { background: 'var(--nhp-accent-soft)', color: 'var(--nhp-accent)' }
                  : { background: 'var(--nhp-card)', color: 'var(--nhp-muted)' }
              }
              title="设置专注/休息时长"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Live Spectrum Visualizer + Master Audio Button */}
        <div className="sm:col-span-6 nhp-tile rounded-xl p-2.5 flex flex-col justify-between gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-mono tracking-wider uppercase text-[var(--nhp-muted)]">
              {audioPlaying ? 'SPECTRUM · LIVE' : 'OFFLINE WEB AUDIO'}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() =>
                  updateData('sound', (prev) => ({
                    ...prev,
                    autoLinkPomodoro: !prev.autoLinkPomodoro,
                  }))
                }
                title="番茄钟启动时自动淡入白噪音"
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-medium cursor-pointer"
                style={
                  sound.autoLinkPomodoro
                    ? { background: 'var(--nhp-accent-soft)', color: 'var(--nhp-accent)' }
                    : { color: 'var(--nhp-muted)' }
                }
              >
                <Link2 className="w-3 h-3" /> 联动
              </button>
              <button
                type="button"
                onClick={toggleAudio}
                className="w-7 h-7 rounded-lg inline-flex items-center justify-center cursor-pointer"
                style={
                  audioPlaying
                    ? { background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }
                    : { background: 'var(--nhp-card)', color: 'var(--nhp-text)' }
                }
                title={audioPlaying ? '静音' : '点击播放白噪音（支持 iOS 离线播放）'}
              >
                {audioPlaying ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          <div className="h-8 flex items-end gap-[3px] px-0.5">
            {bars.map((val, idx) => (
              <span
                key={idx}
                className="flex-1 rounded-full transition-all duration-75"
                style={{
                  height: `${Math.max(12, Math.round(val * 100))}%`,
                  background: audioPlaying ? 'var(--nhp-accent)' : 'var(--nhp-border-strong)',
                  opacity: audioPlaying ? 0.9 : 0.45,
                }}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Expandable Duration Customizer */}
      {editingDuration && (
        <div className="nhp-tile rounded-xl p-2.5 space-y-2 text-xs border border-[var(--nhp-border)]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-[var(--nhp-text)]">专注时长</span>
            <div className="flex items-center gap-1 flex-wrap">
              {FOCUS_QUICK.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => applyDurations(m, breakDraft)}
                  className="px-2 py-0.5 rounded-md text-[11px] font-medium cursor-pointer tabular-nums"
                  style={
                    sound.pomodoroMinutes === m
                      ? { background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }
                      : { background: 'var(--nhp-card)', color: 'var(--nhp-muted)' }
                  }
                >
                  {m}m
                </button>
              ))}
              <input
                type="number"
                min={1}
                max={180}
                value={focusDraft}
                onChange={(e) => setFocusDraft(Number(e.target.value))}
                onBlur={() => applyDurations(focusDraft, breakDraft)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') applyDurations(focusDraft, breakDraft);
                }}
                className="w-14 px-2 py-0.5 rounded-md bg-[var(--nhp-card)] border border-[var(--nhp-border)] text-[11px] text-[var(--nhp-text)] tabular-nums outline-none"
                title="自定义专注分钟数 (1-180)"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-[var(--nhp-text)]">休息时长</span>
            <div className="flex items-center gap-1 flex-wrap">
              {BREAK_QUICK.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => applyDurations(focusDraft, m)}
                  className="px-2 py-0.5 rounded-md text-[11px] font-medium cursor-pointer tabular-nums"
                  style={
                    sound.breakMinutes === m
                      ? { background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }
                      : { background: 'var(--nhp-card)', color: 'var(--nhp-muted)' }
                  }
                >
                  {m}m
                </button>
              ))}
              <input
                type="number"
                min={1}
                max={60}
                value={breakDraft}
                onChange={(e) => setBreakDraft(Number(e.target.value))}
                onBlur={() => applyDurations(focusDraft, breakDraft)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') applyDurations(focusDraft, breakDraft);
                }}
                className="w-14 px-2 py-0.5 rounded-md bg-[var(--nhp-card)] border border-[var(--nhp-border)] text-[11px] text-[var(--nhp-text)] tabular-nums outline-none"
                title="自定义休息分钟数 (1-60)"
              />
            </div>
          </div>
        </div>
      )}

      {/* Presets Row */}
      <div className="flex items-center gap-1.5 flex-wrap">
        {PRESETS.map((p) => (
          <button
            key={p.name}
            type="button"
            onClick={() => applyPreset(p)}
            className="px-2.5 py-1 rounded-full text-[11px] font-medium nhp-tile text-[var(--nhp-text)] hover:text-[var(--nhp-accent)] cursor-pointer"
          >
            {p.name}
          </button>
        ))}
      </div>

      {/* 4 Mixer Sliders */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {CHANNELS.map((ch) => (
          <label key={ch.key} className="nhp-tile rounded-xl px-2.5 py-2 flex flex-col gap-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-medium text-[var(--nhp-text)]">{ch.label}</span>
              <span className="tabular-nums text-[var(--nhp-muted)]">{sound[ch.key]}</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={sound[ch.key]}
              onChange={(e) => {
                const v = Number(e.target.value);
                updateData('sound', (prev) => ({ ...prev, [ch.key]: v }));
              }}
              className="nhp-range w-full cursor-pointer"
            />
          </label>
        ))}
      </div>
    </div>
  );
};
