import React, { useEffect, useState } from 'react';
import { CheckCircle2, Pause, Play, RotateCcw, SlidersHorizontal, Volume2, VolumeX, X } from 'lucide-react';
import { audioEngine } from '../services/audioEngine';
import { useApp } from '../store/AppContext';

export const ZenOverlay: React.FC = () => {
  const {
    state,
    zenMode,
    setZenMode,
    pomodoro,
    togglePomodoro,
    resetPomodoro,
    switchPomodoroPhase,
    setPomodoroDurations,
    audioPlaying,
    toggleAudio,
    updateData,
  } = useApp();

  const [clock, setClock] = useState({ time: '', date: '' });
  const [bars, setBars] = useState<number[]>(() => Array.from({ length: 18 }, () => 0.12));
  const [showDurationEdit, setShowDurationEdit] = useState(false);

  useEffect(() => {
    if (!zenMode) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setZenMode(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [zenMode, setZenMode]);

  useEffect(() => {
    if (!zenMode) return;
    const tick = () => {
      const d = new Date();
      const wk = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'][d.getDay()];
      setClock({
        time: `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`,
        date: `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 · ${wk}`,
      });
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [zenMode]);

  useEffect(() => {
    if (!zenMode) return;
    let raf = 0;
    const loop = () => {
      setBars(audioEngine.getSpectrumBars(18));
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [zenMode]);

  if (!zenMode) return null;

  const mins = String(Math.floor(pomodoro.secondsLeft / 60)).padStart(2, '0');
  const secs = String(pomodoro.secondsLeft % 60).padStart(2, '0');
  const pct = Math.max(0, Math.min(1, 1 - pomodoro.secondsLeft / Math.max(1, pomodoro.totalSeconds)));
  const topTask = state.data.agenda.find((item) => !item.done);

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center p-6 bg-[var(--nhp-bg)]/95 backdrop-blur-2xl">
      <button
        type="button"
        onClick={() => setZenMode(false)}
        className="fixed top-6 right-6 safe-top inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-medium nhp-surface text-[var(--nhp-text)] cursor-pointer"
      >
        <X className="w-4 h-4" /> 退出专注 (Esc)
      </button>

      <div className="w-full max-w-md flex flex-col items-center text-center space-y-7">
        {/* Giant Time */}
        <div>
          <div className="text-6xl sm:text-7xl font-bold tracking-tight tabular-nums text-[var(--nhp-text)]">
            {clock.time}
          </div>
          <div className="text-xs text-[var(--nhp-muted)] mt-2">{clock.date}</div>
        </div>

        {/* Pomodoro Card */}
        <div className="nhp-surface rounded-3xl p-6 w-full space-y-4">
          <div className="flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => switchPomodoroPhase('focus')}
              className="px-3 py-1 rounded-full text-xs font-medium cursor-pointer"
              style={
                pomodoro.phase === 'focus'
                  ? { background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }
                  : { background: 'var(--nhp-tile)', color: 'var(--nhp-muted)' }
              }
            >
              专注 {state.data.sound.pomodoroMinutes}m
            </button>
            <button
              type="button"
              onClick={() => switchPomodoroPhase('break')}
              className="px-3 py-1 rounded-full text-xs font-medium cursor-pointer"
              style={
                pomodoro.phase === 'break'
                  ? { background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }
                  : { background: 'var(--nhp-tile)', color: 'var(--nhp-muted)' }
              }
            >
              小憩 {state.data.sound.breakMinutes}m
            </button>
            <button
              type="button"
              onClick={() => setShowDurationEdit((v) => !v)}
              title="自定义专注/休息时长"
              className="w-7 h-7 rounded-full nhp-tile inline-flex items-center justify-center text-[var(--nhp-muted)] hover:text-[var(--nhp-text)] cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
            </button>
          </div>

          {showDurationEdit && (
            <div className="nhp-tile rounded-2xl p-3 flex flex-wrap items-center justify-center gap-3 text-xs">
              <label className="flex items-center gap-1.5 text-[var(--nhp-muted)]">
                专注
                <input
                  type="number"
                  min={1}
                  max={180}
                  value={state.data.sound.pomodoroMinutes}
                  onChange={(e) =>
                    setPomodoroDurations(Number(e.target.value), state.data.sound.breakMinutes)
                  }
                  className="w-14 px-2 py-1 rounded-lg bg-[var(--nhp-card)] border border-[var(--nhp-border)] text-center text-[var(--nhp-text)] tabular-nums outline-none"
                />
                分
              </label>
              <label className="flex items-center gap-1.5 text-[var(--nhp-muted)]">
                休息
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={state.data.sound.breakMinutes}
                  onChange={(e) =>
                    setPomodoroDurations(state.data.sound.pomodoroMinutes, Number(e.target.value))
                  }
                  className="w-14 px-2 py-1 rounded-lg bg-[var(--nhp-card)] border border-[var(--nhp-border)] text-center text-[var(--nhp-text)] tabular-nums outline-none"
                />
                分
              </label>
            </div>
          )}

          <div className="text-5xl font-bold tabular-nums tracking-tight text-[var(--nhp-text)]">
            {mins}:{secs}
          </div>

          {/* Progress Bar */}
          <div className="w-full h-1.5 rounded-full overflow-hidden nhp-tile">
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{ width: `${pct * 100}%`, background: 'var(--nhp-accent)' }}
            />
          </div>

          <div className="flex items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={togglePomodoro}
              className="px-5 py-2.5 rounded-full text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
              style={{ background: 'var(--nhp-accent)', color: 'var(--nhp-accent-fg)' }}
            >
              {pomodoro.running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              {pomodoro.running ? '暂停专注' : '开始专注'}
            </button>
            <button
              type="button"
              onClick={resetPomodoro}
              className="w-9 h-9 rounded-full nhp-tile inline-flex items-center justify-center text-[var(--nhp-text)] cursor-pointer"
              title="重置计时"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={toggleAudio}
              className="w-9 h-9 rounded-full nhp-tile inline-flex items-center justify-center cursor-pointer"
              style={{ color: audioPlaying ? 'var(--nhp-accent)' : 'var(--nhp-muted)' }}
              title={audioPlaying ? '关闭白噪音' : '开启白噪音'}
            >
              {audioPlaying ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>
          </div>

          {/* Live Spectrum */}
          <div className="h-8 flex items-end justify-center gap-1 pt-2">
            {bars.map((v, i) => (
              <span
                key={i}
                className="w-1.5 rounded-full transition-all duration-75"
                style={{
                  height: `${Math.max(14, Math.round(v * 100))}%`,
                  background: audioPlaying ? 'var(--nhp-accent)' : 'var(--nhp-border-strong)',
                  opacity: audioPlaying ? 0.88 : 0.45,
                }}
              />
            ))}
          </div>
        </div>

        {/* Single Top Priority Task */}
        {topTask && (
          <button
            type="button"
            onClick={() =>
              updateData('agenda', (prev) =>
                prev.map((a) => (a.id === topTask.id ? { ...a, done: true } : a))
              )
            }
            className="nhp-surface rounded-2xl px-4 py-3 w-full flex items-center gap-3 text-left cursor-pointer hover:opacity-95"
          >
            <CheckCircle2 className="w-5 h-5 shrink-0" style={{ color: 'var(--nhp-accent)' }} />
            <div className="min-w-0">
              <div className="text-[11px] text-[var(--nhp-muted)]">当前首要任务（点击完成）</div>
              <div className="text-sm font-medium text-[var(--nhp-text)] truncate">
                {topTask.text}
              </div>
            </div>
          </button>
        )}
      </div>
    </div>
  );
};
